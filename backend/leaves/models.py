from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


class LeavePolicy(models.Model):
    """Effective dated company work calendar and leave deduction settings."""

    effective_from = models.DateField(unique=True)
    working_weekdays = models.JSONField(default=list, help_text='ISO weekdays: Monday=0 through Sunday=6.')
    unpaid_leave_divisor = models.CharField(
        max_length=16,
        choices=[('working_days', 'Working days in period'), ('calendar_days', 'Calendar days in period')],
        default='working_days',
    )
    deduct_attendance_absence = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-effective_from']

    def clean(self):
        super().clean()
        if not isinstance(self.working_weekdays, list) or not self.working_weekdays or any(
            not isinstance(day, int) or day < 0 or day > 6 for day in self.working_weekdays
        ):
            raise ValidationError({'working_weekdays': _('Select one or more weekdays from Monday to Sunday.')})
        if len(set(self.working_weekdays)) != len(self.working_weekdays):
            raise ValidationError({'working_weekdays': _('Weekdays cannot be duplicated.')})


class CompanyHoliday(models.Model):
    date = models.DateField(unique=True)
    name = models.CharField(max_length=120)
    is_optional = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['date', 'name']

    def __str__(self):
        return f'{self.date}: {self.name}'


class LeaveBalance(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name='leave_balances')
    year = models.PositiveSmallIntegerField()
    leave_type = models.CharField(max_length=12, choices=[
        ('annual', 'Annual'), ('sick', 'Sick'), ('personal', 'Personal'),
    ])
    allocated_days = models.DecimalField(max_digits=6, decimal_places=2, default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['employee', 'year', 'leave_type'], name='leave_balance_employee_year_type_unique')]

    def clean(self):
        super().clean()
        if self.allocated_days < 0:
            raise ValidationError({'allocated_days': _('Allocated leave cannot be negative.')})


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

    class DayPart(models.TextChoices):
        FULL = 'full', _('Full day')
        AM = 'am', _('First half')
        PM = 'pm', _('Second half')

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='leave_requests',
    )
    leave_type = models.CharField(max_length=12, choices=LeaveType.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    day_part = models.CharField(max_length=4, choices=DayPart.choices, default=DayPart.FULL)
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
                condition=Q(day_part='full') | Q(start_date=models.F('end_date')),
                name='half_day_leave_single_date',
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
        if self.day_part != self.DayPart.FULL and self.start_date != self.end_date:
            errors['end_date'] = _('Half-day leave must apply to a single date.')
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
