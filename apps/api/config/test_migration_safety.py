from pathlib import Path

from config.migration_safety import migration_warnings


def write_migration(tmp_path: Path, body: str) -> Path:
    migration = tmp_path / "0001_test.py"
    migration.write_text(body, encoding="utf-8")
    return migration


def test_safe_additive_migration_has_no_warnings(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\noperations = [migrations.AddField(name='x')]\n",
    )

    assert migration_warnings(migration) == []


def test_non_null_add_field_requires_review_for_table_rewrite_risk(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations, models\n"
        "operations = [migrations.AddField(model_name='item', name='state', "
        "field=models.CharField(default='new', null=False))]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "table-rewrite-risk" in warnings[0]


def test_implicit_non_null_add_field_requires_review(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations, models\n"
        "operations = [migrations.AddField(model_name='item', name='state', "
        "field=models.CharField(default='new'))]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "table-rewrite-risk" in warnings[0]


def test_positional_non_null_add_field_requires_review(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations, models\n"
        "operations = [migrations.AddField('item', 'state', models.CharField(default='new'))]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "table-rewrite-risk" in warnings[0]


def test_concurrent_index_requires_non_atomic_migration(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL('CREATE INDEX CONCURRENTLY idx ON items (id)')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "atomic = False" in warnings[0]


def test_concurrent_index_with_non_atomic_migration_is_accepted(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "class Migration(migrations.Migration):\n"
        "    atomic = False\n"
        "    operations = [migrations.RunSQL('CREATE INDEX CONCURRENTLY idx ON items (id)')]\n",
    )

    assert migration_warnings(migration) == []


def test_atomic_false_helper_does_not_authorize_concurrent_index(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "class Helper:\n"
        "    atomic = False\n"
        "class Migration(migrations.Migration):\n"
        "    operations = [migrations.RunSQL('CREATE INDEX CONCURRENTLY idx ON items (id)')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "atomic = False" in warnings[0]


def test_unsafe_not_null_and_destructive_operations_require_review_marker(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations, models\n"
        "operations = [\n"
        "    migrations.AlterField(model_name='item', name='name', field=models.CharField(null=False)),\n"
        "    migrations.RemoveField(model_name='item', name='legacy'),\n"
        "    migrations.RunSQL('DROP TABLE old_items'),\n"
        "]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 3
    assert "AlterField" in warnings[0]
    assert "RemoveField" in warnings[1]
    assert "RunSQL" in warnings[2]


def test_reviewed_unsafe_operations_are_accepted(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations, models\n"
        "operations = [\n"
        "    # migration-safety: reviewed reason=expand-and-contract\n"
        "    migrations.AlterField(model_name='item', name='name', field=models.CharField(null=False)),\n"
        "    # migration-safety: reviewed reason=retired-after-forward-release\n"
        "    migrations.RemoveField(model_name='item', name='legacy'),\n"
        "    # migration-safety: reviewed reason=operator-approved-cleanup\n"
        "    migrations.RunSQL('DROP TABLE old_items'),\n"
        "]\n",
    )

    assert migration_warnings(migration) == []


def test_review_marker_does_not_bleed_into_the_next_operation(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [\n"
        "    # migration-safety: reviewed reason=cleanup\n"
        "    migrations.RemoveField(model_name='item', name='legacy'),\n"
        "    migrations.RemoveField(model_name='item', name='another_legacy'),\n"
        "]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "another_legacy" not in warnings[0]


def test_marker_text_inside_sql_does_not_count_as_review(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL(\n"
        '    "DROP TABLE old_items -- migration-safety: reviewed"\n'
        ")]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "review marker" in warnings[0]


def test_large_backfill_requires_resumability_metadata(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "# migration-safety: reviewed reason=backfill\n"
        "operations = [migrations.RunPython(copy_values)]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "resumable backfill metadata" in warnings[0]


def test_resumable_reviewed_backfill_is_accepted(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "# migration-safety: reviewed reason=backfill\n"
        "# migration-safety: resumable batch_size=500 checkpoint=id\n"
        "operations = [migrations.RunPython(copy_values)]\n",
    )

    assert migration_warnings(migration) == []


def test_non_concurrent_index_requires_review_marker(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL('CREATE INDEX idx ON items (id)')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "review marker" in warnings[0]


def test_alter_table_sql_requires_review_marker(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL('ALTER TABLE items ADD COLUMN state text')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "review marker" in warnings[0]


def test_sql_backfill_requires_resumability_metadata(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL(\"UPDATE items SET state = 'new'\")]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 2
    assert "SQL data backfill" in warnings[0]
    assert "resumable backfill metadata" in warnings[1]


def test_dynamic_sql_requires_review_marker(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "sql = get_sql()\n"
        "operations = [migrations.RunSQL(sql)]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "dynamic RunSQL" in warnings[0]


def test_lock_table_sql_requires_review_marker(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL('LOCK TABLE items IN ACCESS EXCLUSIVE MODE')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "unsafe RunSQL" in warnings[0]


def test_multiline_sql_is_normalized_before_safety_checks(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL('LOCK\\nTABLE items IN ACCESS EXCLUSIVE MODE')]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "unsafe RunSQL" in warnings[0]


def test_backfill_metadata_is_scoped_to_each_operation(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "operations = [\n"
        "    # migration-safety: reviewed reason=first\n"
        "    # migration-safety: resumable batch_size=100 checkpoint=id\n"
        "    migrations.RunPython(first_backfill),\n"
        "    # migration-safety: reviewed reason=second\n"
        "    migrations.RunPython(second_backfill),\n"
        "]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "resumable backfill metadata" in warnings[0]


def test_concurrent_index_reverse_drop_still_requires_review(tmp_path: Path):
    migration = write_migration(
        tmp_path,
        "from django.db import migrations\n"
        "class Migration(migrations.Migration):\n"
        "    atomic = False\n"
        "    operations = [migrations.RunSQL(\n"
        "        sql='CREATE INDEX CONCURRENTLY idx ON items (id)',\n"
        "        reverse_sql='DROP INDEX idx',\n"
        "    )]\n",
    )

    warnings = migration_warnings(migration)

    assert len(warnings) == 1
    assert "unsafe RunSQL" in warnings[0]
