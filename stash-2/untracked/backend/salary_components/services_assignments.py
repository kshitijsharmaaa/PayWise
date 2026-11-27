"""Transactional salary assignment revisions and their initial components."""

from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q

from employees.models import Employee

from .models import SalaryAssignment, SalaryComponent
from .services import create_salary_component


@transaction.atomic
def create_salary_assignment(*, employee_id, basic_salary, effective_start_date, components=()):
    # All supported salary/component write paths serialize on this employee row.
    employee = Employee.objects.select_for_update().get(pk=employee_id)
    effective_end_date = None

    if SalaryAssignment.objects.filter(
        employee=employee,
        effective_start_date=effective_start_date,
    ).exists():
        raise ValidationError({'effective_start_date': 'An assignment already starts on this date; choose a later date for a revision.'})

    previous = SalaryAssignment.objects.select_for_update().filter(
        employee=employee,
        effective_start_date__lt=effective_start_date,
    ).filter(
        Q(effective_end_date__isnull=True)
        | Q(effective_end_date__gte=effective_start_date)
    ).order_by('-effective_start_date')
    for assignment in previous:
        assignment.effective_end_date = effective_start_date - timedelta(days=1)
        assignment.save(update_fields=['effective_end_date', 'updated_at'])

    next_assignment = SalaryAssignment.objects.filter(
        employee=employee,
        effective_start_date__gt=effective_start_date,
    ).order_by('effective_start_date').first()
    if next_assignment:
        effective_end_date = next_assignment.effective_start_date - timedelta(days=1)

    assignment = SalaryAssignment(
        employee=employee,
        basic_salary=basic_salary,
        effective_start_date=effective_start_date,
        effective_end_date=effective_end_date,
    )
    assignment.full_clean(validate_unique=False, validate_constraints=False)
    assignment.save()

    for component_data in components:
        component = dict(component_data)
        same_component = SalaryComponent.objects.select_for_update().filter(
            employee=employee,
            component_type=component['component_type'],
            name__iexact=component['name'],
            is_active=True,
        )
        if same_component.filter(effective_start_date=effective_start_date).exists():
            raise ValidationError({
                'components': f"An active {component['name']} component already starts on this date.",
            })
        prior_components = same_component.filter(
            effective_start_date__lt=effective_start_date,
        ).filter(
            Q(effective_end_date__isnull=True)
            | Q(effective_end_date__gte=effective_start_date)
        )
        for previous_component in prior_components:
            previous_component.effective_end_date = effective_start_date - timedelta(days=1)
            previous_component.save(update_fields=['effective_end_date', 'updated_at'])
        next_component = same_component.filter(
            effective_start_date__gt=effective_start_date,
        ).order_by('effective_start_date').first()
        component.setdefault('is_active', True)
        component.setdefault(
            'effective_end_date',
            next_component.effective_start_date - timedelta(days=1) if next_component else None,
        )
        component.setdefault('description', '')
        component['employee'] = employee
        component['effective_start_date'] = effective_start_date
        create_salary_component(component)

    # Assignment preview and payroll both use full component amounts without
    # proration. Do not accept a package that would produce negative net pay.
    applicable = SalaryComponent.objects.filter(
        employee=employee,
        is_active=True,
        effective_start_date__lte=effective_start_date,
    ).filter(Q(effective_end_date__isnull=True) | Q(effective_end_date__gte=effective_start_date))
    allowances = sum(
        applicable.filter(component_type=SalaryComponent.ComponentType.ALLOWANCE)
        .values_list('amount', flat=True),
        Decimal('0.00'),
    )
    deductions = sum(
        applicable.filter(component_type=SalaryComponent.ComponentType.DEDUCTION)
        .values_list('amount', flat=True),
        Decimal('0.00'),
    )
    if deductions > assignment.basic_salary + allowances:
        raise ValidationError({'components': 'Deductions cannot exceed basic salary plus allowances.'})

    return assignment
