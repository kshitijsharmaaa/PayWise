from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.utils import get_md5_hash_password

from .roles import set_authentication_claims


class EmployeeTokenObtainPairSerializer(TokenObtainPairSerializer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Initial passwords are accepted verbatim by employee creation, so the
        # JWT serializer must not trim their leading or trailing whitespace.
        self.fields['password'].trim_whitespace = False

    def validate(self, attrs):
        identifier = attrs.get(self.username_field)
        if isinstance(identifier, str) and '@' in identifier:
            user_model = get_user_model()
            matches = list(
                user_model._default_manager.filter(email__iexact=identifier.strip())[:2]
            )
            # Email login is safe only when the address identifies one account.
            # Duplicate/unknown addresses return the same generic auth error.
            if len(matches) != 1:
                raise AuthenticationFailed(
                    self.error_messages['no_active_account'],
                    code='no_active_account',
                )
            attrs[self.username_field] = matches[0].get_username()
        return super().validate(attrs)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        return set_authentication_claims(token, user)


class EmployeeTokenObtainPairView(TokenObtainPairView):
    serializer_class = EmployeeTokenObtainPairSerializer

class EmployeeTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        refresh = self.token_class(attrs['refresh'])
        user = get_user_model()._default_manager.filter(
            **{api_settings.USER_ID_FIELD: refresh.get(api_settings.USER_ID_CLAIM)}
        ).first()
        if (
            user is None
            or not api_settings.USER_AUTHENTICATION_RULE(user)
            or refresh.get(api_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password)
        ):
            raise AuthenticationFailed('The session has expired.')
        set_authentication_claims(refresh, user)
        return {'access': str(refresh.access_token)}


class EmployeeTokenRefreshView(TokenRefreshView):
    serializer_class = EmployeeTokenRefreshSerializer
