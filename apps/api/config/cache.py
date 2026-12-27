"""Fail-open Valkey cache backend (RESP wire-compatible via Django's RedisCache).

Degrades cleanly to cache-miss / no-op semantics on Valkey connection, timeout,
or protocol errors so an ephemeral cache outage never breaks API availability.
"""

from __future__ import annotations

import logging
import random
from typing import Any

from django.core.cache.backends.base import DEFAULT_TIMEOUT
from django.core.cache.backends.redis import RedisCache
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)

_FAIL_OPEN_ERRORS = (RedisError, OSError)


def add_ttl_jitter(timeout: int, *, jitter_ratio: float = 0.1) -> int:
    """Return a positive TTL jittered by +-jitter_ratio to prevent synchronized expiry."""
    if timeout <= 0:
        return timeout
    spread = max(1, round(timeout * jitter_ratio))
    low = max(1, timeout - spread)
    high = timeout + spread
    return random.randint(low, high)


class FailOpenValkeyCache(RedisCache):
    """Django RedisCache subclass that fails open on Valkey/network faults."""

    def _log_degraded(self, operation: str, exc: Exception) -> None:
        logger.warning(
            "Valkey cache %s failed open (%s: %s); falling back to origin.",
            operation,
            type(exc).__name__,
            exc,
        )

    def get(self, key: str, default: Any = None, version: int | None = None) -> Any:
        try:
            return super().get(key, default=default, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("get", exc)
            return default

    def set(
        self,
        key: str,
        value: Any,
        timeout: Any = DEFAULT_TIMEOUT,
        version: int | None = None,
    ) -> None:
        try:
            super().set(key, value, timeout=timeout, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("set", exc)

    def add(
        self,
        key: str,
        value: Any,
        timeout: Any = DEFAULT_TIMEOUT,
        version: int | None = None,
    ) -> bool:
        try:
            return super().add(key, value, timeout=timeout, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("add", exc)
            return False

    def delete(self, key: str, version: int | None = None) -> bool:
        try:
            return super().delete(key, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("delete", exc)
            return False

    def get_many(self, keys: Any, version: int | None = None) -> dict[str, Any]:
        try:
            return super().get_many(keys, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("get_many", exc)
            return {}

    def set_many(
        self,
        data: dict[str, Any],
        timeout: Any = DEFAULT_TIMEOUT,
        version: int | None = None,
    ) -> list[str]:
        try:
            return super().set_many(data, timeout=timeout, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("set_many", exc)
            return list(data.keys())

    def delete_many(self, keys: Any, version: int | None = None) -> None:
        try:
            super().delete_many(keys, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("delete_many", exc)

    def has_key(self, key: str, version: int | None = None) -> bool:
        try:
            return super().has_key(key, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("has_key", exc)
            return False

    def touch(
        self,
        key: str,
        timeout: Any = DEFAULT_TIMEOUT,
        version: int | None = None,
    ) -> bool:
        try:
            return super().touch(key, timeout=timeout, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("touch", exc)
            return False

    def incr(self, key: str, delta: int = 1, version: int | None = None) -> int | None:
        try:
            return super().incr(key, delta=delta, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("incr", exc)
            return None

    def decr(self, key: str, delta: int = 1, version: int | None = None) -> int | None:
        try:
            return super().decr(key, delta=delta, version=version)
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("decr", exc)
            return None

    def clear(self) -> None:
        try:
            super().clear()
        except _FAIL_OPEN_ERRORS as exc:
            self._log_degraded("clear", exc)
