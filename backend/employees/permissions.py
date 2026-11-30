from rest_framework.permissions import SAFE_METHODS, BasePermission
from .models import Employee


def is_hr_or_admin(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


class StaffWritePermission(BasePermission):
    """Allow authenticated users to read; reserve writes for HR/admin users."""

    message = 'Only staff users may modify this resource.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.method in SAFE_METHODS or is_hr_or_admin(request.user)


class EmployeeRecordPermission(BasePermission):
    message = 'Employees may only view their own profile.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_hr_or_admin(request.user):
            return True
        is_manager = Employee.objects.filter(reporting_manager__user=request.user).exists()
        return view.action == 'me' or view.action == 'retrieve' or (view.action == 'list' and is_manager)

    def has_object_permission(self, request, view, obj):
        if is_hr_or_admin(request.user):
            return True
        if view.action == 'retrieve' and obj.user_id == request.user.pk:
            return True
        return bool(view.action in {'list', 'retrieve'} and obj.reporting_manager_id and obj.reporting_manager.user_id == request.user.pk and request.method in SAFE_METHODS)
