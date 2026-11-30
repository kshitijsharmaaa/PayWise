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

## Password reset email

Password reset email is disabled until `EMAIL_HOST` and `DEFAULT_FROM_EMAIL` are
set. Use `backend/.env.example` as a reference and configure the values in the
backend process environment (the project does not load `.env` files). Set `EMAIL_HOST_USER` and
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

## Current application setup

The current Django project lives in `backend/config`. The API uses Django REST
Framework and SimpleJWT. PostgreSQL is selected through the `DB_NAME`,
`DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` process variables; SQLite is
used only when the project is explicitly configured for local/test use.

From the repository root, install the listed dependencies and run:

```powershell
cd backend
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The frontend runs separately:

```powershell
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE_URL` to the API origin plus `/api` when the backend is not at
`http://127.0.0.1:8000/api`. Configure CORS and `ALLOWED_HOSTS` for the deployed
frontend/backend origins. Configure SMTP with `EMAIL_HOST`, `EMAIL_PORT`,
`EMAIL_USE_TLS` or `EMAIL_USE_SSL`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, and
`DEFAULT_FROM_EMAIL`; SMTP credentials belong in protected environment
configuration, never source control.

## Tests and migration checks

```powershell
cd backend
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
cd ..\frontend
npm test
npm run lint
npm run build
```

PostgreSQL-only concurrency tests require the PostgreSQL service and test
database to be available. A SQLite run skips those tests and does not verify
PostgreSQL locking behavior. Run migrations against a backed-up PostgreSQL
database before deploying new versions.

## API reference

See [API.md](API.md) for route groups, workflow endpoints, role boundaries,
exports, and payslip downloads.
