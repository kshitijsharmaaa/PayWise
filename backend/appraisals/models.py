from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils.translation import gettext_lazy as _

from employees.models import Employee


class Appraisal(models.Model):
    class Decision(models.TextChoices):
        PENDING = 'pending', _('Pending')
        UNDER_REVIEW = 'under_review', _('Under Review')
        APPROVED = 'approved', _('Approved')
        REJECTED = 'rejected', _('Rejected')
        ON_HOLD = 'on_hold', _('On Hold')

    class HoldReason(models.TextChoices):
        PERFORMANCE = 'performance_improvement', _('Performance Improvement Required')
        MANAGEMENT = 'pending_management_approval', _('Pending Management Approval')
        INCOMPLETE = 'incomplete_review', _('Incomplete Performance Review')
        BUDGET = 'budget_constraints', _('Budget Constraints')
        ATTENDANCE = 'attendance_concerns', _('Attendance Concerns')
        COMPLIANCE = 'policy_compliance_review', _('Policy Compliance Review')
        OTHER = 'other', _('Other')

    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name='appraisals')
    appraisal_period = models.CharField(max_length=100)
    current_salary = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    performance_rating = models.DecimalField(max_digits=3, decimal_places=2, validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('5.00'))])
    hike_percentage = models.DecimalField(max_digits=5, decimal_places=2, validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('100.00'))])
    hike_amount = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    revised_salary = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    appraisal_remarks = models.TextField(blank=True)
    approved_hike_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('100.00'))],
        null=True,
        blank=True,
    )
    approved_revised_salary = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))],
        null=True, blank=True,
    )
    hold_reason_code = models.CharField(max_length=32, choices=HoldReason.choices, blank=True)
    decision = models.CharField(max_length=16, choices=Decision.choices, default=Decision.PENDING)
    hold_reason = models.TextField(blank=True)
    decision_remarks = models.TextField(blank=True)
    appraisal_date = models.DateField()
    effective_date = models.DateField()
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='created_appraisals')
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='decided_appraisals', null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-appraisal_date', '-id']
        constraints = [
            models.UniqueConstraint(fields=['employee', 'appraisal_period'], name='appraisal_employee_period_unique'),
            models.CheckConstraint(condition=Q(current_salary__gte=0) & Q(hike_amount__gte=0) & Q(revised_salary__gte=0), name='appraisal_salary_values_nonnegative'),
            models.CheckConstraint(condition=Q(hike_percentage__gte=0) & Q(hike_percentage__lte=100), name='appraisal_hike_percentage_range'),
            models.CheckConstraint(condition=Q(performance_rating__gte=0) & Q(performance_rating__lte=5), name='appraisal_rating_range'),
            models.CheckConstraint(condition=Q(revised_salary=F('current_salary') + F('hike_amount')), name='appraisal_revised_salary_matches'),
            models.CheckConstraint(condition=~Q(decision='on_hold') | ~Q(hold_reason_code=''), name='appraisal_on_hold_requires_reason_code'),
            models.CheckConstraint(
                condition=(Q(approved_hike_percentage__isnull=True, approved_revised_salary__isnull=True)
                           | Q(approved_hike_percentage__isnull=False, approved_revised_salary__isnull=False)),
                name='appraisal_approved_salary_fields_match',
            ),
            models.CheckConstraint(
                condition=~Q(decision='approved') | Q(approved_hike_percentage__isnull=False),
                name='appraisal_approval_requires_approved_salary',
            ),
            models.CheckConstraint(condition=Q(effective_date__gte=F('appraisal_date')), name='appraisal_effective_on_or_after_date'),
        ]


class AppraisalDecisionHistory(models.Model):
    appraisal = models.ForeignKey(Appraisal, on_delete=models.PROTECT, related_name='decision_history')
    previous_decision = models.CharField(max_length=16, blank=True)
    decision = models.CharField(max_length=16, choices=Appraisal.Decision.choices)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='appraisal_decision_events')
    hold_reason = models.TextField(blank=True)
    hold_reason_code = models.CharField(max_length=32, choices=Appraisal.HoldReason.choices, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']


class SalaryHistory(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name='base_salary_history')
    base_salary = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    effective_from = models.DateField()
    source_appraisal = models.OneToOneField(Appraisal, on_delete=models.PROTECT, related_name='salary_change', null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='recorded_salary_history')
    remarks = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['employee__employee_id', 'effective_from']
        constraints = [
            models.UniqueConstraint(fields=['employee', 'effective_from'], name='salary_history_employee_effective_unique'),
            models.UniqueConstraint(fields=['employee'], condition=Q(source_appraisal__isnull=True), name='salary_history_one_initial_per_employee'),
            models.CheckConstraint(condition=Q(base_salary__gte=0), name='salary_history_base_nonnegative'),
            models.CheckConstraint(
                condition=(Q(source_appraisal__isnull=True, base_salary__gt=0) | Q(source_appraisal__isnull=False, base_salary__gte=0)),
                name='salary_history_initial_positive',
            ),
        ]
