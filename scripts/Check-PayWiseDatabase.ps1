#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$Database = 'paywise',
    [string]$Server = '127.0.0.1',
    [ValidateRange(1, 65535)][int]$Port = 5432,
    [string]$DatabaseUser = 'postgres'
)

$ErrorActionPreference = 'Stop'
$psql = (Get-Command psql -CommandType Application -ErrorAction Stop).Source
if ($Database -notmatch '^[a-zA-Z0-9_.-]+$') {
    throw 'Supply a database name, with no connection string or password.'
}

# psql obtains credentials from libpq's normal configuration or its own prompt.
# Only fixed labels, schema flags and one aggregate count are written to stdout.
$sql = @'
\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
SELECT 'must_change_password_column=' || EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'employees_employee'
      AND column_name = 'must_change_password'
);
SELECT 'password_changed_at_column=' || EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'employees_employee'
      AND column_name = 'password_changed_at'
);
SELECT 'password_columns_compatible=' || (count(*) = 2)
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'employees_employee'
      AND ((column_name = 'must_change_password' AND data_type = 'boolean' AND is_nullable = 'NO')
        OR (column_name = 'password_changed_at' AND data_type = 'timestamp with time zone' AND is_nullable = 'YES'));
SELECT 'legacy_assignment_columns_present=' || (count(*) = 4)
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'salary_components_salaryassignment'
      AND column_name IN ('employee_id', 'basic_salary', 'effective_start_date', 'effective_end_date');
SELECT 'salary_history_table=' || (to_regclass('appraisals_salaryhistory') IS NOT NULL);
SELECT 'legacy_assignment_table=' || (to_regclass('salary_components_salaryassignment') IS NOT NULL);
SELECT CASE WHEN to_regclass('salary_components_salaryassignment') IS NULL
    THEN $$SELECT 'legacy_assignment_rows=0 (table absent)'$$
    ELSE $$SELECT 'legacy_assignment_rows=' || count(*) FROM salary_components_salaryassignment$$
END
\gexec
SELECT CASE WHEN to_regclass('django_migrations') IS NULL
    THEN $$SELECT 'django_migrations_table=false'$$
    ELSE $$SELECT 'legacy_employee_migration=' || EXISTS (
       SELECT 1 FROM django_migrations WHERE app='employees' AND name='0002_employee_must_change_password_and_more'
    ) UNION ALL SELECT 'legacy_salary_migration=' || EXISTS (
       SELECT 1 FROM django_migrations WHERE app='salary_components' AND name='0002_salaryassignment'
    )$$
END
\gexec
ROLLBACK;
'@

$sql | & $psql -X -q -A -t -h $Server -p $Port -U $DatabaseUser -d $Database -f -
if ($LASTEXITCODE -ne 0) {
    throw 'The read-only check did not finish. Verify the connection and read access, then rerun.'
}
