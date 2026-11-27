# PayWise stabilization

The stabilization branch starts from `feature/login-character-animation` at `ab13cc5` (Palak's integration commit). That commit contains the tips of `main` (`ba37115`), `frontend-dev` (`06c80a3`), and `backend-dev` (`4967dea`). The backend branch entered the feature branch through merge `553741e`. Payroll, attendance, leave, appraisals, salary history, employee profiles, reporting, and the character source assets are present in the baseline.

## Changes

- Initialize the walk animation after the Three.js model has mounted. Keep character status callbacks stable and ignore duplicate status updates so a model becoming ready does not restart its animation effect. Retain the CSS fallback for asset and WebGL failures and cap pixel density and shadow resolution.
- Load dashboard code after sign-in and wait for the backend identity before loading any dashboard module. Use the sidebar's role rules when switching modules. Show a retry action if the identity request fails and provide sign-out in the workspace.
- Renew expired access tokens with a shared refresh request, then retry each failed API request once. Return to sign-in when the session is no longer valid. Login and password-reset requests bypass session renewal.
- Keep dashboard summaries independent of report-filter option requests. Payroll quick actions open the live payroll workspace. Remove unreachable mock payroll and payslip dialogs from the application shell. The manager Departments tab lists live departments from the organization API.

## Verification

Run `npm ci`, `npm test`, `npm run lint`, and `npm run build` from `frontend/`. Run `python manage.py test` from `backend/` with `DB_HOST`, `DB_PORT`, `DB_NAME`, and `DB_USER` pointing to a dedicated test PostgreSQL instance. Django creates and drops a separate test database. Supply application settings through the process environment.

All 131 backend tests passed on isolated PostgreSQL, including the row-lock concurrency tests. The attendance constraint test now uses an invalid status that fits the database column so the check constraint is exercised. All 48 frontend tests passed.

A headless Chromium smoke test against the production build used two synthetic accounts in an isolated database. It checked 3D asset loading, the fallback when assets fail, invalid credentials, employee and manager dashboard access, employee profile visibility, manager-only navigation and live departments, token renewal, invalid session handling, and sign-out. Lint reports existing warnings. The build reports large lazy-loaded workspace and character scene chunks.

## Phase 2 recovery

The private recovery export is commit `193d8d9`. Stash 2 has 74 changed paths including the tracked deletion and 33 untracked paths. The tracked snapshots in stashes 0, 1, and 2 are identical. Stash 3 supplies an earlier frontend authentication design. The base commit recorded for stashes 0 through 2 (`3a609d0`) is absent from the published history, so reconciliation used the delivered snapshots and the stabilized implementation.

The recovered password policy extends the existing JWT flow and reuses the Phase 1 refresh client. Initial credentials are write-only; the API rejects protected requests until an employee changes the initial password. Changing or resetting a password invalidates the old access and refresh tokens. The existing email reset routes remain in place. The app accepts an ignored `backend/.env` through python-dotenv. Real environment variables take precedence. See [backend setup](backend/README.md) and [the environment template](backend/.env.example).

Salary History is the shared effective-dated basic salary timeline. A new assignment or direct revision can include allowances and deductions in the same transaction. An approved appraisal remains distinguishable from an assignment revision, and payroll still snapshots the rate effective at the period start. Finalized payroll retains its existing snapshots. Current salary package rows use the existing component store and its overlap checks.

### Acceptance results

| Feature | Result |
| --- | --- |
| JWT authentication and role separation | PostgreSQL API suite passed. Chromium exercised employee and HR dashboards, token renewal, invalid-session handling, and sign-out. |
| HR-assigned credentials and password policy | API test passed for creation, email sign-in, mandatory reset, access denial during setup, and old-token invalidation. Mobile Chromium confirmed the password gate and dashboard state across refresh. |
| Forgot password and email reset links | Automated email and token tests passed. Live SMTP delivery was outside the fixture setup. |
| Employee dashboards and employee management | Chromium loaded the employee dashboard and personal profile. The API suite covered scoped reads and permissions, automatic IDs, and profile validation. |
| Departments, subdepartments, designations | The organization directory uses live lookup data. HR created a subdepartment through the browser and confirmed persistence after reload. |
| Personal and family fields, address and email | Existing fields and validation remain in the employee API and forms. Automated employee tests passed. |
| Salary Details, INR, individual assignments | Salary Details contains components, history, and HR appraisal actions. API tests passed for package creation and rollback. Frontend INR formatting tests passed. HR Chromium created an assignment with an allowance and found its INR history entry after reload. |
| Appraisals, holds, and salary history | API tests passed for approval, holds, effective dates, and assignment revisions that preserve earlier appraisal and component history. |
| Attendance and leave | Existing backend and frontend suites passed. Individual attendance and leave forms did not receive a separate browser walkthrough. |
| Payroll, payslips, reports | Automated tests passed for draft-to-paid payroll, separate processor and approver roles, employee visibility, reports, and payroll snapshots. Browser smoke tests loaded dashboard reports and recent payroll. |
| Settings | HR Chromium opened password change from Settings. Employees can access password change from the top bar. |
| Login design and 3D characters | Phase 1 Chromium regression passed for 3D loading and CSS fallback. |
| Migration and build | 134 backend tests on disposable PostgreSQL, 48 frontend tests, and a clean migration consistency check. The production build and lint passed with warnings. Browser fixtures used separate SQLite data. |

### Remaining limits

The deployed database and any database that independently applied the stash-only employee or SalaryAssignment migrations were outside these checks. Importing legacy SalaryAssignment table rows needs a verified migration plan before upgrading such a database. No existing database was accessed. Full project-manager sign-off and a production SMTP run remain outstanding.
