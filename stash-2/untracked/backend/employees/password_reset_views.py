from urllib.parse import urlencode, urlsplit, urlunsplit

from django.conf import settings
from django.contrib.auth import get_user_model, password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Employee
from .password_policy import permit_employee_password_change
from .passwords import PASSWORD_CHANGE_INTERVAL


RESET_REQUEST_MESSAGE = (
    'If an active account uses that email address, password reset instructions '
    'will be sent shortly.'
)


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(trim_whitespace=True)


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=256)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'The password and confirmation do not match.',
            })
        return attrs


def _reset_link(user, token):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    base_url = settings.PASSWORD_RESET_FRONTEND_URL
    parts = urlsplit(base_url)
    query = dict(part.split('=', 1) for part in parts.query.split('&') if '=' in part)
    query.update({'uid': uid, 'token': token})
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def _send_reset_email(user):
    token = default_token_generator.make_token(user)
    context = {
        'user': user,
        'email': user.email,
        'site_name': 'PayWise',
        'reset_url': _reset_link(user, token),
        'timeout_minutes': max(1, settings.PASSWORD_RESET_TIMEOUT // 60),
    }
    subject = render_to_string('employees/password_reset_subject.txt', context).strip()
    body = render_to_string('employees/password_reset_email.txt', context)
    send_mail(
        subject,
        body,
        settings.DEFAULT_FROM_EMAIL,
        [user.email],
        fail_silently=False,
    )


class PasswordResetRequestAPIView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        user_model = get_user_model()
        users = user_model._default_manager.filter(
            email__iexact=email,
            is_active=True,
        ).order_by('pk')
        # Match Django's reset-form behavior: do not issue recovery links for
        # unusable passwords. Duplicate email accounts receive separate links.
        for user in users:
            if not user.has_usable_password():
                continue
            try:
                _send_reset_email(user)
            except Exception:
                # Keep the public response indistinguishable and avoid logging
                # reset tokens, email bodies, or account identifiers.
                pass
        return Response({'detail': RESET_REQUEST_MESSAGE}, status=status.HTTP_200_OK)


class PasswordResetConfirmAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user_model = get_user_model()
        try:
            uid = force_str(urlsafe_base64_decode(data['uid']))
            user_id = user_model._meta.pk.to_python(uid)
        except (TypeError, ValueError, OverflowError, DjangoValidationError):
            raise serializers.ValidationError({'token': 'This password reset link is invalid or expired.'})
        try:
            with transaction.atomic():
                user = user_model._default_manager.select_for_update().get(
                    pk=user_id,
                    is_active=True,
                )
                if not default_token_generator.check_token(user, data['token']):
                    raise serializers.ValidationError({'token': 'This password reset link is invalid or expired.'})

                employee = Employee.objects.select_for_update().filter(user_id=user.pk).first()
                now = timezone.now()
                if employee and not employee.must_change_password and employee.password_changed_at:
                    available_at = employee.password_changed_at + PASSWORD_CHANGE_INTERVAL
                    if now < available_at:
                        raise serializers.ValidationError({
                            'detail': 'The 50-day password change interval has not elapsed.',
                            'available_at': available_at.isoformat(),
                        })

                try:
                    password_validation.validate_password(data['new_password'], user=user)
                except DjangoValidationError as exc:
                    raise serializers.ValidationError({'new_password': exc.messages}) from exc

                with permit_employee_password_change(user.pk):
                    user.set_password(data['new_password'])
                    user.save(update_fields=['password'])
        except user_model.DoesNotExist as exc:
            raise serializers.ValidationError({'token': 'This password reset link is invalid or expired.'}) from exc
        return Response(
            {'detail': 'Password reset complete. You can now sign in with your new password.'},
            status=status.HTTP_200_OK,
        )
