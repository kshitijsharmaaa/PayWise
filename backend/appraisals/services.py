from decimal import Decimal, ROUND_HALF_UP

from django.db import IntegrityError, transaction
from django.utils import timezone

from employees.models import Employee
from employees.permissions import is_hr_or_admin
from payroll.models import PayrollRecord

from .models import Appraisal, AppraisalDecisionHistory, SalaryHistory

CENT = Decimal('0.01')
MAX_SALARY = Decimal('999999999999.99')


def can_manage_appraisal(actor, employee):
    if is_hr_or_admin(actor):
        return True
    return bool(
        actor and actor.is_authenticated
        and Employee.objects.filter(pk=employee.pk, reporting_manager__user=actor).exists()
    )


def calculate_hike(current_salary, hike_percentage):
    salary = Decimal(str(current_salary))
    percentage = Decimal(str(hike_percentage))
    if salary < 0:
        raise ValueError('Current salary cannot be negative.')
    if percentage < 0 or percentage > 100:
        raise ValueError('Hike percentage must be between 0 and 100.')
    amount = (salary * percentage / Decimal('100')).quantize(CENT, rounding=ROUND_HALF_UP)
    revised = (salary + amount).quantize(CENT, rounding=ROUND_HALF_UP)
    if amount > MAX_SALARY or revised > MAX_SALARY:
        raise ValueError('Calculated salary exceeds the supported maximum amount.')
    return amount, revised


def current_salary_as_of(employee, as_of):
    history = SalaryHistory.objects.filter(employee=employee, effective_from__lte=as_of).order_by('-effective_from').first()
    if history:
        return history.base_salary
    payroll_record = PayrollRecord.objects.filter(
        employee=employee,
        period__end_date__lte=as_of,
        status__in=[PayrollRecord.Status.PROCESSED, PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID],
    ).order_by('-period__start_date', '-id').first()
    return payroll_record.basic_salary if payroll_record else None


def payroll_salary_as_of(employee, effective_date):
    history = SalaryHistory.objects.filter(employee=employee, effective_from__lte=effective_date).order_by('-effective_from').first()
    return history.base_salary if history else None


@transaction.atomic
def create_initial_salary(*, actor, employee_id, base_salary, effective_from, remarks=''):
    if not is_hr_or_admin(actor):
        raise PermissionError('Only HR staff or administrators may record initial salaries.')
    employee = Employee.objects.select_for_update().get(pk=employee_id)
    salary = Decimal(str(base_salary))
    if salary <= 0:
        raise ValueError('Initial salary must be a positive amount.')
    if not effective_from:
        raise ValueError('Effective date is required.')
    existing = SalaryHistory.objects.filter(employee=employee).order_by('effective_from', 'id')
    if existing.filter(source_appraisal__isnull=True).exists():
        raise ValueError('An initial salary has already been recorded for this employee.')
    earliest = existing.first()
    if earliest and effective_from >= earliest.effective_from:
        raise ValueError('Initial salary must be effective before all existing salary history.')
    earliest_appraisal = Appraisal.objects.filter(employee=employee).order_by('effective_date', 'id').first()
    if earliest_appraisal and effective_from >= earliest_appraisal.effective_date:
        raise ValueError('Initial salary must be effective before all existing appraisal revisions.')
    if earliest and earliest.source_appraisal_id:
        appraisal = earliest.source_appraisal
        if salary != appraisal.current_salary:
            raise ValueError('Initial salary must match the current salary recorded by the first appraisal.')
    return SalaryHistory.objects.create(
        employee=employee,
        base_salary=salary,
        effective_from=effective_from,
        source_appraisal=None,
        created_by=actor,
        remarks=remarks.strip(),
    )


@transaction.atomic
def create_appraisal(*, actor, values):
    if not can_manage_appraisal(actor, values['employee']):
        raise PermissionError('Only HR staff, administrators, or the employee’s reporting manager may create appraisals.')
    employee = Employee.objects.select_for_update().get(pk=values['employee'].pk)
    salary = values['current_salary']
    known_salary = current_salary_as_of(employee, values['appraisal_date'])
    if known_salary is not None and salary != known_salary:
        raise ValueError('Current salary must match the latest salary effective on the appraisal date.')
    amount, revised = calculate_hike(salary, values['hike_percentage'])
    values = dict(values)
    values.pop('hike_amount', None)
    values.pop('revised_salary', None)
    appraisal = Appraisal.objects.create(
        **values,
        hike_amount=amount,
        revised_salary=revised,
        created_by=actor,
    )
    AppraisalDecisionHistory.objects.create(
        appraisal=appraisal,
        previous_decision='',
        decision=Appraisal.Decision.PENDING,
        actor=actor,
    )
    return appraisal


