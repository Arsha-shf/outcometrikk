import access.ids
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0001_catalog_model_state_handoff"),
        ("gradebook", "0002_perf09_index_optimization"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="RosterImportRecord",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=access.ids.uuid7,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("idempotency_key", models.CharField(max_length=128)),
                ("file_checksum", models.CharField(max_length=64)),
                ("response_payload", models.JSONField(default=dict)),
                (
                    "actor",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "offering",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="roster_imports",
                        to="catalog.courseoffering",
                    ),
                ),
            ],
            options={"db_table": "academic_rosterimportrecord", "ordering": ["-created_at", "id"]},
        ),
        migrations.AddConstraint(
            model_name="rosterimportrecord",
            constraint=models.UniqueConstraint(
                fields=("offering", "idempotency_key"),
                name="uniq_roster_import_offering_idempotency",
            ),
        ),
    ]
