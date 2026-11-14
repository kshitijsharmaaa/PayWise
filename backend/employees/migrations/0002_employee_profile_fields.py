from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
from django.db.models.functions import Lower
import django.core.validators
import employees.models


def copy_user_contact_details(apps, schema_editor):
    Employee = apps.get_model('employees', 'Employee')
    app_label, model_name = settings.AUTH_USER_MODEL.split('.')
    User = apps.get_model(app_label, model_name)
    database = schema_editor.connection.alias

    for employee in Employee.objects.using(database).all().iterator():
        user = User.objects.using(database).filter(pk=employee.user_id).first()
        if user is None:
            continue
        employee.first_name = user.first_name or ''
        employee.last_name = user.last_name or ''
        employee.email = (user.email or '').strip() or None
        employee.save(update_fields=['first_name', 'last_name', 'email'])


class Migration(migrations.Migration):
    dependencies = [
        ('employees', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='designation',
            name='department',
            field=models.ForeignKey(
                blank=True,
                help_text='Leave blank to make this designation available to all departments.',
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name='designations',
                to='employees.department',
            ),
        ),
        migrations.AddField(
            model_name='employee',
            name='first_name',
            field=models.CharField(blank=True, default='', max_length=150),
        ),
        migrations.AddField(
            model_name='employee',
            name='last_name',
            field=models.CharField(blank=True, default='', max_length=150),
        ),
        migrations.AddField(
            model_name='employee',
            name='email',
            field=models.EmailField(blank=True, max_length=254, null=True),
        ),
        migrations.AddField(
            model_name='employee',
            name='gender',
            field=models.CharField(blank=True, choices=[('female', 'Female'), ('male', 'Male'), ('non_binary', 'Non-binary'), ('prefer_not_to_say', 'Prefer not to say')], max_length=20),
        ),
        migrations.AddField(
            model_name='employee',
            name='marital_status',
            field=models.CharField(blank=True, choices=[('single', 'Single'), ('married', 'Married'), ('divorced', 'Divorced'), ('widowed', 'Widowed'), ('separated', 'Separated'), ('prefer_not_to_say', 'Prefer not to say')], max_length=20),
        ),
        migrations.AddField(
            model_name='employee',
            name='family_relationship',
            field=models.CharField(blank=True, choices=[('spouse', 'Spouse'), ('guardian', 'Guardian'), ('father', 'Father'), ('mother', 'Mother'), ('other', 'Other')], max_length=20),
        ),
        migrations.AddField(
            model_name='employee',
            name='family_member_name',
            field=models.CharField(blank=True, max_length=150),
        ),
        migrations.AddField(
            model_name='employee',
            name='family_contact_number',
            field=models.CharField(blank=True, max_length=20, validators=[django.core.validators.RegexValidator(code='invalid_phone', message='Enter a valid phone number.', regex='^\\+?[0-9\\s().-]{7,20}$')]),
        ),
        migrations.RunPython(copy_user_contact_details, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='employee',
            name='address',
            field=models.TextField(),
        ),
        migrations.AddConstraint(
            model_name='employee',
            constraint=models.UniqueConstraint(
                Lower('email'),
                condition=models.Q(('email__isnull', False)),
                name='employees_employee_email_ci_uniq',
            ),
        ),
    ]
