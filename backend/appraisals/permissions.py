from rest_framework.permissions import BasePermission

from employees.permissions import is_hr_or_admin


class AppraisalPermission(BasePermission):
    message = 'Only HR staff or administrators may access appraisal and salary history data.'

    def has_permission(self, request, view):
        return is_hr_or_admin(request.user)
