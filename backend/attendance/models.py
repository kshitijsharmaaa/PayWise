from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


class AttendanceStatus(models.TextChoices):
    PRESENT = 'present', _('Present')
    ABSENT = 'absent', _('Absent')
    LATE = 'late', _('Late')
    HALF_DAY = 'half_day', _('Half-day')


class Attendance(models.Model):
    Status = AttendanceStatus

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='attendance_records',
    )
    attendance_date = models.DateField()
    check_in = models.TimeField(null=True, blank=True)
    check_out = models.TimeField(null=True, blank=True)
    status = models.CharField(
        max_length=10,
        choices=AttendanceStatus.choices,
        default=AttendanceStatus.PRESENT,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-attendance_date', 'employee__employee_id']
        constraints = [
            models.UniqueConstraint(
                fields=['employee', 'attendance_date'],
                name='attendance_unique_employee_date',
            ),
            models.CheckConstraint(
                condition=(
                    Q(check_in__isnull=True)
                    | Q(check_out__isnull=True)
                    | Q(check_out__gt=F('check_in'))
                ),
                name='attendance_checkout_after_checkin',
            ),
            models.CheckConstraint(
                condition=Q(status__in=AttendanceStatus.values),
                name='attendance_status_valid',
            ),
        ]

    def clean(self):
        super().clean()
        if self.check_in is not None and self.check_out is not None:
            if self.check_out <= self.check_in:
                raise ValidationError({
                    'check_out': _('Check-out must be later than check-in.'),
                })

    def __str__(self):
        return f'{self.employee.employee_id} — {self.attendance_date}'
