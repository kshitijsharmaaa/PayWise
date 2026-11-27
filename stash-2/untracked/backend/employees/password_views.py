from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .passwords import (
    CurrentPasswordError,
    PasswordChangeCooldownError,
    change_password,
)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'The new password and confirmation do not match.',
            })
        return attrs


class PasswordChangeAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            tokens = change_password(
                user_id=request.user.pk,
                current_password=serializer.validated_data['current_password'],
                new_password=serializer.validated_data['new_password'],
            )
        except CurrentPasswordError as exc:
            raise serializers.ValidationError({'current_password': str(exc)}) from exc
        except PasswordChangeCooldownError as exc:
            available_at = timezone.localtime(exc.available_at)
            raise serializers.ValidationError({
                'detail': (
                    'You can change your password again on '
                    f'{available_at.strftime("%d %b %Y at %H:%M %Z")}.'
                ),
                'available_at': exc.available_at.isoformat(),
            }) from exc
        return Response(tokens, status=status.HTTP_200_OK)
