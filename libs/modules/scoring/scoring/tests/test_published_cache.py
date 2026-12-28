from __future__ import annotations

from typing import Any

from scoring.services.published_cache import PublishedProjectionCache


class MemoryCache:
    def __init__(self):
        self.values: dict[str, Any] = {}

    def get(self, key, default=None):
        return self.values.get(key, default)

    def add(self, key, value, timeout=None):
        if key in self.values:
            return False
        self.values[key] = value
        return True

    def set(self, key, value, timeout=None):
        self.values[key] = value

    def delete(self, key):
        self.values.pop(key, None)


class OutageCache(MemoryCache):
    def get(self, key, default=None):
        return default

    def add(self, key, value, timeout=None):
        return False

    def set(self, key, value, timeout=None):
        return None

    def delete(self, key):
        return False


def test_published_projection_cache_reuses_a_warm_immutable_projection():
    backend = MemoryCache()
    projection_cache = PublishedProjectionCache(backend=backend)
    calls = 0

    def load():
        nonlocal calls
        calls += 1
        return {"items": [{"code": "PO1", "value": 85.0}]}

    key = projection_cache.key("student-profile", "publication-1", "student-1")
    expected = {"items": [{"code": "PO1", "value": 85.0}]}
    assert projection_cache.get_or_set(key, load) == expected
    assert projection_cache.get_or_set(key, load) == expected
    assert calls == 1


def test_published_projection_cache_key_is_versioned_and_scoped():
    assert PublishedProjectionCache.key("cohort", "publication-1", 1, "hash-a") != (
        PublishedProjectionCache.key("cohort", "publication-1", 2, "hash-a")
    )
    assert PublishedProjectionCache.key("student-profile", "publication-1", "student-1") != (
        PublishedProjectionCache.key("student-profile", "publication-1", "student-2")
    )


def test_malformed_entry_is_discarded_and_recomputed():
    backend = MemoryCache()
    projection_cache = PublishedProjectionCache(backend=backend)
    key = projection_cache.key("student-profile", "publication-1", "student-1")
    backend.set(key, {"unexpected": True})

    assert projection_cache.get_or_set(
        key, lambda: [{"value": 85.0}], is_valid=lambda value: isinstance(value, list)
    )
    assert backend.get(key) == [{"value": 85.0}]


def test_lock_contention_has_a_bounded_origin_fallback():
    backend = MemoryCache()
    projection_cache = PublishedProjectionCache(backend=backend)
    projection_cache.lock_wait = 0.001
    key = projection_cache.key("cohort", "publication-1")
    backend.add(f"{key}:lock", "another-worker", timeout=5)

    assert projection_cache.get_or_set(key, lambda: {"outcomes": []}) == {"outcomes": []}


def test_cache_outage_falls_back_to_the_origin():
    projection_cache = PublishedProjectionCache(backend=OutageCache())
    projection_cache.lock_wait = 0.001

    assert projection_cache.get_or_set("published:v1:cohort:1", lambda: {"outcomes": []}) == {
        "outcomes": []
    }
