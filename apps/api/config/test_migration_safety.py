from pathlib import Path

from config.migration_safety import migration_warnings


def test_safe_additive_migration_has_no_warnings(tmp_path: Path):
    migration = tmp_path / "0001_safe.py"
    migration.write_text(
        "from django.db import migrations\noperations = [migrations.AddField(name='x')]\n",
        encoding="utf-8",
    )
    assert migration_warnings(migration) == []


def test_destructive_and_blocking_operations_are_flagged(tmp_path: Path):
    migration = tmp_path / "0002_risky.py"
    migration.write_text(
        "from django.db import migrations\noperations = [migrations.RemoveField(model_name='x', name='y'), migrations.RunSQL('DROP TABLE x')]\n",
        encoding="utf-8",
    )
    warnings = migration_warnings(migration)
    assert len(warnings) == 3
    assert "RemoveField" in warnings[0]
    assert "RunSQL" in warnings[1]


def test_run_sql_keyword_and_reverse_sql_are_inspected(tmp_path: Path):
    migration = tmp_path / "0003_risky.py"
    migration.write_text(
        "from django.db import migrations\n"
        "operations = [migrations.RunSQL(sql='SELECT 1', reverse_sql='DROP COLUMN x')]\n",
        encoding="utf-8",
    )

    warnings = migration_warnings(migration)

    assert any("unsafe RunSQL" in warning for warning in warnings)
