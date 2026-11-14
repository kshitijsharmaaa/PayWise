from django.db import transaction
from django.utils import timezone

from .models import LeaveRequest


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


def review_leave_request(leave_request_id, reviewer, decision, remarks=''):
    if not reviewer.is_authenticated or not (reviewer.is_staff or reviewer.is_superuser):
        raise LeaveReviewError('Only staff may review leave requests.')
    if decision not in {LeaveRequest.Status.APPROVED, LeaveRequest.Status.REJECTED}:
        raise LeaveReviewError('A review decision must be approved or rejected.')

    with transaction.atomic():
        leave_request = LeaveRequest.objects.select_for_update().select_related(
            'employee',
        ).get(pk=leave_request_id)
        if leave_request.status != LeaveRequest.Status.PENDING:
            raise LeaveReviewError('Only pending leave requests may be reviewed.')
        if leave_request.employee.user_id == reviewer.pk:
            raise LeaveReviewError('Employees cannot review their own leave requests.')

        leave_request.status = decision
        leave_request.reviewer = reviewer
        leave_request.reviewed_at = timezone.now()
        leave_request.review_remarks = remarks.strip()
        leave_request.save(update_fields=['status', 'reviewer', 'reviewed_at', 'review_remarks'])

    return leave_request
