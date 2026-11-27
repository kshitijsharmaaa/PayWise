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
process environment. For local development, copy `backend/.env.example` to the ignored `backend/.env`. Django loads it automatically using python-dotenv. Existing process variables take precedence.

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

## Password reset email

Password reset email is disabled until `EMAIL_HOST` and `DEFAULT_FROM_EMAIL` are
set. Use `backend/.env.example` as a reference and configure the values in the
backend process environment or ignored local `.env`. Set `EMAIL_HOST_USER` and
`EMAIL_HOST_PASSWORD` using your provider's SMTP credentials or a secret manager;
do not commit them. Use TLS on the provider's documented port (commonly 587) and
keep `EMAIL_USE_SSL=false` when using STARTTLS. For implicit TLS (commonly port
465), set `EMAIL_USE_SSL=true` and `EMAIL_USE_TLS=false`. Set `FRONTEND_URL` to
the public frontend origin so reset links return to `/reset-password`.

When SMTP is not configured, reset requests still receive the same generic
confirmation response, but no email is sent. The page explains that delivery is
not configured; use an SMTP test account or provider for development. The
console email backend is intentionally not used because it would print reset
tokens in server output.

If the former development key was committed or shared, replace it with a new
secret before deployment and invalidate sessions or signed data that relied on
the old key. This change does not rotate any key automatically.

### Local SMTP verification

Use a local mail catcher such as Mailpit bound to loopback. Point a disposable
backend instance at the catcher with `EMAIL_HOST=127.0.0.1`, the catcher's SMTP port
(typically `1025`), `EMAIL_USE_TLS=false`, `EMAIL_USE_SSL=false`, blank SMTP user
and password, and `DEFAULT_FROM_EMAIL=paywise@example.test`. Set `FRONTEND_URL` to
the actual local frontend origin. Request a password reset for a synthetic account,
open the captured message locally, and redeem its link in the frontend. Keep
captured email and reset links private. Use your mail provider's TLS and verified
sender settings when configuring an actual SMTP service.
