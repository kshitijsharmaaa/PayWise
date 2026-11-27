from .models import Employee


def dashboard_role(user):
    """Return a server-derived UI role; API permissions remain authoritative."""
    if user.is_staff or user.is_superuser:
        return 'hr'
    if Employee.objects.filter(user_id=user.pk).exists():
        return 'employee'
    return 'unassigned'


def set_authentication_claims(token, user):
    token['role'] = dashboard_role(user)
    token['must_change_password'] = Employee.objects.filter(
        user_id=user.pk,
        must_change_password=True,
    ).exists()
    return token
