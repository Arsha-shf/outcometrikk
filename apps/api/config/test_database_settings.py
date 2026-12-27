"""Unit tests for PostgreSQL connection pooling and PgBouncer-compatible Django settings."""

from __future__ import annotations

import importlib
import sys

import pytest
from django.core.exceptions import ImproperlyConfigured


def _reload_settings(monkeypatch, env_updates: dict[str, str | None]):
    for key in (
        "DATABASE_URL",
        "DJANGO_DB_ENGINE",
        "DJANGO_DB_CONN_MAX_AGE",
        "DJANGO_DB_CONN_HEALTH_CHECKS",
        "DJANGO_DB_DISABLE_SERVER_SIDE_CURSORS",
        "DJANGO_DB_PREPARE_THRESHOLD",
        "POSTGRES_DB",
        "POSTGRES_USER",
        "POSTGRES_PASSWORD",
        "POSTGRES_HOST",
        "POSTGRES_PORT",
    ):
        monkeypatch.delenv(key, raising=False)
    for key, val in env_updates.items():
        if val is not None:
            monkeypatch.setenv(key, val)

    # Reload config.settings cleanly in isolation, restoring module afterwards via caller/fixture
    if "config.settings" in sys.modules:
        return importlib.reload(sys.modules["config.settings"])
    return importlib.import_module("config.settings")


@pytest.fixture(autouse=True)
def _restore_settings_module(monkeypatch):
    yield
    monkeypatch.undo()
    if "config.settings" in sys.modules:
        importlib.reload(sys.modules["config.settings"])


def test_default_postgres_pooling_settings(monkeypatch):
    mod = _reload_settings(monkeypatch, {"DJANGO_DEBUG": "true"})
    db = mod.DATABASES["default"]
    assert db["CONN_MAX_AGE"] == 60
    assert db["CONN_HEALTH_CHECKS"] is False
    assert db["DISABLE_SERVER_SIDE_CURSORS"] is False
    assert "prepare_threshold" not in db["OPTIONS"]


def test_pgbouncer_transaction_mode_env_settings(monkeypatch):
    mod = _reload_settings(
        monkeypatch,
        {
            "DJANGO_DEBUG": "true",
            "POSTGRES_HOST": "pgbouncer",
            "POSTGRES_PORT": "5432",
            "DJANGO_DB_CONN_MAX_AGE": "0",
            "DJANGO_DB_CONN_HEALTH_CHECKS": "true",
            "DJANGO_DB_DISABLE_SERVER_SIDE_CURSORS": "true",
            "DJANGO_DB_PREPARE_THRESHOLD": "none",
        },
    )
    db = mod.DATABASES["default"]
    assert db["HOST"] == "pgbouncer"
    assert db["CONN_MAX_AGE"] == 0
    assert db["CONN_HEALTH_CHECKS"] is True
    assert db["DISABLE_SERVER_SIDE_CURSORS"] is True
    assert db["OPTIONS"]["prepare_threshold"] is None


def test_database_url_disables_server_side_cursors_by_default_and_preserves_tls(monkeypatch):
    mod = _reload_settings(
        monkeypatch,
        {
            "DJANGO_DEBUG": "true",
            "DATABASE_URL": "postgresql://u:p@ep-pooler.example.com:5432/outcometrik?sslmode=require",
            "DJANGO_DB_CONN_MAX_AGE": "none",
            "DJANGO_DB_CONN_HEALTH_CHECKS": "true",
            "DJANGO_DB_PREPARE_THRESHOLD": "0",
        },
    )
    db = mod.DATABASES["default"]
    assert db["HOST"] == "ep-pooler.example.com"
    assert db["CONN_MAX_AGE"] is None
    assert db["CONN_HEALTH_CHECKS"] is True
    assert db["DISABLE_SERVER_SIDE_CURSORS"] is True
    assert db["OPTIONS"]["sslmode"] == "require"
    assert db["OPTIONS"]["prepare_threshold"] == 0


@pytest.mark.parametrize("bad_value", ["-1", "abc"])
def test_invalid_conn_max_age_raises(monkeypatch, bad_value):
    with pytest.raises(ImproperlyConfigured):
        _reload_settings(monkeypatch, {"DJANGO_DEBUG": "true", "DJANGO_DB_CONN_MAX_AGE": bad_value})


@pytest.mark.parametrize("bad_value", ["-5", "invalid"])
def test_invalid_prepare_threshold_raises(monkeypatch, bad_value):
    with pytest.raises(ImproperlyConfigured):
        _reload_settings(
            monkeypatch, {"DJANGO_DEBUG": "true", "DJANGO_DB_PREPARE_THRESHOLD": bad_value}
        )
