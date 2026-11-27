from django.conf import settings
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import Employee
from .password_policy import is_permitted_employee_password_change


@receiver(pre_save, sender=settings.AUTH_USER_MODEL)
def remember_previous_password_hash(sender, instance, **_kwargs):
    if not instance.pk:
        instance._paywise_previous_password_hash = None
        return
    instance._paywise_previous_password_hash = sender._default_manager.filter(
        pk=instance.pk,
    ).values_list('password', flat=True).first()


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def apply_password_change_policy(sender, instance, **_kwargs):
    previous_hash = getattr(instance, '_paywise_previous_password_hash', None)
    if previous_hash is None or previous_hash == instance.password:
        return

    employee_query = Employee.objects.filter(user_id=instance.pk)
    if not employee_query.exists():
        return

    if is_permitted_employee_password_change(instance.pk):
        employee_query.update(
            must_change_password=False,
            password_changed_at=timezone.now(),
        )
    else:
        # Password updates outside the policy endpoint, including Django admin
        # emergency resets, require the employee to set a new password at login.
        employee_query.update(
            must_change_password=True,
            password_changed_at=None,
        )
