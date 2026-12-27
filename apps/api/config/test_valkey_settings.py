"""Unit tests for Valkey broker/cache settings and fail-open cache behavior."""

from __future__ import annotations

import importlib
import sys
from unittest.mock import patch

import pytest
from django.core.exceptions import ImproperlyConfigured
from redis.exceptions import ConnectionError as RedisConnectionError
from redis.exceptions import TimeoutError as RedisTimeoutError

from config.cache import FailOpenValkeyCache, add_ttl_jitter


def _reload_settings(monkeypatch, env_updates: dict[str, str | None]):
    for key in (
        "CELERY_BROKER_URL",
        "CELERY_RESULT_BACKEND",
        "DJANGO_CACHE_URL",
        "DJANGO_CACHE_KEY_PREFIX",
        "DJANGO_CACHE_DEFAULT_TIMEOUT",
        "DJANGO_CACHE_SOCKET_CONNECT_TIMEOUT",
        "DJANGO_CACHE_SOCKET_TIMEOUT",
        "DJANGO_CACHE_MAX_CONNECTIONS",
    ):
        monkeypatch.delenv(key, raising=False)
    for key, val in env_updates.items():
        if val is not None:
            monkeypatch.setenv(key, val)

    if "config.settings" in sys.modules:
        return importlib.reload(sys.modules["config.settings"])
    return importlib.import_module("config.settings")


@pytest.fixture(autouse=True)
def _restore_settings_module(monkeypatch):
    yield
    monkeypatch.undo()
    if "config.settings" in sys.modules:
        importlib.reload(sys.modules["config.settings"])


def test_default_valkey_broker_and_local_cache_fallback(monkeypatch):
    mod = _reload_settings(monkeypatch, {"DJANGO_DEBUG": "true"})
    assert mod.CELERY_BROKER_URL == "redis://valkey:6379/0"
    assert mod.CELERY_RESULT_BACKEND == "redis://valkey:6379/1"
    cache_cfg = mod.CACHES["default"]
    assert cache_cfg["BACKEND"] == "django.core.cache.backends.locmem.LocMemCache"
    assert cache_cfg["KEY_PREFIX"] == "outcometrik"
    assert cache_cfg["TIMEOUT"] == 300


def test_valkey_cache_url_configures_fail_open_backend(monkeypatch):
    mod = _reload_settings(
        monkeypatch,
        {
            "DJANGO_DEBUG": "true",
            "DJANGO_CACHE_URL": "rediss://valkey-cache.internal:6379/0",
            "DJANGO_CACHE_KEY_PREFIX": "otk-prod",
            "DJANGO_CACHE_DEFAULT_TIMEOUT": "600",
            "DJANGO_CACHE_SOCKET_CONNECT_TIMEOUT": "0.5",
            "DJANGO_CACHE_SOCKET_TIMEOUT": "0.75",
            "DJANGO_CACHE_MAX_CONNECTIONS": "64",
        },
    )
    cache_cfg = mod.CACHES["default"]
    assert cache_cfg["BACKEND"] == "config.cache.FailOpenValkeyCache"
    assert cache_cfg["LOCATION"] == "rediss://valkey-cache.internal:6379/0"
    assert cache_cfg["KEY_PREFIX"] == "otk-prod"
    assert cache_cfg["TIMEOUT"] == 600
    assert cache_cfg["OPTIONS"]["socket_connect_timeout"] == 0.5
    assert cache_cfg["OPTIONS"]["socket_timeout"] == 0.75
    assert cache_cfg["OPTIONS"]["retry_on_timeout"] is False
    assert cache_cfg["OPTIONS"]["max_connections"] == 64


@pytest.mark.parametrize(
    ("env_key", "bad_value"),
    [
        ("DJANGO_CACHE_URL", "http://valkey-cache:6379/0"),
        ("DJANGO_CACHE_DEFAULT_TIMEOUT", "0"),
        ("DJANGO_CACHE_DEFAULT_TIMEOUT", "abc"),
        ("DJANGO_CACHE_SOCKET_TIMEOUT", "-1.0"),
        ("DJANGO_CACHE_MAX_CONNECTIONS", "0"),
    ],
)
def test_invalid_valkey_cache_env_raises(monkeypatch, env_key, bad_value):
    env = {"DJANGO_DEBUG": "true", "DJANGO_CACHE_URL": "redis://valkey-cache:6379/0"}
    env[env_key] = bad_value
    with pytest.raises(ImproperlyConfigured):
        _reload_settings(monkeypatch, env)


@pytest.mark.parametrize(
    "exc",
    [
        RedisConnectionError("valkey unreachable"),
        RedisTimeoutError("valkey read timed out"),
        OSError("network down"),
    ],
)
def test_fail_open_valkey_cache_degrades_gracefully(exc):
    cache = FailOpenValkeyCache("redis://127.0.0.1:6399/0", {"TIMEOUT": 60})
    with (
        patch("django.core.cache.backends.redis.RedisCache.get", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.set", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.add", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.delete", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.get_many", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.set_many", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.delete_many", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.has_key", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.touch", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.incr", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.decr", side_effect=exc),
        patch("django.core.cache.backends.redis.RedisCache.clear", side_effect=exc),
    ):
        assert cache.get("k", default="fallback") == "fallback"
        assert cache.set("k", "v") is None
        assert cache.add("k", "v") is False
        assert cache.delete("k") is False
        assert cache.get_many(["k1", "k2"]) == {}
        assert cache.set_many({"k1": 1, "k2": 2}) == ["k1", "k2"]
        assert cache.delete_many(["k1", "k2"]) is None
        assert cache.has_key("k") is False
        assert cache.touch("k", 30) is False
        assert cache.incr("k") is None
        assert cache.decr("k") is None
        assert cache.clear() is None


def test_add_ttl_jitter_stays_within_bounds():
    for _ in range(50):
        jittered = add_ttl_jitter(300, jitter_ratio=0.1)
        assert 270 <= jittered <= 330
    assert add_ttl_jitter(0) == 0
