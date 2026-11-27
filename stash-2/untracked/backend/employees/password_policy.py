from contextlib import contextmanager
from contextvars import ContextVar


_permitted_password_change_user = ContextVar(
    'paywise_permitted_password_change_user',
    default=None,
)


@contextmanager
def permit_employee_password_change(user_id):
    token = _permitted_password_change_user.set(user_id)
    try:
        yield
    finally:
        _permitted_password_change_user.reset(token)


def is_permitted_employee_password_change(user_id):
    return _permitted_password_change_user.get() == user_id
