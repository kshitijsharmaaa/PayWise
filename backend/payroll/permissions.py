from rest_framework.permissions import SAFE_METHODS, BasePermission

from employees.permissions import is_hr_or_admin
from .models import PayrollRecord


class PayrollRecordPermission(BasePermission):
    message = 'Employees may view only their own finalized payroll records.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return is_hr_or_admin(request.user) or request.method in SAFE_METHODS

    def has_object_permission(self, request, view, obj):
        if is_hr_or_admin(request.user):
            return True
        return (
            request.method in SAFE_METHODS
            and obj.employee.user_id == request.user.pk
            and obj.status in {PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID}
        )


class PayrollPeriodPermission(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (is_hr_or_admin(request.user) or request.method in SAFE_METHODS)
        )

    def has_object_permission(self, request, view, obj):
        return is_hr_or_admin(request.user) or request.method in SAFE_METHODS


class PayrollAdjustmentPermission(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and is_hr_or_admin(request.user))

