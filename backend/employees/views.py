from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from .models import Department, Designation, Employee
from .permissions import (
    EmployeeRecordPermission,
    StaffWritePermission,
    is_hr_or_admin,
)
from .serializers import DepartmentSerializer, DesignationSerializer, EmployeeSerializer


class DepartmentViewSet(ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [StaffWritePermission]


class DesignationViewSet(ModelViewSet):
    queryset = Designation.objects.all()
    serializer_class = DesignationSerializer
    permission_classes = [StaffWritePermission]


class EmployeeViewSet(ModelViewSet):
    queryset = Employee.objects.select_related(
        'user', 'department', 'designation', 'designation__department'
    )
    serializer_class = EmployeeSerializer
    permission_classes = [EmployeeRecordPermission]

    def get_queryset(self):
        queryset = super().get_queryset()
        if is_hr_or_admin(self.request.user):
            return queryset
        if Employee.objects.filter(reporting_manager__user=self.request.user).exists():
            return queryset.filter(reporting_manager__user=self.request.user)
        return queryset.filter(user_id=self.request.user.pk)

    @action(detail=False, methods=['get'], url_path='me')
    def me(self, request):
        employee = Employee.objects.select_related('department', 'designation').filter(user_id=request.user.pk).first()
        return Response({
            'can_manage': is_hr_or_admin(request.user),
            'can_review_leave': is_hr_or_admin(request.user) or Employee.objects.filter(reporting_manager__user=request.user).exists(),
            'can_review_appraisals': is_hr_or_admin(request.user) or Employee.objects.filter(reporting_manager__user=request.user).exists(),
            'profile': EmployeeSerializer(employee).data if employee else None,
            'user': {
                'first_name': request.user.first_name,
                'last_name': request.user.last_name,
                'username': request.user.get_username(),
            },
        })
