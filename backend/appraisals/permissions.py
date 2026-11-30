from rest_framework.permissions import BasePermission

from employees.permissions import is_hr_or_admin
from employees.models import Employee


class AppraisalPermission(BasePermission):
    message = 'Only HR staff or administrators may access appraisal and salary history data.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return is_hr_or_admin(request.user) or Employee.objects.filter(reporting_manager__user=request.user).exists()

    def has_object_permission(self, request, view, obj):
        if is_hr_or_admin(request.user):
            return True
        employee = getattr(obj, 'employee', None)
        return bool(employee and employee.reporting_manager_id and employee.reporting_manager.user_id == request.user.pk)
