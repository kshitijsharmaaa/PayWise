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
