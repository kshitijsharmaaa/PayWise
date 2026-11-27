from django.db import migrations, models


def add_or_adopt_password_columns(apps, schema_editor):
    employee = apps.get_model('employees', 'Employee')
    connection = schema_editor.connection
    with connection.cursor() as cursor:
        existing = {
            column.name: column
            for column in connection.introspection.get_table_description(cursor, employee._meta.db_table)
        }

    for name, field, expected_type in (
        ('must_change_password', models.BooleanField(default=False), 'BooleanField'),
        ('password_changed_at', models.DateTimeField(blank=True, null=True), 'DateTimeField'),
    ):
        column = existing.get(name)
        if column is not None:
            if connection.introspection.get_field_type(column.type_code, column) != expected_type or column.null_ok != field.null:
                raise RuntimeError(f'Existing employee column {name} has an unexpected definition.')
            continue

        field.set_attributes_from_name(name)
        field.model = employee
        schema_editor.add_field(employee, field)


class Migration(migrations.Migration):
    dependencies = [('employees', '0002_employee_profile_fields')]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.RunPython(add_or_adopt_password_columns)],
            state_operations=[
                migrations.AddField(
                    model_name='employee', name='must_change_password',
                    field=models.BooleanField(default=False),
                ),
                migrations.AddField(
                    model_name='employee', name='password_changed_at',
                    field=models.DateTimeField(blank=True, null=True),
                ),
            ],
        ),
    ]
