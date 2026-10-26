from django.contrib import admin, messages

from .models import LeaveRequest
from .services import LeaveReviewError, review_leave_request


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ('employee', 'leave_type', 'start_date', 'end_date', 'status', 'submitted_at')
    list_filter = ('status', 'leave_type')
    search_fields = ('employee__employee_id', 'employee__user__username', 'reason')
    readonly_fields = ('submitted_at', 'status', 'reviewer', 'reviewed_at')
    actions = ('approve_pending_requests', 'reject_pending_requests')

    def get_readonly_fields(self, request, obj=None):
        if obj is not None and obj.status != LeaveRequest.Status.PENDING:
            return tuple(field.name for field in self.model._meta.fields)
        return super().get_readonly_fields(request, obj)

    def has_delete_permission(self, request, obj=None):
        return False

    def _review_selected(self, request, queryset, decision):
        reviewed = 0
        skipped = 0
        for request_id in queryset.values_list('pk', flat=True):
            try:
                review_leave_request(request_id, request.user, decision)
                reviewed += 1
            except (LeaveReviewError, LeaveRequest.DoesNotExist):
                skipped += 1

        if reviewed:
            self.message_user(
                request,
                f'{reviewed} pending leave request(s) reviewed.',
                level=messages.SUCCESS,
            )
        if skipped:
            self.message_user(
                request,
                f'{skipped} request(s) skipped; only another employee’s pending request can be reviewed.',
                level=messages.WARNING,
            )

    @admin.action(description='Approve selected pending leave requests')
    def approve_pending_requests(self, request, queryset):
        self._review_selected(request, queryset, LeaveRequest.Status.APPROVED)

    @admin.action(description='Reject selected pending leave requests')
    def reject_pending_requests(self, request, queryset):
        self._review_selected(request, queryset, LeaveRequest.Status.REJECTED)
