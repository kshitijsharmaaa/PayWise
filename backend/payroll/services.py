"""Payroll calculations and controlled status transitions.

Each active salary component whose effective dates intersect any part of the
payroll period contributes its full configured amount once. Components are not
prorated. Tax, statutory deductions, and unpaid-leave adjustments are excluded
until the business supplies those policies. One-off bonuses and deductions are
entered separately as PayrollAdjustment rows for auditability.
"""

from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from salary_components.models import SalaryComponent
from employees.permissions import is_hr_or_admin

from .models import PayrollAdjustment, PayrollDeductionRule, PayrollDeductionSnapshot, PayrollRecord


class PayrollWorkflowError(Exception):
    """Raised when a payroll record cannot enter the requested workflow state."""


class PayrollAuthorizationError(PayrollWorkflowError):
    """Raised when a non-staff actor invokes a protected payroll service."""


def calculate_unpaid_leave_deduction(record):
    from datetime import date
    from types import SimpleNamespace
    from calendar import monthrange
    from leaves.models import LeaveRequest
    from leaves.services import count_working_leave_days, effective_leave_policy

    period = record.period
    policy = effective_leave_policy(period.start_date)
    unpaid = LeaveRequest.objects.filter(
        employee_id=record.employee_id, status=LeaveRequest.Status.APPROVED,
        leave_type=LeaveRequest.LeaveType.UNPAID,
        start_date__lte=period.end_date, end_date__gte=period.start_date,
    )
    days = Decimal('0.00')
    for leave in unpaid:
        clipped = SimpleNamespace(
            start_date=max(leave.start_date, period.start_date),
            end_date=min(leave.end_date, period.end_date),
            day_part=leave.day_part,
        )
        days += Decimal(str(count_working_leave_days(clipped)))
    if days <= 0:
        return Decimal('0.00')
    if policy and policy.unpaid_leave_divisor == 'calendar_days':
        divisor = Decimal((period.end_date - period.start_date).days + 1)
    else:
        divisor = Decimal(str(count_working_leave_days(SimpleNamespace(
            start_date=period.start_date, end_date=period.end_date, day_part=LeaveRequest.DayPart.FULL,
        ))))
    if divisor <= 0:
        return Decimal('0.00')
    daily_rate = (record.basic_salary / divisor).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    return (daily_rate * days).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def calculate_attendance_deduction(record):
    from datetime import timedelta
    from types import SimpleNamespace
    from attendance.models import Attendance
    from leaves.models import LeaveRequest
    from leaves.services import count_working_leave_days, effective_leave_policy, is_working_day

    policy = effective_leave_policy(record.period.start_date)
    if not policy or not policy.deduct_attendance_absence:
        return Decimal('0.00')
    approved_leaves = LeaveRequest.objects.filter(
        employee_id=record.employee_id, status=LeaveRequest.Status.APPROVED,
        start_date__lte=record.period.end_date, end_date__gte=record.period.start_date,
    )
    covered_dates = set()
    for leave in approved_leaves:
        current = max(leave.start_date, record.period.start_date)
        stop = min(leave.end_date, record.period.end_date)
        while current <= stop:
            covered_dates.add(current)
            current += timedelta(days=1)
    attendance = Attendance.objects.filter(
        employee_id=record.employee_id,
        attendance_date__range=(record.period.start_date, record.period.end_date),
        status__in=[Attendance.Status.ABSENT, Attendance.Status.HALF_DAY],
    )
    units = Decimal('0.00')
    for row in attendance:
        if row.attendance_date not in covered_dates and is_working_day(row.attendance_date):
            units += Decimal('1.00') if row.status == Attendance.Status.ABSENT else Decimal('0.50')
    if not units:
        return Decimal('0.00')
    if policy.unpaid_leave_divisor == 'calendar_days':
        divisor = Decimal((record.period.end_date - record.period.start_date).days + 1)
    else:
        divisor = Decimal(str(count_working_leave_days(SimpleNamespace(
            start_date=record.period.start_date,
            end_date=record.period.end_date,
            day_part=LeaveRequest.DayPart.FULL,
        ))))
    if divisor <= 0:
        return Decimal('0.00')
    daily_rate = (record.basic_salary / divisor).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    return (daily_rate * units).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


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

    # Approved appraisal rates apply only from their effective date and only to
    # draft payroll periods. Finalized payroll records retain their salary snapshot.
    from appraisals.services import payroll_salary_as_of
    effective_salary = payroll_salary_as_of(record.employee, record.period.start_date)
    if effective_salary is not None:
        record.basic_salary = effective_salary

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
    gross = record.basic_salary + allowances + bonuses
    unpaid_leave_deduction = calculate_unpaid_leave_deduction(record)
    attendance_deduction = calculate_attendance_deduction(record)
    employee = record.employee
    effective_rules = PayrollDeductionRule.objects.filter(
        is_active=True, effective_from__lte=record.period.start_date,
    ).filter(Q(effective_to__isnull=True) | Q(effective_to__gte=record.period.start_date)).order_by('code')
    applicable_rules = {}
    for rule in effective_rules.order_by('code', '-effective_from'):
        applicable_rules.setdefault(rule.code, rule)
    snapshots = []
    statutory_total = Decimal('0.00')
    for rule in applicable_rules.values():
        eligible_types = rule.eligible_employment_types
        if eligible_types and employee.employment_type not in eligible_types:
            continue
        base = record.basic_salary if rule.salary_base == PayrollDeductionRule.SalaryBase.BASIC else gross
        if rule.minimum_salary is not None and base < rule.minimum_salary:
            continue
        if rule.maximum_salary is not None and base > rule.maximum_salary:
            continue
        amount = (base * rule.rate / Decimal('100')) if rule.method == PayrollDeductionRule.Method.PERCENTAGE else rule.rate
        if rule.cap_amount is not None:
            amount = min(amount, rule.cap_amount)
        amount = amount.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if amount:
            statutory_total += amount
            snapshots.append(PayrollDeductionSnapshot(
                payroll_record=record, rule_code=rule.code, rule_name=rule.name, amount=amount,
            ))
    deductions = component_deductions + additional_deductions + unpaid_leave_deduction + statutory_total + attendance_deduction
    net = gross - deductions
    if net < 0:
        raise PayrollWorkflowError('Total deductions cannot exceed gross salary.')

    record.total_allowances = allowances
    record.total_bonuses = bonuses
    record.gross_salary = gross
    record.total_deductions = deductions
    record.unpaid_leave_deduction = unpaid_leave_deduction
    record.statutory_deductions = statutory_total
    record.attendance_deduction = attendance_deduction
    record.net_salary = net
    record.status = PayrollRecord.Status.PROCESSED
    record.processed_by = actor
    record.processed_at = timezone.now()
    record.save(update_fields=[
        'basic_salary', 'total_allowances', 'total_bonuses', 'gross_salary', 'total_deductions',
        'net_salary', 'unpaid_leave_deduction', 'status', 'processed_by', 'processed_at', 'updated_at',
        'statutory_deductions',
        'attendance_deduction',
    ])
    PayrollDeductionSnapshot.objects.filter(payroll_record=record).delete()
    PayrollDeductionSnapshot.objects.bulk_create(snapshots)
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
