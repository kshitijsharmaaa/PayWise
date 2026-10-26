from rest_framework.permissions import BasePermission, SAFE_METHODS


def is_staff_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


class AttendancePermission(BasePermission):
    message = 'Employees may view their own attendance but cannot manage records.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return is_staff_user(request.user) or request.method in SAFE_METHODS

    def has_object_permission(self, request, view, obj):
        if is_staff_user(request.user):
            return True
        return request.method in SAFE_METHODS and obj.employee.user_id == request.user.pk
