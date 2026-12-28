from unittest.mock import call, patch

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connections

from academic.management.commands.safe_migrate import LOCK_KEY


@pytest.mark.django_db(transaction=True)
def test_safe_migrate_holds_advisory_lock_and_applies_plan():
    connection = connections["default"]
    with patch("academic.management.commands.safe_migrate.call_command") as migrate:
        call_command("safe_migrate", verbosity=0)
    assert migrate.call_args_list == [
        call("migrate", "--plan", database="default", verbosity=0),
        call("migrate", database="default", interactive=False, verbosity=0),
        call("migrate", "--check", database="default", verbosity=0),
    ]
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s)", [LOCK_KEY])
        assert cursor.fetchone()[0] is True
        cursor.execute("SELECT pg_advisory_unlock(%s)", [LOCK_KEY])


@pytest.mark.django_db(transaction=True)
def test_safe_migrate_fails_fast_when_lock_is_held():
    connection = connections["default"]
    import psycopg

    with psycopg.connect(**connection.get_connection_params(), autocommit=True) as holder:
        holder.execute("SELECT pg_advisory_lock(%s)", [LOCK_KEY])
        with pytest.raises(CommandError, match="Another migration runner"):
            call_command("safe_migrate", verbosity=0)
