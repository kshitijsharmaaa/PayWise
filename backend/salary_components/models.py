from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


class SalaryComponent(models.Model):
    class ComponentType(models.TextChoices):
        ALLOWANCE = 'allowance', _('Allowance')
        DEDUCTION = 'deduction', _('Deduction')

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name='salary_components',
    )
    component_type = models.CharField(max_length=10, choices=ComponentType.choices)
    name = models.CharField(max_length=100)
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    is_active = models.BooleanField(default=True)
    effective_start_date = models.DateField()
    effective_end_date = models.DateField(null=True, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['employee__employee_id', 'component_type', 'name', 'effective_start_date']
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name='salary_component_amount_positive',
            ),
            models.CheckConstraint(
                condition=Q(component_type__in=['allowance', 'deduction']),
                name='salary_component_type_valid',
            ),
            models.CheckConstraint(
                condition=(
                    Q(effective_end_date__isnull=True)
                    | Q(effective_end_date__gte=models.F('effective_start_date'))
                ),
                name='salary_component_end_on_or_after_start',
            ),
        ]

    def clean(self):
        super().clean()
        errors = {}
        if self.amount is not None and self.amount <= 0:
            errors['amount'] = _('Amount must be greater than zero.')
        if self.component_type not in self.ComponentType.values:
            errors['component_type'] = _('Select a valid salary component type.')
        if (
            self.effective_start_date
            and self.effective_end_date
            and self.effective_end_date < self.effective_start_date
        ):
            errors['effective_end_date'] = _('End date cannot precede start date.')

        if (
            self.is_active
            and self.employee_id
            and self.component_type in self.ComponentType.values
            and self.name
            and self.effective_start_date
        ):
            overlaps = type(self).objects.filter(
                employee_id=self.employee_id,
                component_type=self.component_type,
                name__iexact=self.name,
                is_active=True,
            ).filter(
                Q(effective_end_date__isnull=True)
                | Q(effective_end_date__gte=self.effective_start_date)
            )
            if self.effective_end_date:
                overlaps = overlaps.filter(
                    effective_start_date__lte=self.effective_end_date
                )
            if self.pk:
                overlaps = overlaps.exclude(pk=self.pk)
            if overlaps.exists():
                errors['name'] = _(
                    'An active component with this employee, type, and name has an overlapping effective period.'
                )

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f'{self.employee.employee_id} — {self.name} ({self.component_type})'
