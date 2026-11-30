from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import PayrollAdjustment, PayrollDeductionRule, PayrollDeductionSnapshot, PayrollPeriod, PayrollRecord


class ModelValidationMixin:
    def validate_model(self, instance):
        try:
            instance.full_clean(validate_unique=False, validate_constraints=False)
        except DjangoValidationError as exc:
            if hasattr(exc, 'message_dict'):
                raise serializers.ValidationError(exc.message_dict) from exc
            raise serializers.ValidationError(exc.messages) from exc


class PayrollPeriodSerializer(ModelValidationMixin, serializers.ModelSerializer):
    class Meta:
        model = PayrollPeriod
        fields = ['id', 'start_date', 'end_date', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        instance = self.instance or PayrollPeriod()
        for field, value in attrs.items():
            setattr(instance, field, value)
        self.validate_model(instance)
        duplicates = PayrollPeriod.objects.filter(
            start_date=instance.start_date,
            end_date=instance.end_date,
        )
        if self.instance:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError('A payroll period with these dates already exists.')
        return attrs


class PayrollAdjustmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayrollAdjustment
        fields = [
            'id', 'payroll_record', 'adjustment_type', 'amount', 'reason',
            'created_by', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at', 'updated_at']

    def validate(self, attrs):
        if self.instance and 'payroll_record' in attrs and attrs['payroll_record'] != self.instance.payroll_record:
            raise serializers.ValidationError({
                'payroll_record': 'An adjustment cannot be moved to another payroll record.',
            })
        return attrs


class PayrollDeductionSnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayrollDeductionSnapshot
        fields = ['id', 'rule_code', 'rule_name', 'amount']


class PayrollRecordSerializer(ModelValidationMixin, serializers.ModelSerializer):
    basic_salary = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=0,
        required=False,
    )
    deduction_snapshots = PayrollDeductionSnapshotSerializer(many=True, read_only=True)

    class Meta:
        model = PayrollRecord
        fields = [
            'id', 'employee', 'period', 'basic_salary', 'total_allowances',
            'total_bonuses', 'gross_salary', 'total_deductions', 'net_salary',
            'unpaid_leave_deduction',
            'statutory_deductions', 'deduction_snapshots',
            'attendance_deduction',
            'status', 'processed_by', 'processed_at', 'approved_by', 'approved_at',
            'paid_by', 'paid_at', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'total_allowances', 'total_bonuses', 'gross_salary',
            'total_deductions', 'net_salary', 'status', 'processed_by',
            'unpaid_leave_deduction',
            'statutory_deductions', 'deduction_snapshots',
            'attendance_deduction',
            'processed_at', 'approved_by', 'approved_at', 'paid_by', 'paid_at',
            'created_at', 'updated_at',
        ]

    def validate(self, attrs):
        instance = self.instance or PayrollRecord(
            total_allowances=0,
            total_bonuses=0,
            gross_salary=0,
            total_deductions=0,
            net_salary=0,
        )
        for field, value in attrs.items():
            setattr(instance, field, value)
        if not self.instance and instance.employee_id and instance.period_id:
            from appraisals.services import payroll_salary_as_of

            effective_salary = payroll_salary_as_of(instance.employee, instance.period.start_date)
            if effective_salary is not None:
                submitted_salary = attrs.get('basic_salary')
                if submitted_salary is not None and submitted_salary != effective_salary:
                    raise serializers.ValidationError({
                        'basic_salary': 'Basic salary must match the approved effective salary for this payroll period.'
                    })
                instance.basic_salary = effective_salary
                attrs['basic_salary'] = effective_salary
        if instance.basic_salary is None:
            raise serializers.ValidationError({'basic_salary': 'Basic salary is required unless an approved effective salary exists.'})
        duplicates = PayrollRecord.objects.filter(
            employee=instance.employee,
            period=instance.period,
        )
        if self.instance:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError({
                'period': 'A payroll record already exists for this employee and period.',
            })
        if instance.basic_salary is not None:
            if not self.instance:
                instance.gross_salary = instance.basic_salary
                instance.net_salary = instance.basic_salary
            elif instance.status == PayrollRecord.Status.DRAFT:
                instance.gross_salary = (
                    instance.basic_salary + instance.total_allowances + instance.total_bonuses
                )
                instance.net_salary = instance.gross_salary - instance.total_deductions
                if instance.net_salary < 0:
                    raise serializers.ValidationError({
                        'basic_salary': 'Basic salary cannot be lower than current deductions.',
                    })
        self.validate_model(instance)
        return attrs


class PayrollDeductionRuleSerializer(ModelValidationMixin, serializers.ModelSerializer):
    class Meta:
        model = PayrollDeductionRule
        fields = [
            'id', 'code', 'name', 'method', 'rate', 'salary_base', 'minimum_salary',
            'maximum_salary', 'cap_amount', 'eligible_employment_types', 'effective_from',
            'effective_to', 'is_active', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        instance = self.instance or PayrollDeductionRule()
        for field, value in attrs.items():
            setattr(instance, field, value)
        self.validate_model(instance)
        return attrs
