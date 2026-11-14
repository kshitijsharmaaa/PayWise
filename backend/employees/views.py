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
        return queryset.filter(user_id=self.request.user.pk)

    @action(detail=False, methods=['get'], url_path='me')
    def me(self, request):
        employee = self.get_queryset().filter(user_id=request.user.pk).first()
        return Response({
            'can_manage': is_hr_or_admin(request.user),
            'profile': EmployeeSerializer(employee).data if employee else None,
            'user': {
                'first_name': request.user.first_name,
                'last_name': request.user.last_name,
                'username': request.user.get_username(),
            },
        })
