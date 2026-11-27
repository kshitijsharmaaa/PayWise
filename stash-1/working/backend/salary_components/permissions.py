from rest_framework.permissions import SAFE_METHODS, BasePermission

from employees.permissions import is_hr_or_admin


class SalaryComponentPermission(BasePermission):
    message = 'Employees may view their own salary components but cannot manage them.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return is_hr_or_admin(request.user) or request.method in SAFE_METHODS

    def has_object_permission(self, request, view, obj):
        if is_hr_or_admin(request.user):
            return True
        return request.method in SAFE_METHODS and obj.employee.user_id == request.user.pk


class SalaryAssignmentPermission(BasePermission):
    message = 'Employees may view their own salary assignments but cannot manage them.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return is_hr_or_admin(request.user) or request.method in SAFE_METHODS

    def has_object_permission(self, request, view, obj):
        if is_hr_or_admin(request.user):
            return True
        return request.method in SAFE_METHODS and obj.employee.user_id == request.user.pk
