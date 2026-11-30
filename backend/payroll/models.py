from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


money_validator = MinValueValidator(Decimal('0.00'))


class PayrollPeriod(models.Model):
    start_date = models.DateField()
    end_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-start_date']
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__gte=F('start_date')),
                name='payroll_period_end_on_or_after_start',
            ),
            models.UniqueConstraint(
                fields=['start_date', 'end_date'],
                name='payroll_period_unique_range',
            ),
        ]

    def clean(self):
        super().clean()
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({'end_date': _('End date cannot precede start date.')})

    def __str__(self):
        return f'{self.start_date} to {self.end_date}'


class PayrollRecord(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', _('Draft')
        PROCESSED = 'processed', _('Processed')
        APPROVED = 'approved', _('Approved')
        PAID = 'paid', _('Paid')

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='payroll_records',
    )
    period = models.ForeignKey(
        PayrollPeriod,
        on_delete=models.PROTECT,
        related_name='payroll_records',
    )
    basic_salary = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[money_validator],
    )
    total_allowances = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[money_validator],
    )
    total_bonuses = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[money_validator],
    )
    gross_salary = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[money_validator],
    )
    total_deductions = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[money_validator],
    )
    unpaid_leave_deduction = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal('0.00'), validators=[money_validator],
    )
    statutory_deductions = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal('0.00'), validators=[money_validator],
    )
    attendance_deduction = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal('0.00'), validators=[money_validator],
    )
    net_salary = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[money_validator],
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='processed_payroll_records',
        null=True,
        blank=True,
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='approved_payroll_records',
        null=True,
        blank=True,
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='paid_payroll_records',
        null=True,
        blank=True,
    )
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-period__start_date', 'employee__employee_id']
        constraints = [
            models.UniqueConstraint(
                fields=['employee', 'period'],
                name='payroll_record_unique_employee_period',
            ),
            models.CheckConstraint(
                condition=Q(status__in=['draft', 'processed', 'approved', 'paid']),
                name='payroll_record_status_valid',
            ),
            models.CheckConstraint(
                condition=(
                    Q(basic_salary__gte=0)
                    & Q(total_allowances__gte=0)
                    & Q(total_bonuses__gte=0)
                    & Q(gross_salary__gte=0)
                    & Q(total_deductions__gte=0)
                    & Q(net_salary__gte=0)
                ),
                name='payroll_record_amounts_nonnegative',
            ),
            models.CheckConstraint(
                condition=Q(gross_salary=F('basic_salary') + F('total_allowances') + F('total_bonuses')),
                name='payroll_record_gross_matches_components',
            ),
            models.CheckConstraint(
                condition=Q(net_salary=F('gross_salary') - F('total_deductions')),
                name='payroll_record_net_matches_totals',
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        status='draft',
                        processed_by__isnull=True,
                        processed_at__isnull=True,
                        approved_by__isnull=True,
                        approved_at__isnull=True,
                        paid_by__isnull=True,
                        paid_at__isnull=True,
                    )
                    | Q(
                        status='processed',
                        processed_by__isnull=False,
                        processed_at__isnull=False,
                        approved_by__isnull=True,
                        approved_at__isnull=True,
                        paid_by__isnull=True,
                        paid_at__isnull=True,
                    )
                    | Q(
                        status='approved',
                        processed_by__isnull=False,
                        processed_at__isnull=False,
                        approved_by__isnull=False,
                        approved_at__isnull=False,
                        paid_by__isnull=True,
                        paid_at__isnull=True,
                    )
                    | Q(
                        status='paid',
                        processed_by__isnull=False,
                        processed_at__isnull=False,
                        approved_by__isnull=False,
                        approved_at__isnull=False,
                        paid_by__isnull=False,
                        paid_at__isnull=False,
                    )
                ),
                name='payroll_record_workflow_metadata_valid',
            ),
        ]

    def clean(self):
        super().clean()
        errors = {}
        amount_fields = (
            'basic_salary', 'total_allowances', 'total_bonuses',
            'gross_salary', 'total_deductions', 'net_salary',
        )
        if any(getattr(self, field) is not None and getattr(self, field) < 0 for field in amount_fields):
            errors['basic_salary'] = _('Payroll amounts cannot be negative.')
        if self.gross_salary != self.basic_salary + self.total_allowances + self.total_bonuses:
            errors['gross_salary'] = _('Gross salary must equal basic salary plus allowances and bonuses.')
        if self.net_salary != self.gross_salary - self.total_deductions:
            errors['net_salary'] = _('Net salary must equal gross salary minus deductions.')
        if self.net_salary is not None and self.net_salary < 0:
            errors['net_salary'] = _('Deductions cannot exceed gross salary.')
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f'{self.employee.employee_id} — {self.period} ({self.status})'


