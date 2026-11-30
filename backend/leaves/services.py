from django.db import transaction
from django.utils import timezone

from datetime import date, timedelta
from datetime import date as date_type

from employees.models import Employee
from employees.permissions import is_hr_or_admin
from .models import CompanyHoliday, LeaveBalance, LeavePolicy, LeaveRequest


class LeaveReviewError(Exception):
    """Raised when a leave decision is not permitted by the review workflow."""


def ensure_no_leave_overlap(employee, start_date, end_date, exclude_id=None):
    conflicts = LeaveRequest.objects.filter(
        employee=employee,
        status__in=[LeaveRequest.Status.PENDING, LeaveRequest.Status.APPROVED],
        start_date__lte=end_date,
        end_date__gte=start_date,
    )
    if exclude_id is not None:
        conflicts = conflicts.exclude(pk=exclude_id)
    if conflicts.exists():
        raise ValueError('These dates overlap another pending or approved leave request.')


def effective_leave_policy(as_of):
    return LeavePolicy.objects.filter(effective_from__lte=as_of).order_by('-effective_from').first()


def is_working_day(day):
    policy = effective_leave_policy(day)
    weekdays = set(policy.working_weekdays if policy else [0, 1, 2, 3, 4])
    return day.weekday() in weekdays and not CompanyHoliday.objects.filter(date=day, is_optional=False).exists()


def count_working_leave_days(leave_request):
    start = leave_request.start_date
    end = leave_request.end_date
    if isinstance(start, str):
        start = date_type.fromisoformat(start)
    if isinstance(end, str):
        end = date_type.fromisoformat(end)
    holidays = set(CompanyHoliday.objects.filter(
        date__range=(start, end), is_optional=False,
    ).values_list('date', flat=True))
    days = 0
    current = start
    while current <= end:
        policy = effective_leave_policy(current)
        weekdays = set(policy.working_weekdays if policy else [0, 1, 2, 3, 4])
        if current.weekday() in weekdays and current not in holidays:
            days += 1
        current += timedelta(days=1)
    if leave_request.day_part != LeaveRequest.DayPart.FULL and days:
        return 0.5
    return float(days)


def can_review_leave(actor, employee):
    return bool(actor and actor.is_authenticated and (is_hr_or_admin(actor) or Employee.objects.filter(
        pk=employee.pk, reporting_manager__user=actor,
    ).exists()))


def _working_days_for_year(leave_request, year):
    from types import SimpleNamespace
    start = max(leave_request.start_date, date(year, 1, 1))
    end = min(leave_request.end_date, date(year, 12, 31))
    if end < start:
        return 0.0
    return count_working_leave_days(SimpleNamespace(start_date=start, end_date=end, day_part=leave_request.day_part))


def _ensure_leave_balance_available(leave_request):
    if leave_request.leave_type == LeaveRequest.LeaveType.UNPAID:
        return
    for year in range(leave_request.start_date.year, leave_request.end_date.year + 1):
        try:
            balance = LeaveBalance.objects.select_for_update().get(
                employee=leave_request.employee, year=year, leave_type=leave_request.leave_type,
            )
        except LeaveBalance.DoesNotExist as exc:
            raise LeaveReviewError(f'No {leave_request.leave_type} leave balance is assigned for {year}.') from exc
        approved = LeaveRequest.objects.filter(
            employee=leave_request.employee, leave_type=leave_request.leave_type,
            status=LeaveRequest.Status.APPROVED, start_date__lte=leave_request.end_date,
            end_date__gte=leave_request.start_date,
        ).exclude(pk=leave_request.pk)
        used = sum(_working_days_for_year(row, year) for row in approved)
        requested = _working_days_for_year(leave_request, year)
        if used + requested > float(balance.allocated_days):
            raise LeaveReviewError(f'Insufficient {leave_request.leave_type} leave balance for {year}.')


def review_leave_request(leave_request_id, reviewer, decision, remarks=''):
    if decision not in {LeaveRequest.Status.APPROVED, LeaveRequest.Status.REJECTED}:
        raise LeaveReviewError('A review decision must be approved or rejected.')
    if decision == LeaveRequest.Status.REJECTED and not remarks.strip():
        raise LeaveReviewError('A rejection reason is required.')

    with transaction.atomic():
        leave_request = LeaveRequest.objects.select_for_update(of=('self',)).select_related(
            'employee', 'employee__reporting_manager',
        ).get(pk=leave_request_id)
        if not can_review_leave(reviewer, leave_request.employee):
            raise LeaveReviewError('Only HR staff, administrators, or the employee’s reporting manager may review this request.')
        if leave_request.status != LeaveRequest.Status.PENDING:
            raise LeaveReviewError('Only pending leave requests may be reviewed.')
        if leave_request.employee.user_id == reviewer.pk:
            raise LeaveReviewError('Employees cannot review their own leave requests.')

        if decision == LeaveRequest.Status.APPROVED:
            _ensure_leave_balance_available(leave_request)

        leave_request.status = decision
        leave_request.reviewer = reviewer
        leave_request.reviewed_at = timezone.now()
        leave_request.review_remarks = remarks.strip()
        leave_request.save(update_fields=['status', 'reviewer', 'reviewed_at', 'review_remarks'])

    return leave_request