@transaction.atomic
def decide_appraisal(
    *, appraisal_id, actor, decision, hold_reason_code='', hold_reason='',
    approved_hike_percentage=None, remarks='',
):
    appraisal = Appraisal.objects.select_for_update().select_related('employee').get(pk=appraisal_id)
    if not can_manage_appraisal(actor, appraisal.employee):
        raise PermissionError('Only HR staff, administrators, or the employee’s reporting manager may decide appraisals.')
    if appraisal.decision in {Appraisal.Decision.APPROVED, Appraisal.Decision.REJECTED}:
        raise ValueError('This appraisal has already received a final decision.')
    if decision not in {
        Appraisal.Decision.PENDING,
        Appraisal.Decision.UNDER_REVIEW,
        Appraisal.Decision.APPROVED,
        Appraisal.Decision.REJECTED,
        Appraisal.Decision.ON_HOLD,
    }:
        raise ValueError('Choose a valid appraisal decision.')
    if decision == appraisal.decision:
        raise ValueError('This appraisal already has that status.')
    if decision == Appraisal.Decision.ON_HOLD and hold_reason_code not in Appraisal.HoldReason.values:
        raise ValueError('Choose a hold reason when placing an appraisal on hold.')
    if decision in {Appraisal.Decision.APPROVED, Appraisal.Decision.REJECTED} and not remarks.strip():
        raise ValueError('Decision remarks are required when approving or rejecting an appraisal.')
    if decision == Appraisal.Decision.APPROVED and approved_hike_percentage is None:
        raise ValueError('Approved hike percentage is required when approving an appraisal.')

    previous = appraisal.decision
    if decision == Appraisal.Decision.APPROVED:
        _, approved_salary = calculate_hike(
            appraisal.current_salary,
            approved_hike_percentage,
        )
        Employee.objects.select_for_update().get(pk=appraisal.employee_id)
        later_history = SalaryHistory.objects.filter(
            employee=appraisal.employee, effective_from__gte=appraisal.effective_date,
        ).exists()
        if later_history:
            raise ValueError('A salary history entry already exists on or after this appraisal effective date.')
        intervening_history = SalaryHistory.objects.filter(
            employee=appraisal.employee,
            effective_from__gt=appraisal.appraisal_date,
            effective_from__lt=appraisal.effective_date,
        ).exists()
        if intervening_history:
            raise ValueError('A salary history entry becomes effective before this appraisal revision.')
        current = current_salary_as_of(appraisal.employee, appraisal.appraisal_date)
        if current is not None and current != appraisal.current_salary:
            raise ValueError('Appraisal salary is no longer current. Update the pending appraisal before approval.')
        try:
            SalaryHistory.objects.create(
                employee=appraisal.employee,
                base_salary=approved_salary,
                effective_from=appraisal.effective_date,
                source_appraisal=appraisal,
                created_by=actor,
                remarks=remarks.strip(),
            )
        except IntegrityError as exc:
            raise ValueError('A salary change is already scheduled for this employee and effective date.') from exc

    appraisal.decision = decision
    appraisal.hold_reason_code = hold_reason_code if decision == Appraisal.Decision.ON_HOLD else ''
    appraisal.hold_reason = hold_reason.strip() if decision == Appraisal.Decision.ON_HOLD else ''
    appraisal.decision_remarks = remarks.strip()
    appraisal.decided_by = actor
    appraisal.decided_at = timezone.now()
    update_fields = ['decision', 'hold_reason_code', 'hold_reason', 'decision_remarks', 'decided_by', 'decided_at', 'updated_at']
    if decision == Appraisal.Decision.APPROVED:
        appraisal.approved_hike_percentage = approved_hike_percentage
        appraisal.approved_revised_salary = approved_salary
        update_fields.extend(['approved_hike_percentage', 'approved_revised_salary'])
    appraisal.save(update_fields=update_fields)
    AppraisalDecisionHistory.objects.create(
        appraisal=appraisal,
        previous_decision=previous,
        decision=decision,
        actor=actor,
        hold_reason_code=appraisal.hold_reason_code,
        hold_reason=appraisal.hold_reason,
        remarks=appraisal.decision_remarks,
    )
    return appraisal
