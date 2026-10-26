"""Transactional salary-component writes and overlap validation."""

from django.core.exceptions import ValidationError
from django.db import transaction

from employees.models import Employee

from .models import SalaryComponent


class SalaryComponentWriteConflict(Exception):
    """Raised when the component changed owner while an update was starting."""


def _lock_employees(employee_ids):
    # Lock in a stable order so reassignment updates cannot deadlock each other.
    for employee_id in sorted(set(employee_ids)):
        Employee.objects.select_for_update().only('pk').get(pk=employee_id)


def _validate_and_save(component):
    # clean() performs the active-period overlap query while the employee lock is held.
    component.full_clean(validate_unique=False, validate_constraints=False)
    component.save()
    return component


@transaction.atomic
def create_salary_component(validated_data):
    component = SalaryComponent(**validated_data)
    _lock_employees([component.employee_id])
    return _validate_and_save(component)


@transaction.atomic
def update_salary_component(component_id, validated_data):
    current_employee_id = SalaryComponent.objects.values_list(
        'employee_id', flat=True
    ).get(pk=component_id)
    target_employee = validated_data.get('employee')
    target_employee_id = target_employee.pk if target_employee is not None else current_employee_id
    _lock_employees([current_employee_id, target_employee_id])

    component = SalaryComponent.objects.select_for_update().get(pk=component_id)
    if component.employee_id != current_employee_id:
        raise SalaryComponentWriteConflict(
            'The salary component changed employees while the update was starting. Reload and retry.'
        )
    for field, value in validated_data.items():
        setattr(component, field, value)
    return _validate_and_save(component)


@transaction.atomic
def deactivate_salary_component(component_id):
    current_employee_id = SalaryComponent.objects.values_list(
        'employee_id', flat=True
    ).get(pk=component_id)
    _lock_employees([current_employee_id])
    component = SalaryComponent.objects.select_for_update().get(pk=component_id)
    if component.employee_id != current_employee_id:
        raise SalaryComponentWriteConflict(
            'The salary component changed employees while deactivation was starting. Reload and retry.'
        )
    if component.is_active:
        component.is_active = False
        return _validate_and_save(component)
    return component
