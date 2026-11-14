from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('leaves', '0001_initial')]

    operations = [
        migrations.AddField(
            model_name='leaverequest',
            name='review_remarks',
            field=models.TextField(blank=True),
        ),
    ]
