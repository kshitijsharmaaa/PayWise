from django.db import transaction
from django.utils import timezone

from .models import LeaveRequest


class LeaveReviewError(Exception):
    """Raised when a leave decision is not permitted by the review workflow."""


def review_leave_request(leave_request_id, reviewer, decision):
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
        leave_request.save(update_fields=['status', 'reviewer', 'reviewed_at'])

    return leave_request
