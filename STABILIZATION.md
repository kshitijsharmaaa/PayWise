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

## Recovery work pending

The stash recovery branch is still needed to compare and integrate salary assignment, custom authentication, mandatory password changes, employee dashboard changes, and any additional INR formatting changes. The integrated baseline already includes salary history and INR formatting in live payroll and reporting. Compare those implementations against the recovery branch before resolving overlaps. The Settings tab still leads to a placeholder. A complete project-manager acceptance checklist has yet to be verified.