class PayrollAdjustment(models.Model):
    class AdjustmentType(models.TextChoices):
        BONUS = 'bonus', _('Bonus')
        DEDUCTION = 'deduction', _('Additional deduction')

    payroll_record = models.ForeignKey(
        PayrollRecord,
        on_delete=models.CASCADE,
        related_name='adjustments',
    )
    adjustment_type = models.CharField(max_length=10, choices=AdjustmentType.choices)
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    reason = models.CharField(max_length=255)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='payroll_adjustments',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at', 'id']
        constraints = [
            models.CheckConstraint(
                condition=Q(adjustment_type__in=['bonus', 'deduction']),
                name='payroll_adjustment_type_valid',
            ),
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name='payroll_adjustment_amount_positive',
            ),
        ]

    def __str__(self):
        return f'{self.adjustment_type}: {self.amount} ({self.reason})'


class PayrollDeductionRule(models.Model):
    class Method(models.TextChoices):
        PERCENTAGE = 'percentage', _('Percentage')
        FIXED = 'fixed', _('Fixed amount')

    class SalaryBase(models.TextChoices):
        BASIC = 'basic', _('Basic salary')
        GROSS = 'gross', _('Gross earnings')

    code = models.SlugField(max_length=32)
    name = models.CharField(max_length=120)
    method = models.CharField(max_length=12, choices=Method.choices)
    rate = models.DecimalField(max_digits=8, decimal_places=4, validators=[MinValueValidator(Decimal('0.00'))])
    salary_base = models.CharField(max_length=8, choices=SalaryBase.choices, default=SalaryBase.BASIC)
    minimum_salary = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, validators=[money_validator])
    maximum_salary = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, validators=[money_validator])
    cap_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, validators=[money_validator])
    eligible_employment_types = models.JSONField(default=list, blank=True)
    effective_from = models.DateField()
    effective_to = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['code', '-effective_from']
        constraints = [
            models.UniqueConstraint(fields=['code', 'effective_from'], name='payroll_rule_code_effective_unique'),
            models.CheckConstraint(condition=Q(effective_to__isnull=True) | Q(effective_to__gte=F('effective_from')), name='payroll_rule_effective_date_range'),
            models.CheckConstraint(condition=Q(maximum_salary__isnull=True) | Q(minimum_salary__isnull=True) | Q(maximum_salary__gte=F('minimum_salary')), name='payroll_rule_salary_threshold_range'),
        ]

    def clean(self):
        super().clean()
        if self.method == self.Method.PERCENTAGE and self.rate > 100:
            raise ValidationError({'rate': _('Percentage rules cannot exceed 100%.')})
        allowed = set(Employee.EmploymentType.values)
        if not isinstance(self.eligible_employment_types, list) or set(self.eligible_employment_types) - allowed:
            raise ValidationError({'eligible_employment_types': _('Choose valid employment types.')})


class PayrollDeductionSnapshot(models.Model):
    payroll_record = models.ForeignKey(PayrollRecord, on_delete=models.CASCADE, related_name='deduction_snapshots')
    rule_code = models.CharField(max_length=32)
    rule_name = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=14, decimal_places=2, validators=[money_validator])

    class Meta:
        ordering = ['rule_code']
        constraints = [models.UniqueConstraint(fields=['payroll_record', 'rule_code'], name='payroll_deduction_snapshot_unique_rule')]
