from django.db.models import Q
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError
from rest_framework.viewsets import ModelViewSet

from .models import Attendance
from .permissions import AttendancePermission, is_staff_user
from .serializers import AttendanceSerializer


class AttendanceViewSet(ModelViewSet):
    serializer_class = AttendanceSerializer
    permission_classes = [AttendancePermission]

    def get_queryset(self):
        queryset = Attendance.objects.select_related('employee', 'employee__user')
        if not is_staff_user(self.request.user):
            queryset = queryset.filter(employee__user_id=self.request.user.pk)

        params = self.request.query_params
        for parameter, field in (('start_date', 'attendance_date__gte'), ('end_date', 'attendance_date__lte')):
            value = params.get(parameter)
            if value:
                parsed = parse_date(value)
                if parsed is None:
                    raise ValidationError({parameter: 'Enter a valid date in YYYY-MM-DD format.'})
                queryset = queryset.filter(**{field: parsed})
        if params.get('start_date') and params.get('end_date'):
            if parse_date(params['end_date']) < parse_date(params['start_date']):
                raise ValidationError({'end_date': 'End date cannot precede start date.'})

        status_value = params.get('status')
        if status_value:
            if status_value not in Attendance.Status.values:
                raise ValidationError({'status': 'Select a valid attendance status.'})
            queryset = queryset.filter(status=status_value)

        department = params.get('department')
        if department:
            if not department.isdigit():
                raise ValidationError({'department': 'Select a valid department.'})
            queryset = queryset.filter(employee__department_id=department)

        search = params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(employee__employee_id__icontains=search)
                | Q(employee__first_name__icontains=search)
                | Q(employee__last_name__icontains=search)
                | Q(employee__user__first_name__icontains=search)
                | Q(employee__user__last_name__icontains=search)
            )
        return queryset
