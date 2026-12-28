"""Bounded cache-aside helpers for immutable, already-authorized projections."""

from __future__ import annotations

import time
import uuid
from collections.abc import Callable
from typing import Any

from config.cache import add_ttl_jitter
from django.conf import settings
from django.core.cache import cache

_MISSING = object()


class PublishedProjectionCache:
    """Cache immutable publication projections without making cache authoritative.

    The lock is deliberately best-effort. A cache outage, lock timeout, or malformed
    entry falls through to the PostgreSQL loader; it can make a request slower but
    must not change its result or availability.
    """

    schema_version = "v1"

    def __init__(self, *, backend=cache):
        self.backend = backend
        self.timeout = int(getattr(settings, "PUBLISHED_CACHE_TIMEOUT", 300))
        self.lock_timeout = int(getattr(settings, "PUBLISHED_CACHE_LOCK_TIMEOUT", 5))
        self.lock_wait = float(getattr(settings, "PUBLISHED_CACHE_LOCK_WAIT", 0.25))
        self.poll_interval = float(getattr(settings, "PUBLISHED_CACHE_LOCK_POLL", 0.02))

    @classmethod
    def key(cls, kind: str, *parts: object) -> str:
        return ":".join(("published", cls.schema_version, kind, *(str(part) for part in parts)))

    def get_or_set(
        self,
        key: str,
        loader: Callable[[], Any],
        *,
        is_valid: Callable[[Any], bool] | None = None,
    ) -> Any:
        def read_valid():
            value = self.backend.get(key, _MISSING)
            if value is _MISSING or is_valid is None or is_valid(value):
                return value
            self.backend.delete(key)
            return _MISSING

        value = read_valid()
        if value is not _MISSING:
            return value

        lock_key = f"{key}:lock"
        token = uuid.uuid4().hex
        if self.backend.add(lock_key, token, timeout=self.lock_timeout):
            value = read_valid()
            if value is _MISSING:
                value = loader()
                self.backend.set(key, value, timeout=add_ttl_jitter(self.timeout))
            # The lease owns cleanup. An unconditional delete here could remove
            # a newer worker's lock after this lease expires.
            return value

        deadline = time.monotonic() + self.lock_wait
        while time.monotonic() < deadline:
            time.sleep(self.poll_interval)
            value = read_valid()
            if value is not _MISSING:
                return value

        # Another worker may be slow or the cache may be unavailable. PostgreSQL
        # remains the safe fallback; do not wait indefinitely on an ephemeral lock.
        return loader()
