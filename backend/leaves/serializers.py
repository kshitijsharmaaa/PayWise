from rest_framework import serializers

from .models import LeaveRequest


class LeaveRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveRequest
        fields = [
            'id',
            'employee',
            'leave_type',
            'start_date',
            'end_date',
            'reason',
            'status',
            'submitted_at',
            'reviewer',
            'reviewed_at',
        ]
        read_only_fields = [
            'id',
            'employee',
            'status',
            'submitted_at',
            'reviewer',
            'reviewed_at',
        ]

    def validate(self, attrs):
        start_date = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        end_date = attrs.get('end_date', getattr(self.instance, 'end_date', None))
        if start_date is not None and end_date is not None and end_date < start_date:
            raise serializers.ValidationError({
                'end_date': 'End date cannot precede start date.',
            })
        return attrs
