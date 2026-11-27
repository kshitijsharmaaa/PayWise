from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.authentication import SessionAuthentication

from .models import Employee


PASSWORD_CHANGE_PATH = '/api/auth/change-password/'


def enforce_initial_password_change(request, user):
    if request.path_info == PASSWORD_CHANGE_PATH:
        return
    needs_change = Employee.objects.filter(
        user_id=user.pk,
        must_change_password=True,
    ).exists()
    if needs_change:
        raise PermissionDenied({
            'code': 'password_change_required',
            'message': 'Change your initial password before using PayWise.',
        })


class PasswordPolicyJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, validated_token = result
        enforce_initial_password_change(request, user)
        return user, validated_token


class PasswordPolicySessionAuthentication(SessionAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, auth = result
        enforce_initial_password_change(request, user)
        return user, auth


