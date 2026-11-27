# PayWise Backend (Django REST Framework)

Responsible Developer: **Kshitij**

## Tech Stack
- Python 3.14+ (or Python 3.11/3.12 recommended for production psycopg2 stability)
- Django & Django REST Framework
- PostgreSQL (Django ORM)
- SimpleJWT for token authentication
- django-cors-headers for CORS handling with the React frontend

## Project Structure (Planned)
- `manage.py`
- `paywise_backend/` (Settings, URLs, WSGI/ASGI)
- `apps/`
  - `authentication/` (User, Roles, JWT)
  - `employees/` (Employee profiles, departments, designations)
  - `attendance/` (Attendance tracking, leaves)
  - `salaries/` (Salary structures, deductions, allowances)
  - `payroll/` (Payroll runs, payslips generation)

## Setup Instructions
When package download network access is confirmed:
```powershell
# In project root with active .venv:
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

## Local security settings

The Django settings read `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, and the existing
`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` values from the
process environment. No real `.env` file is included or required by the settings.

For local PowerShell development, set debug mode and generate a temporary key in
the current shell without writing it to the repository:

```powershell
$env:DEBUG = 'true'
$env:SECRET_KEY = (& "$env:LOCALAPPDATA\PayWise\venv\Scripts\python.exe" -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())")
$env:ALLOWED_HOSTS = 'localhost,127.0.0.1,[::1]'
```

That generated key lasts only for the current shell. Generate and store a stable
secret in a protected environment or secret manager if sessions must persist.
When `DEBUG` is false, settings require both `SECRET_KEY` and `ALLOWED_HOSTS`.
Never commit either value.

If the former development key was committed or shared, replace it with a new
secret before deployment and invalidate sessions or signed data that relied on
the old key. This change does not rotate any key automatically.

## Employee account and password policy

Staff accounts create employee profiles through the authenticated employee API.
Each new account receives a backend-generated username and employee ID, and the
initial password is stored only through Django's password hasher. The employee
must change that password at first sign-in. Password changes use
`POST /api/auth/change-password/`, validate against `AUTH_PASSWORD_VALIDATORS`,
and are limited to once every 50 days after the initial change.

An authorized Django administrator may perform an emergency password reset
through Django admin's user management. When an employee account's password is
changed outside the PayWise password-change endpoint, the account is flagged to
require a password change at next sign-in. The employee must then complete the
same current-password change flow before accessing protected API resources.
Public Django password-reset/change routes are not registered.
