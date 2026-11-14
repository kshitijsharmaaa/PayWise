from rest_framework import serializers

from .models import LeaveRequest


class LeaveRequestSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    department = serializers.CharField(source='employee.department.name', read_only=True)
    designation = serializers.CharField(source='employee.designation.title', read_only=True)
    total_days = serializers.SerializerMethodField()
    reviewer_name = serializers.SerializerMethodField()
    class Meta:
        model = LeaveRequest
        fields = [
            'id',
            'employee',
            'employee_name',
            'employee_id',
            'department',
            'designation',
            'leave_type',
            'start_date',
            'end_date',
            'total_days',
            'reason',
            'status',
            'submitted_at',
            'reviewer',
            'reviewed_at',
            'review_remarks',
            'reviewer_name',
        ]
        read_only_fields = [
            'id',
            'employee',
            'status',
            'submitted_at',
            'reviewer',
            'reviewed_at',
            'review_remarks',
        ]

    def get_employee_name(self, obj):
        return f'{obj.employee.user.first_name} {obj.employee.user.last_name}'.strip() or obj.employee.user.username

    def get_total_days(self, obj):
        return (obj.end_date - obj.start_date).days + 1

    def get_reviewer_name(self, obj):
        if not obj.reviewer:
            return None
        return f'{obj.reviewer.first_name} {obj.reviewer.last_name}'.strip() or obj.reviewer.username

    def validate(self, attrs):
        start_date = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        end_date = attrs.get('end_date', getattr(self.instance, 'end_date', None))
        if start_date is not None and end_date is not None and end_date < start_date:
            raise serializers.ValidationError({
                'end_date': 'End date cannot precede start date.',
            })
        if start_date is not None and end_date is not None:
            employee = self.instance.employee if self.instance else getattr(self.context['request'].user, 'employee_profile', None)
            if employee is None:
                return attrs
            overlaps = LeaveRequest.objects.filter(
                employee=employee,
                status__in=[LeaveRequest.Status.PENDING, LeaveRequest.Status.APPROVED],
                start_date__lte=end_date,
                end_date__gte=start_date,
            )
            if self.instance:
                overlaps = overlaps.exclude(pk=self.instance.pk)
            if overlaps.exists():
                raise serializers.ValidationError({'end_date': 'These dates overlap another pending or approved leave request.'})
        return attrs
