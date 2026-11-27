from collections import Counter
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connections, transaction

from appraisals.models import SalaryHistory
from employees.models import Employee

LEGACY_TABLE = 'salary_components_salaryassignment'


class Command(BaseCommand):
    help = 'Plan or apply a non-destructive import from the stash-era salary assignment table.'

    def add_arguments(self, parser):
        parser.add_argument('--database', default='default')
        parser.add_argument('--apply', action='store_true')
        parser.add_argument('--actor-id', type=int, help='Active HR/admin account responsible for this import.')

    def handle(self, *args, database, apply, actor_id, **options):
        connection = connections[database]
        if connection.vendor != 'postgresql':
            raise CommandError('The legacy import supports PostgreSQL only.')

        with transaction.atomic(using=database):
            with connection.cursor() as cursor:
                if not apply:
                    cursor.execute('SET TRANSACTION READ ONLY')
                if LEGACY_TABLE not in connection.introspection.table_names(cursor):
                    self.stdout.write('Legacy salary assignment table is absent.')
                    return

                columns = {
                    column.name for column in connection.introspection.get_table_description(cursor, LEGACY_TABLE)
                }
                if not {'employee_id', 'basic_salary', 'effective_start_date', 'effective_end_date'} <= columns:
                    raise CommandError('Legacy salary assignment table has an unexpected schema.')
                if apply:
                    cursor.execute("SET LOCAL lock_timeout = '5s'")
                    # All live salary writers lock the employee before writing salary history.
                    list(Employee.objects.using(database).order_by('pk').select_for_update().values_list('pk', flat=True))
                    cursor.execute(f'LOCK TABLE {LEGACY_TABLE} IN SHARE MODE')
                cursor.execute(f"""
                    SELECT employee_id, basic_salary, effective_start_date, effective_end_date
                    FROM {LEGACY_TABLE} ORDER BY employee_id, effective_start_date
                """)
                rows = cursor.fetchall()

            if not rows:
                self.stdout.write('Legacy salary assignment table is empty.')
                return

            errors, existing, pending = self.plan(database, rows)
            for reason, count in sorted(errors.items()):
                self.stderr.write(f'{reason}: {count}')
            self.stdout.write(f'Legacy rows: {len(rows)}. Matching history: {existing}. Pending insertions: {len(pending)}.')
            if errors:
                raise CommandError('Import blocked. Review the conflicting timeline in a private staging copy.')
            if not apply:
                self.stdout.write('Read-only plan. No records changed.')
                return
            if not pending:
                self.stdout.write('All legacy rows already match salary history.')
                return

            actor = get_user_model().objects.using(database).filter(pk=actor_id, is_active=True).first()
            if actor is None or not (actor.is_staff or actor.is_superuser):
                raise CommandError('--apply requires --actor-id for an active HR/admin account.')

            SalaryHistory.objects.using(database).bulk_create([
                SalaryHistory(
                    employee_id=employee_id, base_salary=amount, effective_from=start,
                    is_assignment_revision=is_revision, created_by_id=actor.pk,
                    remarks='Imported from the legacy salary assignment table.',
                )
                for employee_id, amount, start, is_revision in pending
            ])
            self.stdout.write(f'Imported {len(pending)} rows. The legacy table remains intact.')

    @staticmethod
    def plan(database, legacy):
        employee_ids = {row[0] for row in legacy}
        actual_employees = set(Employee.objects.using(database).filter(pk__in=employee_ids).values_list('pk', flat=True))
        history = {}
        errors = Counter()
        pending = []
        matching = 0
        for row in SalaryHistory.objects.using(database).filter(employee_id__in=employee_ids):
            history.setdefault(row.employee_id, {})[row.effective_from] = row
        seen = set()
        for employee_id, amount, start, end in legacy:
            key = (employee_id, start)
            if key in seen:
                errors['Duplicate legacy effective date'] += 1
                continue
            seen.add(key)
            if employee_id not in actual_employees:
                errors['Missing employee'] += 1
                continue
            if amount is None or amount <= 0 or start is None or (end is not None and end < start):
                errors['Unsupported salary or date'] += 1
                continue
            timeline = history.setdefault(employee_id, {})
            current = timeline.get(start)
            if current is not None:
                if current.base_salary != amount:
                    errors['Different salary already exists on the effective date'] += 1
                else:
                    matching += 1
                continue
            # Existing history or appraisal decisions must never be recalculated.
            # We can safely append, but older gaps require an explicit reconciliation.
            if timeline and start < max(timeline):
                errors['Unmapped legacy row predates existing history'] += 1
                continue
            initial = any(not row.is_assignment_revision and row.source_appraisal_id is None for row in timeline.values())
            if timeline and not initial:
                errors['Existing appraisal history has no initial salary'] += 1
                continue
            pending.append((employee_id, amount, start, initial))
            timeline[start] = SalaryHistory(base_salary=amount, is_assignment_revision=initial)

        # A history row lasts until the next effective date. A legacy end date
        # with a gap cannot be represented faithfully by that timeline.
        for employee_id, _, start, end in legacy:
            if end is None or start is None or end < start:
                continue
            following = min((date for date in history.get(employee_id, {}) if date > start), default=None)
            if following is None or following - timedelta(days=1) != end:
                errors['Legacy end date does not meet the next history entry'] += 1
        return errors, matching, pending
