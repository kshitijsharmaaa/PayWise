from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
from django.db.models import Q


def populate_salary_history_creator(apps, schema_editor):
    SalaryHistory = apps.get_model('appraisals', 'SalaryHistory')
    for entry in SalaryHistory.objects.select_related('source_appraisal').iterator():
        appraisal = entry.source_appraisal
        entry.created_by_id = appraisal.decided_by_id or appraisal.created_by_id
        entry.save(update_fields=['created_by'])


class Migration(migrations.Migration):
    dependencies = [
        ('appraisals', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AlterField(
            model_name='salaryhistory',
            name='source_appraisal',
            field=models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='salary_change', to='appraisals.appraisal'),
        ),
        migrations.AddField(
            model_name='salaryhistory',
            name='remarks',
            field=models.TextField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='salaryhistory',
            name='created_by',
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.PROTECT, related_name='recorded_salary_history', to=settings.AUTH_USER_MODEL),
        ),
        migrations.RunPython(populate_salary_history_creator, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='salaryhistory',
            name='created_by',
            field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='recorded_salary_history', to=settings.AUTH_USER_MODEL),
        ),
        migrations.AddConstraint(
            model_name='salaryhistory',
            constraint=models.UniqueConstraint(condition=Q(source_appraisal__isnull=True), fields=('employee',), name='salary_history_one_initial_per_employee'),
        ),
        migrations.AddConstraint(
            model_name='salaryhistory',
            constraint=models.CheckConstraint(
                condition=(Q(source_appraisal__isnull=True, base_salary__gt=0) | Q(source_appraisal__isnull=False, base_salary__gte=0)),
                name='salary_history_initial_positive',
            ),
        ),
    ]
