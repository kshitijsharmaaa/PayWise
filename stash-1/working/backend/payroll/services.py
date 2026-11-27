"""Payroll calculations and controlled status transitions.

Each active salary component whose effective dates intersect any part of the
payroll period contributes its full configured amount once. Components are not
prorated. Tax, statutory deductions, and unpaid-leave adjustments are excluded
until the business supplies those policies. One-off bonuses and deductions are
entered separately as PayrollAdjustment rows for auditability. A monthly
SalaryAssignment effective on the payroll period's start date supplies the
basic salary snapshot during processing; otherwise the legacy basic salary
entered on a draft record remains in use. Assignment changes mid-period are not
prorated.
"""

from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from salary_components.models import SalaryAssignment, SalaryComponent
from employees.permissions import is_hr_or_admin

from .models import PayrollAdjustment, PayrollRecord


class PayrollWorkflowError(Exception):
    """Raised when a payroll record cannot enter the requested workflow state."""


class PayrollAuthorizationError(PayrollWorkflowError):
    """Raised when a non-staff actor invokes a protected payroll service."""


def _require_staff(actor):
    if not is_hr_or_admin(actor):
        raise PayrollAuthorizationError('Only HR staff or superusers may manage payroll.')


def _require_draft(record):
    if record.status != PayrollRecord.Status.DRAFT:
        raise PayrollWorkflowError('Adjustments can only be changed while payroll is draft.')


@transaction.atomic
def create_payroll_adjustment(*, actor, payroll_record_id, adjustment_type, amount, reason):
    _require_staff(actor)
    record = PayrollRecord.objects.select_for_update().get(pk=payroll_record_id)
    _require_draft(record)
    return PayrollAdjustment.objects.create(
        payroll_record=record,
        adjustment_type=adjustment_type,
        amount=amount,
        reason=reason,
        created_by=actor,
    )


@transaction.atomic
def update_payroll_adjustment(*, actor, adjustment_id, changes):
    _require_staff(actor)
    initial = PayrollAdjustment.objects.only('payroll_record_id').get(pk=adjustment_id)
    record = PayrollRecord.objects.select_for_update().get(pk=initial.payroll_record_id)
    _require_draft(record)

    adjustment = PayrollAdjustment.objects.select_for_update().get(pk=adjustment_id)
    if adjustment.payroll_record_id != record.pk:
        raise PayrollWorkflowError('The adjustment payroll record changed; reload and retry.')

    changes = dict(changes)
    requested_record = changes.pop('payroll_record', None)
    if requested_record is not None and requested_record.pk != record.pk:
        raise PayrollWorkflowError('An adjustment cannot be moved to another payroll record.')
    allowed_fields = {'adjustment_type', 'amount', 'reason'}
    if changes.keys() - allowed_fields:
        raise PayrollWorkflowError('Protected adjustment fields cannot be changed.')
    for field, value in changes.items():
        setattr(adjustment, field, value)
    adjustment.save()
    return adjustment


@transaction.atomic
def delete_payroll_adjustment(*, actor, adjustment_id):
    _require_staff(actor)
    initial = PayrollAdjustment.objects.only('payroll_record_id').get(pk=adjustment_id)
    record = PayrollRecord.objects.select_for_update().get(pk=initial.payroll_record_id)
    _require_draft(record)
    adjustment = PayrollAdjustment.objects.select_for_update().get(pk=adjustment_id)
    if adjustment.payroll_record_id != record.pk:
        raise PayrollWorkflowError('The adjustment payroll record changed; reload and retry.')
    adjustment.delete()


def _component_total(record, component_type):
    period = record.period
    applicable = SalaryComponent.objects.filter(
        employee_id=record.employee_id,
        component_type=component_type,
        is_active=True,
        effective_start_date__lte=period.end_date,
    ).filter(
        # Null end dates mean the component remains effective indefinitely.
        Q(effective_end_date__isnull=True)
        | Q(effective_end_date__gte=period.start_date)
    )
    return sum(applicable.values_list('amount', flat=True), Decimal('0.00'))


@transaction.atomic
def process_payroll(record_id, actor):
    _require_staff(actor)
    record = PayrollRecord.objects.select_for_update().select_related('period').get(pk=record_id)
    if record.status != PayrollRecord.Status.DRAFT:
        raise PayrollWorkflowError('Only draft payroll records may be processed.')

    # Snapshot the monthly basic salary effective at the period start. Existing
    # legacy draft records without an assignment retain their manually entered
    # basic salary; processed/finalized snapshots are never recalculated.
    salary_assignment = SalaryAssignment.objects.filter(
        employee_id=record.employee_id,
        effective_start_date__lte=record.period.start_date,
    ).filter(
        Q(effective_end_date__isnull=True)
        | Q(effective_end_date__gte=record.period.start_date)
    ).order_by('-effective_start_date').first()
    basic_salary = salary_assignment.basic_salary if salary_assignment else record.basic_salary

    allowances = _component_total(record, SalaryComponent.ComponentType.ALLOWANCE)
    component_deductions = _component_total(record, SalaryComponent.ComponentType.DEDUCTION)
    adjustments = list(
        PayrollAdjustment.objects.filter(payroll_record=record).values_list(
            'adjustment_type', 'amount'
        )
    )
    bonuses = sum(
        (amount for kind, amount in adjustments if kind == PayrollAdjustment.AdjustmentType.BONUS),
        Decimal('0.00'),
    )
    additional_deductions = sum(
        (amount for kind, amount in adjustments if kind == PayrollAdjustment.AdjustmentType.DEDUCTION),
        Decimal('0.00'),
    )
    gross = basic_salary + allowances + bonuses
    deductions = component_deductions + additional_deductions
    net = gross - deductions
    if net < 0:
        raise PayrollWorkflowError('Total deductions cannot exceed gross salary.')

    record.total_allowances = allowances
    record.total_bonuses = bonuses
    record.basic_salary = basic_salary
    record.gross_salary = gross
    record.total_deductions = deductions
    record.net_salary = net
    record.status = PayrollRecord.Status.PROCESSED
    record.processed_by = actor
    record.processed_at = timezone.now()
    record.save(update_fields=[
        'basic_salary', 'total_allowances', 'total_bonuses', 'gross_salary', 'total_deductions',
        'net_salary', 'status', 'processed_by', 'processed_at', 'updated_at',
    ])
    return record


@transaction.atomic
def approve_payroll(record_id, actor):
    _require_staff(actor)
    record = PayrollRecord.objects.select_for_update().get(pk=record_id)
    if record.status != PayrollRecord.Status.PROCESSED:
        raise PayrollWorkflowError('Only processed payroll records may be approved.')
    if record.processed_by_id == actor.pk:
        raise PayrollWorkflowError('The user who processed payroll cannot approve the same record.')
    record.status = PayrollRecord.Status.APPROVED
    record.approved_by = actor
    record.approved_at = timezone.now()
    record.save(update_fields=['status', 'approved_by', 'approved_at', 'updated_at'])
    return record


@transaction.atomic
def mark_payroll_paid(record_id, actor):
    _require_staff(actor)
    record = PayrollRecord.objects.select_for_update().get(pk=record_id)
    if record.status != PayrollRecord.Status.APPROVED:
        raise PayrollWorkflowError('Only approved payroll records may be marked as paid.')
    record.status = PayrollRecord.Status.PAID
    record.paid_by = actor
    record.paid_at = timezone.now()
    record.save(update_fields=['status', 'paid_by', 'paid_at', 'updated_at'])
    return record
