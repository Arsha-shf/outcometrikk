"""Apply Django migrations under a PostgreSQL session advisory lock."""

from __future__ import annotations

from django.core.management import BaseCommand, CommandError, call_command
from django.db import connections

LOCK_KEY = 731_044_021_109_581_021


class Command(BaseCommand):
    help = "Apply migrations under a PostgreSQL advisory lock and bounded DDL timeouts."

    def add_arguments(self, parser):
        parser.add_argument("--database", default="default")
        parser.add_argument("--lock-timeout", default="5s")
        parser.add_argument("--statement-timeout", default="15min")
        parser.add_argument(
            "--check", action="store_true", help="Check for unapplied migrations only."
        )
        parser.add_argument(
            "--plan-only", action="store_true", help="Print the migration plan without applying."
        )
        parser.add_argument("--noinput", "--no-input", action="store_true")

    def handle(self, *args, **options):
        connection = connections[options["database"]]
        if connection.vendor != "postgresql":
            raise CommandError("safe_migrate requires PostgreSQL.")

        import re

        import psycopg

        for name in ("lock_timeout", "statement_timeout"):
            if not re.fullmatch(r"[1-9][0-9]*(ms|s|min)", options[name]):
                raise CommandError(f"{name} must be a positive duration in ms, s, or min.")
        if connection.in_atomic_block:
            raise CommandError("safe_migrate cannot run inside a transaction.")
        original_options = connection.settings_dict["OPTIONS"].copy()
        configured = original_options.copy()
        configured["options"] = (
            str(configured.get("options", ""))
            + f" -c lock_timeout={options['lock_timeout']}"
            + f" -c statement_timeout={options['statement_timeout']}"
        )
        connection.close()
        connection.settings_dict["OPTIONS"] = configured
        try:
            # A dedicated session retains the lock across Django connection closes.
            # Both sessions must connect directly to PostgreSQL, not a transaction pool.
            params = connection.get_connection_params()
            with psycopg.connect(**params, autocommit=True) as lock_connection:
                with lock_connection.cursor() as cursor:
                    cursor.execute("SELECT pg_try_advisory_lock(%s)", [LOCK_KEY])
                    if not cursor.fetchone()[0]:
                        raise CommandError(
                            "Another migration runner holds the PostgreSQL advisory lock."
                        )
                common = {"database": options["database"], "verbosity": options["verbosity"]}
                if options["check"]:
                    call_command("migrate", "--check", **common)
                    return
                call_command("migrate", "--plan", **common)
                if not options["plan_only"]:
                    call_command("migrate", interactive=False, **common)
                    call_command("migrate", "--check", **common)
        finally:
            connection.close()
            connection.settings_dict["OPTIONS"] = original_options
