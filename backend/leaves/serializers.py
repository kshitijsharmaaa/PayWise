from rest_framework import serializers
from decimal import Decimal
from datetime import date
from types import SimpleNamespace

from .models import CompanyHoliday, LeaveBalance, LeavePolicy, LeaveRequest
from .services import count_working_leave_days


class LeaveRequestSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    department = serializers.CharField(source='employee.department.name', read_only=True)
    designation = serializers.CharField(source='employee.designation.title', read_only=True)
    total_days = serializers.SerializerMethodField()
    working_days = serializers.SerializerMethodField()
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
            'day_part',
            'total_days',
            'working_days',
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
        return str(Decimal((obj.end_date - obj.start_date).days + 1) / (2 if obj.day_part != LeaveRequest.DayPart.FULL else 1))

    def get_working_days(self, obj):
        return count_working_leave_days(obj)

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
        day_part = attrs.get('day_part', getattr(self.instance, 'day_part', LeaveRequest.DayPart.FULL))
        if day_part != LeaveRequest.DayPart.FULL and start_date != end_date:
            raise serializers.ValidationError({'end_date': 'Half-day leave must apply to a single date.'})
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


class LeavePolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = LeavePolicy
        fields = ['id', 'effective_from', 'working_weekdays', 'unpaid_leave_divisor', 'deduct_attendance_absence', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_working_weekdays(self, value):
        if not isinstance(value, list) or not value or any(type(day) is not int or day not in range(7) for day in value):
            raise serializers.ValidationError('Enter one or more weekdays from 0 (Monday) to 6 (Sunday).')
        if len(set(value)) != len(value):
            raise serializers.ValidationError('Weekdays cannot be duplicated.')
        return value


class CompanyHolidaySerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyHoliday
        fields = ['id', 'date', 'name', 'is_optional', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError('Holiday name is required.')
        return value.strip()


class LeaveBalanceSerializer(serializers.ModelSerializer):
    used_days = serializers.SerializerMethodField()
    remaining_days = serializers.SerializerMethodField()

    class Meta:
        model = LeaveBalance
        fields = ['id', 'employee', 'year', 'leave_type', 'allocated_days', 'used_days', 'remaining_days']
        read_only_fields = ['id', 'used_days', 'remaining_days']

    def _used(self, obj):
        requests = LeaveRequest.objects.filter(
            employee=obj.employee, leave_type=obj.leave_type, status=LeaveRequest.Status.APPROVED,
            start_date__lte=date(obj.year, 12, 31), end_date__gte=date(obj.year, 1, 1),
        )
        used = 0.0
        for row in requests:
            used += count_working_leave_days(SimpleNamespace(
                start_date=max(row.start_date, date(obj.year, 1, 1)),
                end_date=min(row.end_date, date(obj.year, 12, 31)),
                day_part=row.day_part,
            ))
        return round(used, 2)

    def get_used_days(self, obj):
        return self._used(obj)

    def get_remaining_days(self, obj):
        return max(0, float(obj.allocated_days) - self._used(obj))

    def validate(self, attrs):
        employee = attrs.get('employee', getattr(self.instance, 'employee', None))
        year = attrs.get('year', getattr(self.instance, 'year', None))
        leave_type = attrs.get('leave_type', getattr(self.instance, 'leave_type', None))
        if employee and year and leave_type:
            duplicates = LeaveBalance.objects.filter(employee=employee, year=year, leave_type=leave_type)
            if self.instance:
                duplicates = duplicates.exclude(pk=self.instance.pk)
            if duplicates.exists():
                raise serializers.ValidationError({'leave_type': 'A balance for this employee, year, and leave type already exists.'})
        return attrs
