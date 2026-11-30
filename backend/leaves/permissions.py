from rest_framework.permissions import BasePermission

from .models import LeaveRequest
from employees.models import Employee
from employees.permissions import is_hr_or_admin


def is_staff_user(user):
    return is_hr_or_admin(user)


def is_leave_manager(user):
    return bool(user and user.is_authenticated and Employee.objects.filter(reporting_manager__user=user).exists())


class LeaveRequestPermission(BasePermission):
    message = 'You do not have permission to access this leave request.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_staff_user(request.user) or is_leave_manager(request.user):
            return True
        return request.method in {'GET', 'HEAD', 'OPTIONS'} or view.action in {
            'list',
            'retrieve',
            'create',
            'update',
            'partial_update',
            'destroy',
            'approve',
            'reject',
        }

    def has_object_permission(self, request, view, obj: LeaveRequest):
        staff = is_staff_user(request.user)
        manager = is_leave_manager(request.user) and obj.employee.reporting_manager_id and obj.employee.reporting_manager.user_id == request.user.pk
        if view.action in {'approve', 'reject'}:
            return (staff or manager) and obj.employee.user_id != request.user.pk
        if staff:
            if view.action in {'update', 'partial_update', 'destroy'}:
                return obj.status == LeaveRequest.Status.PENDING
            return True
        if manager:
            return view.action in {'list', 'retrieve', 'approve', 'reject'}
        if obj.employee.user_id != request.user.pk:
            return False
        if view.action in {'update', 'partial_update', 'destroy'}:
            return obj.status == LeaveRequest.Status.PENDING
        return view.action in {'retrieve'} or request.method in {'GET', 'HEAD', 'OPTIONS'}
