from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet

from .models import Department, Designation, Employee
from .permissions import (
    EmployeeRecordPermission,
    StaffWritePermission,
    is_hr_or_admin,
)
from .serializers import DepartmentSerializer, DesignationSerializer, EmployeeSerializer
from .roles import dashboard_role


class CurrentAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        employee = Employee.objects.select_related('department', 'designation').filter(
            user_id=user.pk,
        ).first()
        employee_data = None
        if employee:
            employee_data = {
                'employee_id': employee.employee_id,
                'full_name': user.get_full_name().strip() or user.get_username(),
                'email': user.email,
                'phone': employee.phone,
                'department': employee.department.name,
                'designation': employee.designation.title,
                'hire_date': employee.hire_date,
                'employment_status': employee.employment_status,
            }
        return Response({
            'role': dashboard_role(user),
            'first_name': user.first_name,
            'last_name': user.last_name,
            'employee': employee_data,
        })


class DepartmentViewSet(ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [StaffWritePermission]


class DesignationViewSet(ModelViewSet):
    queryset = Designation.objects.all()
    serializer_class = DesignationSerializer
    permission_classes = [StaffWritePermission]


class EmployeeViewSet(ModelViewSet):
    queryset = Employee.objects.select_related('user', 'department', 'designation')
    serializer_class = EmployeeSerializer
    permission_classes = [EmployeeRecordPermission]

    def get_queryset(self):
        queryset = super().get_queryset()
        if is_hr_or_admin(self.request.user):
            return queryset
        return queryset.filter(user_id=self.request.user.pk)
