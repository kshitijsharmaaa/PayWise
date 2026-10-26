from rest_framework.viewsets import ModelViewSet

from .models import Attendance
from .permissions import AttendancePermission, is_staff_user
from .serializers import AttendanceSerializer


class AttendanceViewSet(ModelViewSet):
    serializer_class = AttendanceSerializer
    permission_classes = [AttendancePermission]

    def get_queryset(self):
        queryset = Attendance.objects.select_related('employee', 'employee__user')
        if is_staff_user(self.request.user):
            return queryset
        return queryset.filter(employee__user_id=self.request.user.pk)
