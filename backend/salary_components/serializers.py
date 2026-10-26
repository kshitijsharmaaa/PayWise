from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import SalaryComponent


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
