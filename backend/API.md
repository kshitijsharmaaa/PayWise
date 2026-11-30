# PayWise API reference

All endpoints are under `/api/` and use JSON unless noted. Most endpoints
require `Authorization: Bearer <access-token>`. Login returns short-lived access
and refresh tokens; refresh with `/api/token/refresh/`, and invalidate a refresh
token at logout with `/api/token/logout/`.

## Route groups

| Route | Purpose | Access |
| --- | --- | --- |
| `/token/`, `/token/refresh/`, `/token/logout/` | JWT login, refresh, and logout | Login public; logout authenticated |
| `/password-reset/`, `/password-reset/confirm/` | Password reset request and confirmation | Public, throttled; email delivery requires SMTP |
| `/employees/`, `/employees/me/` | Employee directory and own profile | HR/admin; managers see direct reports; employees see own profile |
| `/departments/`, `/designations/` | Organization lookup and management | Authenticated read; HR/admin write |
| `/attendance/` | Attendance records | Own records or HR/admin management |
| `/leave-requests/` | Apply, list, edit pending requests | Employees see own requests; HR/admin and reporting managers see review scope |
| `/leave-requests/{id}/approve/`, `/reject/` | Approve or reject; rejection requires remarks | HR/admin or assigned reporting manager |
| `/leave-requests/policies/` | Effective-dated weekday, unpaid leave divisor, and attendance deduction policy | HR/admin |
| `/leave-requests/holidays/` | Company holiday calendar | HR/admin |
| `/leave-requests/balances/` | Allocated, used, and remaining leave | Employees see own; HR/admin assign balances |
| `/salary-components/` | Effective-dated employee earnings/deductions | Own read; HR/admin manage |
| `/appraisals/` | Appraisal proposal, salary lookup, history | HR/admin and direct reporting managers |
| `/appraisals/{id}/decision/` | Under Review, approval, rejection, or coded hold | HR/admin or direct reporting manager |
| `/salary-history/` | Initial salary and effective-dated revision history | Own read; HR/admin and reporting managers read scoped history; HR/admin create initial salary |
| `/payroll/periods/`, `/payroll/records/` | Payroll periods, records, and workflow | HR/admin manage; employees see own approved/paid records |
| `/payroll/deduction-rules/` | Effective-dated deduction calculation and eligibility rules | Authenticated read; HR/admin write |
| `/payroll/records/{id}/payslip/` | Download an individual finalized PDF payslip | Record owner or HR/admin |
| `/payroll/periods/{id}/payslips.zip/` | Bulk ZIP of approved/paid payslips | HR/admin |
| `/reports/overview/` | Aggregate dashboard analytics | Authenticated, authorization scoped |
| `/reports/export.csv?type=...`, `/reports/export.xlsx?type=...` | Payroll, leave, salary history, appraisal, or department CSV/XLSX | Own records for employees; organization data for HR/admin |

## Payroll rules

Payroll reads the effective salary history, active salary components, approved
unpaid leave, one-off adjustments, and active deduction rules effective on the
pay period start date. Deduction rules support percentage or fixed amounts,
basic or gross salary bases, minimum/maximum salary eligibility, caps, and
employment-type eligibility. No statutory or tax rule is applied unless the
organization configures it. Processed payroll stores the amounts and deduction
rule snapshots; approval and paid status are separate transitions. “Mark paid”
is an internal record status and does not transfer money.

## Error handling

Validation errors use field-keyed JSON where available. Access outside the
current user's scope is denied or returned as not found to avoid disclosing
whether confidential records exist.
