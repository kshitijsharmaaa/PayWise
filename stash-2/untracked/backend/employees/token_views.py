from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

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
