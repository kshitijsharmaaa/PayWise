from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinLengthValidator, RegexValidator
from django.db import IntegrityError, models, transaction
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from uuid import uuid4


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
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name='designations',
        null=True,
        blank=True,
        help_text=_('Leave blank to make this designation available to all departments.'),
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['title']

    def __str__(self):
        return self.title


class Employee(models.Model):
    class Gender(models.TextChoices):
        FEMALE = 'female', _('Female')
        MALE = 'male', _('Male')
        NON_BINARY = 'non_binary', _('Non-binary')
        PREFER_NOT_TO_SAY = 'prefer_not_to_say', _('Prefer not to say')

    class MaritalStatus(models.TextChoices):
        SINGLE = 'single', _('Single')
        MARRIED = 'married', _('Married')
        DIVORCED = 'divorced', _('Divorced')
        WIDOWED = 'widowed', _('Widowed')
        SEPARATED = 'separated', _('Separated')
        PREFER_NOT_TO_SAY = 'prefer_not_to_say', _('Prefer not to say')

    class FamilyRelationship(models.TextChoices):
        SPOUSE = 'spouse', _('Spouse')
        GUARDIAN = 'guardian', _('Guardian')
        FATHER = 'father', _('Father')
        MOTHER = 'mother', _('Mother')
        BROTHER = 'brother', _('Brother')
        SISTER = 'sister', _('Sister')
        SON = 'son', _('Son')
        DAUGHTER = 'daughter', _('Daughter')
        LEGAL_GUARDIAN = 'legal_guardian', _('Legal Guardian')
        OTHER = 'other', _('Other')

    class EmploymentType(models.TextChoices):
        FULL_TIME = 'full_time', _('Full-time')
        PART_TIME = 'part_time', _('Part-time')
        CONTRACT = 'contract', _('Contract')
        TEMPORARY = 'temporary', _('Temporary')
        INTERN = 'intern', _('Intern')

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
    first_name = models.CharField(max_length=150, blank=True, default='')
    middle_name = models.CharField(max_length=150, blank=True, default='')
    last_name = models.CharField(max_length=150, blank=True, default='')
    email = models.EmailField(max_length=254, blank=True, null=True)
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
    address = models.TextField()
    current_address = models.TextField(blank=True, default='')
    same_as_permanent_address = models.BooleanField(default=False)
    gender = models.CharField(max_length=20, choices=Gender.choices, blank=True)
    marital_status = models.CharField(max_length=20, choices=MaritalStatus.choices, blank=True)
    family_relationship = models.CharField(
        max_length=20,
        choices=FamilyRelationship.choices,
        blank=True,
    )
    family_member_name = models.CharField(max_length=150, blank=True)
    family_contact_number = models.CharField(max_length=20, blank=True, validators=[phone_validator])
    emergency_contact_number = models.CharField(max_length=20, blank=True, validators=[phone_validator])
    emergency_contact_relationship = models.CharField(max_length=20, choices=FamilyRelationship.choices, blank=True)
    employment_type = models.CharField(
        max_length=12,
        choices=EmploymentType.choices,
        default=EmploymentType.FULL_TIME,
    )
    reporting_manager = models.ForeignKey(
        'self',
        on_delete=models.PROTECT,
        related_name='direct_reports',
        null=True,
        blank=True,
    )
    employment_status = models.CharField(
        max_length=12,
        choices=EmploymentStatus.choices,
        default=EmploymentStatus.ACTIVE,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['employee_id']
        constraints = [
            models.UniqueConstraint(
                Lower('email'),
                condition=models.Q(email__isnull=False),
                name='employees_employee_email_ci_uniq',
            ),
        ]

    @staticmethod
    def generate_employee_id():
        return f'PW-{uuid4().hex[:10].upper()}'

    def save(self, *args, **kwargs):
        if self.employee_id:
            return super().save(*args, **kwargs)

        # The database unique constraint remains the final concurrency guard.
        for _attempt in range(5):
            self.employee_id = self.generate_employee_id()
            try:
                with transaction.atomic():
                    return super().save(*args, **kwargs)
            except IntegrityError:
                self.employee_id = ''
        raise IntegrityError('Could not allocate a unique employee ID.')

    def __str__(self):
        return f'{self.employee_id} — {self.user}'
