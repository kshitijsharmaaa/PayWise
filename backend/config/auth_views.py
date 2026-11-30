import logging
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import serializers, status
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.permissions import AllowAny
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError


logger = logging.getLogger(__name__)


class PayWiseTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Accept username or email while keeping authentication failures generic."""

    username_or_email = serializers.CharField(required=False, write_only=True)
    username = serializers.CharField(required=False, write_only=True)
    default_error_messages = {
        **TokenObtainPairSerializer.default_error_messages,
        'no_active_account': 'Invalid username/email or password.',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields[self.username_field].required = False
        self.fields['password'].required = False

    def validate(self, attrs):
        identity = (attrs.pop('username_or_email', None) or attrs.pop('username', '')).strip()
        if not identity or not attrs.get('password'):
            raise AuthenticationFailed('Invalid username/email or password.')

        if '@' in identity:
            user = get_user_model()._default_manager.filter(email__iexact=identity).first()
            identity = user.get_username() if user else identity

        attrs[self.username_field] = identity
        return super().validate(attrs)


class PayWiseTokenObtainPairView(TokenObtainPairView):
    serializer_class = PayWiseTokenObtainPairSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh = request.data.get('refresh')
        if not refresh:
            raise serializers.ValidationError({'refresh': 'Refresh token is required.'})
        try:
            RefreshToken(refresh).blacklist()
        except TokenError as exc:
            raise serializers.ValidationError({'refresh': 'Refresh token is invalid or expired.'}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(trim_whitespace=False, write_only=True)
    confirm_password = serializers.CharField(trim_whitespace=False, write_only=True)


class PasswordResetRequestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']

        if settings.PASSWORD_RESET_EMAIL_CONFIGURED:
            users = get_user_model()._default_manager.filter(
                email__iexact=email,
                is_active=True,
            )
            for user in users:
                if not user.has_usable_password():
                    continue

                uid = urlsafe_base64_encode(force_bytes(user.pk))
                token = default_token_generator.make_token(user)
                reset_url = f"{settings.FRONTEND_URL}/reset-password?{urlencode({'uid': uid, 'token': token})}"
                message = (
                    'We received a request to reset the password for your PayWise account. '
                    'Use the link below within the next few days to choose a new password. '
                    'If you did not request this, you can ignore this email.\n\n'
                    f'{reset_url}'
                )
                try:
                    send_mail(
                        'Reset your PayWise password',
                        message,
                        settings.DEFAULT_FROM_EMAIL,
                        [user.email],
                        fail_silently=False,
                    )
                except Exception:
                    # Keep the response identical for known and unknown addresses, and
                    # never log message contents because they contain the reset token.
                    logger.warning('Password reset email delivery failed.')

        return Response(
            {
                'detail': (
                    'If an account uses that email address, reset instructions may be sent. '
                    'If you do not receive an email, contact your administrator.'
                ),
                'email_delivery_configured': settings.PASSWORD_RESET_EMAIL_CONFIGURED,
            },
            status=status.HTTP_202_ACCEPTED,
        )


class PasswordResetConfirmView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    invalid_token_message = 'This password reset link is invalid or has expired. Request a new link.'

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if data['new_password'] != data['confirm_password']:
            return Response(
                {'confirm_password': ['The passwords do not match.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_model = get_user_model()
        try:
            uid = force_str(urlsafe_base64_decode(data['uid']))
            user = user_model._default_manager.get(pk=uid, is_active=True)
        except (TypeError, ValueError, OverflowError, user_model.DoesNotExist):
            user = None

        if user is None or not default_token_generator.check_token(user, data['token']):
            return Response(
                {'detail': self.invalid_token_message},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(data['new_password'], user=user)
        except ValidationError as error:
            return Response(
                {'new_password': list(error.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(data['new_password'])
        user.save(update_fields=['password'])
        return Response({'detail': 'Your password has been reset.'}, status=status.HTTP_200_OK)
