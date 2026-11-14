from rest_framework import serializers

from .models import Attendance


class AttendanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    department = serializers.CharField(source='employee.department.name', read_only=True)

    class Meta:
        model = Attendance
        fields = [
            'id',
            'employee',
            'employee_name',
            'employee_id',
            'department',
            'attendance_date',
            'check_in',
            'check_out',
            'status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_employee_name(self, obj):
        name = f'{obj.employee.first_name} {obj.employee.last_name}'.strip()
        return name or obj.employee.user.get_full_name() or obj.employee.user.get_username()

    def validate(self, attrs):
        check_in = attrs.get('check_in', getattr(self.instance, 'check_in', None))
        check_out = attrs.get('check_out', getattr(self.instance, 'check_out', None))
        if check_in is not None and check_out is not None and check_out <= check_in:
            raise serializers.ValidationError({
                'check_out': 'Check-out must be later than check-in.',
            })
        return attrs
