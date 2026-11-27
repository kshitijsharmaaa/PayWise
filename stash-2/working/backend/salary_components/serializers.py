from django.core.exceptions import ValidationError as DjangoValidationError
from decimal import Decimal

from rest_framework import serializers

from .models import SalaryAssignment, SalaryComponent


class SalaryAssignmentComponentInputSerializer(serializers.Serializer):
    component_type = serializers.ChoiceField(choices=SalaryComponent.ComponentType.choices)
    name = serializers.CharField(max_length=100)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'))
    description = serializers.CharField(required=False, allow_blank=True, default='')


class SalaryAssignmentSerializer(serializers.ModelSerializer):
    employee_identifier = serializers.CharField(source='employee.employee_id', read_only=True)
    employee_name = serializers.SerializerMethodField()
    components = SalaryAssignmentComponentInputSerializer(many=True, required=False, write_only=True)

    class Meta:
        model = SalaryAssignment
        fields = [
            'id', 'employee', 'employee_identifier', 'employee_name', 'basic_salary',
            'effective_start_date', 'effective_end_date', 'components', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'effective_end_date', 'created_at', 'updated_at']

    def get_employee_name(self, obj):
        return obj.employee.user.get_full_name().strip() or obj.employee.user.username


class SalaryComponentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalaryComponent
        fields = [
            'id',
            'employee',
            'component_type',
            'name',
            'amount',
            'is_active',
            'effective_start_date',
            'effective_end_date',
            'description',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        instance = self.instance or SalaryComponent()
        for field, value in attrs.items():
            setattr(instance, field, value)
        try:
            instance.full_clean(validate_unique=False, validate_constraints=False)
        except DjangoValidationError as exc:
            if hasattr(exc, 'message_dict'):
                raise serializers.ValidationError(exc.message_dict) from exc
            raise serializers.ValidationError(exc.messages) from exc
        return attrs
