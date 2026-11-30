from decimal import Decimal

from rest_framework import serializers

from employees.models import Employee

from .models import Appraisal, AppraisalDecisionHistory, SalaryHistory
from .services import calculate_hike, create_appraisal, create_initial_salary


class AppraisalDecisionHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source='actor.get_username', read_only=True)

    class Meta:
        model = AppraisalDecisionHistory
        fields = ['id', 'previous_decision', 'decision', 'actor', 'actor_name', 'hold_reason_code', 'hold_reason', 'remarks', 'created_at']


class AppraisalSerializer(serializers.ModelSerializer):
    expected_hike_percentage = serializers.DecimalField(
        source='hike_percentage', max_digits=5, decimal_places=2, min_value=Decimal('0.00'), max_value=Decimal('100.00'), required=False,
    )
    expected_revised_salary = serializers.DecimalField(
        source='revised_salary', max_digits=14, decimal_places=2, read_only=True,
    )
    employee = serializers.PrimaryKeyRelatedField(queryset=Employee.objects.all())
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    employee_name = serializers.SerializerMethodField()
    decided_by_name = serializers.SerializerMethodField()
    department = serializers.CharField(source='employee.department.name', read_only=True)
    designation = serializers.CharField(source='employee.designation.title', read_only=True)
    decision_history = AppraisalDecisionHistorySerializer(many=True, read_only=True)

    class Meta:
        model = Appraisal
        fields = [
            'id', 'employee', 'employee_id', 'employee_name', 'department', 'designation',
            'appraisal_period', 'current_salary', 'performance_rating', 'hike_percentage',
            'expected_hike_percentage', 'hike_amount', 'revised_salary', 'expected_revised_salary',
            'approved_hike_percentage', 'approved_revised_salary', 'appraisal_remarks', 'decision',
            'hold_reason_code', 'hold_reason',
            'decision_remarks', 'appraisal_date', 'effective_date', 'created_by', 'decided_by', 'decided_by_name',
            'decided_at', 'decision_history', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'hike_amount', 'revised_salary', 'expected_revised_salary', 'approved_hike_percentage', 'approved_revised_salary', 'decision', 'hold_reason_code', 'hold_reason', 'decision_remarks', 'created_by', 'decided_by', 'decided_at', 'decision_history', 'created_at', 'updated_at']

    def get_employee_name(self, obj):
        return f'{obj.employee.first_name} {obj.employee.last_name}'.strip()

    def get_decided_by_name(self, obj):
        if not obj.decided_by_id:
            return None
        return obj.decided_by.get_full_name().strip() or obj.decided_by.get_username()

    def validate_appraisal_period(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Appraisal period is required.')
        return value

    def validate(self, attrs):
        instance = self.instance
        employee = attrs.get('employee', getattr(instance, 'employee', None))
        period = attrs.get('appraisal_period', getattr(instance, 'appraisal_period', ''))
        current = attrs.get('current_salary', getattr(instance, 'current_salary', None))
        percentage = attrs.get('hike_percentage', getattr(instance, 'hike_percentage', None))
        appraisal_date = attrs.get('appraisal_date', getattr(instance, 'appraisal_date', None))
        effective_date = attrs.get('effective_date', getattr(instance, 'effective_date', None))
        if effective_date and appraisal_date and effective_date < appraisal_date:
            raise serializers.ValidationError({'effective_date': 'Salary effective date cannot precede the appraisal date.'})
        if employee and period:
            duplicates = Appraisal.objects.filter(employee=employee, appraisal_period=period)
            if instance:
                duplicates = duplicates.exclude(pk=instance.pk)
            if duplicates.exists():
                raise serializers.ValidationError({'appraisal_period': 'An appraisal already exists for this employee and period.'})
        if current is not None and percentage is not None:
            try:
                amount, revised = calculate_hike(current, percentage)
            except ValueError as exc:
                raise serializers.ValidationError({'hike_percentage': str(exc)}) from exc
            attrs['hike_amount'] = amount
            attrs['revised_salary'] = revised
        return attrs

    def create(self, validated_data):
        actor = self.context['request'].user
        return create_appraisal(actor=actor, values=validated_data)

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        return instance


class AppraisalDecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=Appraisal.Decision.choices)
    approved_hike_percentage = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=Decimal('0.00'), max_value=Decimal('100.00'), required=False,
    )
    hold_reason_code = serializers.ChoiceField(choices=Appraisal.HoldReason.choices, required=False)
    hold_reason = serializers.CharField(required=False, allow_blank=True)
    decision_remarks = serializers.CharField(required=False, allow_blank=True)


class SalaryHistorySerializer(serializers.ModelSerializer):
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    employee_name = serializers.SerializerMethodField()
    department = serializers.CharField(source='employee.department.name', read_only=True, allow_null=True)
    entry_type = serializers.SerializerMethodField()
    previous_salary = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SalaryHistory
        fields = [
            'id', 'employee', 'employee_id', 'employee_name', 'department', 'base_salary',
            'previous_salary', 'entry_type', 'effective_from', 'source_appraisal',
            'remarks', 'created_by', 'created_by_name', 'created_at',
        ]
        read_only_fields = [
            'id', 'employee_id', 'employee_name', 'department', 'previous_salary',
            'entry_type', 'source_appraisal', 'created_by', 'created_by_name', 'created_at',
        ]
        validators = []
        extra_kwargs = {
            'base_salary': {'min_value': Decimal('0.01')},
            'effective_from': {'required': True},
            'remarks': {'required': False, 'allow_blank': True},
        }

    def validate(self, attrs):
        employee = attrs.get('employee')
        effective_from = attrs.get('effective_from')
        base_salary = attrs.get('base_salary')
        if employee and SalaryHistory.objects.filter(employee=employee, source_appraisal__isnull=True).exists():
            raise serializers.ValidationError({'employee': 'An initial salary has already been recorded for this employee.'})
        if employee and effective_from:
            earliest = SalaryHistory.objects.filter(employee=employee).order_by('effective_from', 'id').first()
            if earliest and effective_from >= earliest.effective_from:
                raise serializers.ValidationError({'effective_from': 'Initial salary must be effective before all existing salary history.'})
            first_appraisal = Appraisal.objects.filter(employee=employee).order_by('effective_date', 'id').first()
            if first_appraisal and effective_from >= first_appraisal.effective_date:
                raise serializers.ValidationError({'effective_from': 'Initial salary must be effective before all existing appraisal revisions.'})
            if earliest and earliest.source_appraisal_id and base_salary != earliest.source_appraisal.current_salary:
                raise serializers.ValidationError({'base_salary': 'Initial salary must match the current salary recorded by the first appraisal.'})
        return attrs

    def get_employee_name(self, obj):
        return f'{obj.employee.first_name} {obj.employee.last_name}'.strip()

    def get_entry_type(self, obj):
        return 'appraisal_revision' if obj.source_appraisal_id else 'initial'

    def get_previous_salary(self, obj):
        return str(obj.source_appraisal.current_salary) if obj.source_appraisal_id else None

    def get_created_by_name(self, obj):
        return obj.created_by.get_full_name().strip() or obj.created_by.get_username()

    def create(self, validated_data):
        return create_initial_salary(
            actor=self.context['request'].user,
            employee_id=validated_data['employee'].pk,
            base_salary=validated_data['base_salary'],
            effective_from=validated_data['effective_from'],
            remarks=validated_data.get('remarks', ''),
        )
