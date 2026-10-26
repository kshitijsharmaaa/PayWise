from rest_framework.permissions import BasePermission

from .models import LeaveRequest


def is_staff_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


class LeaveRequestPermission(BasePermission):
    message = 'You do not have permission to access this leave request.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_staff_user(request.user):
            return True
        return request.method in {'GET', 'HEAD', 'OPTIONS'} or view.action in {
            'list',
            'retrieve',
            'create',
            'update',
            'partial_update',
            'destroy',
        }

    def has_object_permission(self, request, view, obj: LeaveRequest):
        staff = is_staff_user(request.user)
        if view.action in {'approve', 'reject'}:
            return staff and obj.employee.user_id != request.user.pk
        if staff:
            if view.action in {'update', 'partial_update', 'destroy'}:
                return obj.status == LeaveRequest.Status.PENDING
            return True
        if obj.employee.user_id != request.user.pk:
            return False
        if view.action in {'update', 'partial_update', 'destroy'}:
            return obj.status == LeaveRequest.Status.PENDING
        return view.action in {'retrieve'} or request.method in {'GET', 'HEAD', 'OPTIONS'}
