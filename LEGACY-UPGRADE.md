# Upgrade an existing PayWise PostgreSQL database

Use a backup and an isolated restore first. Keep the running application and its database available until you have verified the restored copy. The Windows demo launcher uses its own SQLite database and does not perform this upgrade.

1. Run [Check-PayWiseDatabase.ps1](scripts/Check-PayWiseDatabase.ps1) from Windows PowerShell with the database name, server, port, and PostgreSQL role. Install the PostgreSQL command-line client if `psql` is absent. It uses the normal libpq credential prompt or configuration, runs a read-only transaction, and prints schema flags and one aggregate count.
2. Take a verified PostgreSQL backup with `pg_dump` and restore it to a separately named, access-restricted staging database. Keep database credentials and backup files local. Point Django at that copy using its environment variables. A real process variable takes precedence over the local environment file.
3. Run `python manage.py migrate --plan` and `python manage.py migrate` against the restore. The employee migration adopts compatible legacy password fields in place. It adds missing fields and stops on unexpected types or nullability. Keep the original legacy migration ledger rows. The legacy salary table is preserved.
4. Run `python manage.py import_legacy_salary_assignments` against that same database. The default mode uses a read-only PostgreSQL transaction and emits aggregate counts. It stops if any row would change an existing salary, violate effective dates, or introduce an unrepresentable gap. Treat a blocked plan as a private data reconciliation task. Preserve the source database and investigate the staging copy.
5. If the plan is clean, run `python manage.py import_legacy_salary_assignments --apply --actor-id <active-HR-user-id>`. Use the ID of the HR administrator who is actually responsible for the import. Apply is atomic. An identical rerun inserts nothing. Compare salary history, appraisal decisions, finalized payroll, and password flags with the backup before cutover.
6. Perform the same upgrade against a freshly restored candidate during a maintenance window. Stop writers before applying. Cut over only after checks pass. For rollback, switch back to the preserved pre-upgrade database. The password-field adoption intentionally has no destructive reverse migration.

An effective end date can be imported only if the next entry starts the following day. A zero basic salary, a missing employee, an ambiguous timeline, and history that would require inserting an older row all block import. Existing allowances, deductions, appraisals, and finalized payroll records are left in their current tables. Existing matching history rows retain their original actors and timestamps. New imported history records the importing HR administrator and the import time.

## Inspect the unpublished base safely

On the original Windows checkout, these commands read the commit object and list paths only. They do not require a checkout, stash apply, or publication.

```powershell
$repo = 'C:\Users\Kshitij\OneDrive\Desktop\PayWise'
git -C $repo cat-file -t 3a609d0f803a787d4b9c7612fd326e29f1bac296
git -C $repo show --no-ext-diff --format= --name-status 3a609d0f803a787d4b9c7612fd326e29f1bac296
git -C $repo log --format= --name-only 4967dea..3a609d0f803a787d4b9c7612fd326e29f1bac296
```

The recovered snapshots supplied the employee and salary changes, earlier client-side auth, and an employee-specific dashboard design. The absent base may contain changes already committed before stashing, including supporting routes or tests. A path-only report can identify which additions need inspection without publishing the commit's history. For a specific file absent from stabilization, inspect it locally with `git show COMMIT:path/to/file` and share only a reviewed, secret-scanned source file if needed.
