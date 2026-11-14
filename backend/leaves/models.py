from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


class LeaveRequest(models.Model):
    class LeaveType(models.TextChoices):
        ANNUAL = 'annual', _('Annual')
        SICK = 'sick', _('Sick')
        PERSONAL = 'personal', _('Personal')
        UNPAID = 'unpaid', _('Unpaid')
        OTHER = 'other', _('Other')

    class Status(models.TextChoices):
        PENDING = 'pending', _('Pending')
        APPROVED = 'approved', _('Approved')
        REJECTED = 'rejected', _('Rejected')

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='leave_requests',
    )
    leave_type = models.CharField(max_length=12, choices=LeaveType.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='reviewed_leave_requests',
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_remarks = models.TextField(blank=True)

    class Meta:
        ordering = ['-submitted_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__gte=models.F('start_date')),
                name='leaves_end_date_on_or_after_start',
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        status='pending',
                        reviewer__isnull=True,
                        reviewed_at__isnull=True,
                    )
                    | Q(
                        status__in=['approved', 'rejected'],
                        reviewer__isnull=False,
                        reviewed_at__isnull=False,
                    )
                ),
                name='leaves_review_fields_match_status',
            ),
        ]

    def clean(self):
        super().clean()
        errors = {}
        if self.start_date and self.end_date and self.end_date < self.start_date:
            errors['end_date'] = _('End date cannot precede start date.')
        if self.status == self.Status.PENDING:
            if self.reviewer_id or self.reviewed_at:
                errors['status'] = _('Pending requests cannot have review details.')
        elif not self.reviewer_id or not self.reviewed_at:
            errors['status'] = _('Reviewed requests must include reviewer and review time.')
        if self.reviewer_id and self.employee_id:
            if self.employee.user_id == self.reviewer_id:
                errors['reviewer'] = _('Employees cannot review their own leave requests.')
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f'{self.employee.employee_id} — {self.leave_type} ({self.status})'
