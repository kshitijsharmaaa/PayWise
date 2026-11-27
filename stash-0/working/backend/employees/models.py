from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinLengthValidator, RegexValidator
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _


def validate_date_of_birth(value):
    if value > timezone.localdate():
        raise ValidationError(
            _('Date of birth cannot be in the future.'),
            code='future_date',
        )


employee_id_validator = RegexValidator(
    regex=r'^[A-Za-z0-9][A-Za-z0-9_-]*$',
    message=_('Employee ID may contain letters, numbers, hyphens, and underscores.'),
    code='invalid_employee_id',
)

phone_validator = RegexValidator(
    regex=r'^\+?[0-9\s().-]{7,20}$',
    message=_('Enter a valid phone number.'),
    code='invalid_phone',
)


class Department(models.Model):
    name = models.CharField(
        max_length=100,
        unique=True,
        validators=[MinLengthValidator(2)],
    )
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class Designation(models.Model):
    title = models.CharField(
        max_length=100,
        unique=True,
        validators=[MinLengthValidator(2)],
    )
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['title']

    def __str__(self):
        return self.title


class Employee(models.Model):
    class EmploymentStatus(models.TextChoices):
        ACTIVE = 'active', _('Active')
        INACTIVE = 'inactive', _('Inactive')
        TERMINATED = 'terminated', _('Terminated')

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='employee_profile',
    )
    employee_id = models.CharField(
        max_length=20,
        unique=True,
        validators=[MinLengthValidator(2), employee_id_validator],
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name='employees',
    )
    designation = models.ForeignKey(
        Designation,
        on_delete=models.PROTECT,
        related_name='employees',
    )
    phone = models.CharField(max_length=20, blank=True, validators=[phone_validator])
    hire_date = models.DateField()
    date_of_birth = models.DateField(validators=[validate_date_of_birth])
    address = models.TextField(blank=True)
    employment_status = models.CharField(
        max_length=12,
        choices=EmploymentStatus.choices,
        default=EmploymentStatus.ACTIVE,
    )
    must_change_password = models.BooleanField(default=False)
    password_changed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['employee_id']

    def __str__(self):
        return f'{self.employee_id} — {self.user}'
