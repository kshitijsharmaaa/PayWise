from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from employees.models import Employee
from .models import LeaveRequest
from .permissions import LeaveRequestPermission, is_staff_user
from .serializers import LeaveRequestSerializer
from .services import LeaveReviewError, review_leave_request


class LeaveRequestViewSet(ModelViewSet):
    serializer_class = LeaveRequestSerializer
    permission_classes = [LeaveRequestPermission]

    def get_queryset(self):
        queryset = LeaveRequest.objects.select_related(
            'employee',
            'employee__user',
            'reviewer',
        )
        if is_staff_user(self.request.user):
            return queryset
        return queryset.filter(employee__user_id=self.request.user.pk)

    def perform_create(self, serializer):
        try:
            employee = self.request.user.employee_profile
        except Employee.DoesNotExist as exc:
            raise PermissionDenied('An employee profile is required to submit leave.') from exc
        serializer.save(employee=employee)

    def _review(self, request, decision):
        leave_request = self.get_object()
        try:
            leave_request = review_leave_request(
                leave_request.pk,
                request.user,
                decision,
            )
        except LeaveRequest.DoesNotExist as exc:
            raise NotFound() from exc
        except LeaveReviewError as exc:
            raise ValidationError(str(exc)) from exc
        return Response(self.get_serializer(leave_request).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def approve(self, request, *args, **kwargs):
        return self._review(request, LeaveRequest.Status.APPROVED)

    @action(detail=True, methods=['post'])
    def reject(self, request, *args, **kwargs):
        return self._review(request, LeaveRequest.Status.REJECTED)
