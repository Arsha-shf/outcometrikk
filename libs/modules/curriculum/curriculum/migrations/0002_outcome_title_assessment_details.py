from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("curriculum", "0001_context_model_state_handoffs")]

    operations = [
        migrations.AddField(
            "learningoutcome", "title", models.CharField(blank=True, max_length=255)
        ),
        migrations.AddField(
            "syllabusassessment", "name", models.CharField(blank=True, max_length=255)
        ),
        migrations.AddField(
            "syllabusassessment", "due_date", models.DateField(blank=True, null=True)
        ),
        migrations.AddField(
            "syllabusassessment", "is_released", models.BooleanField(default=False)
        ),
    ]
