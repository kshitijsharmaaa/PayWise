from datetime import timedelta

from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Employee
from .password_policy import permit_employee_password_change
from .roles import set_authentication_claims


PASSWORD_CHANGE_INTERVAL = timedelta(days=50)


class CurrentPasswordError(Exception):
    pass


class PasswordChangeCooldownError(Exception):
    def __init__(self, available_at):
        self.available_at = available_at
        super().__init__('Password change is not available yet.')


def _issue_tokens(user):
    refresh = RefreshToken.for_user(user)
    set_authentication_claims(refresh, user)
    return {'refresh': str(refresh), 'access': str(refresh.access_token)}


@transaction.atomic
def change_password(*, user_id, current_password, new_password):
    user_model = get_user_model()
    user = user_model._default_manager.select_for_update().get(pk=user_id)
    if not user.check_password(current_password):
        raise CurrentPasswordError('Current password is incorrect.')
    if current_password == new_password:
        raise ValidationError({'new_password': 'Choose a password different from your current password.'})

    employee = Employee.objects.select_for_update().filter(user_id=user.pk).first()
    now = timezone.now()
    if employee and not employee.must_change_password and employee.password_changed_at:
        available_at = employee.password_changed_at + PASSWORD_CHANGE_INTERVAL
        if now < available_at:
            raise PasswordChangeCooldownError(available_at)

    try:
        password_validation.validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        raise ValidationError({'new_password': exc.messages}) from exc

    # The signal receiver records the timestamp and clears the initial-change
    # flag only for this authenticated password-change operation.
    with permit_employee_password_change(user.pk):
        user.set_password(new_password)
        user.save(update_fields=['password'])

    return _issue_tokens(user)
