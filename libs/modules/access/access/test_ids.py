"""Unit tests for the RFC 9562 UUIDv7 generator."""

from __future__ import annotations

import itertools
import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import models
from rest_framework import serializers

from access import ids as ids_module
from access.ids import _uuid7_fallback, uuid7


@pytest.mark.parametrize("generator", [uuid7, _uuid7_fallback], ids=["uuid7", "fallback"])
def test_uuid7_version_and_rfc9562_variant(generator):
    u = generator()
    assert isinstance(u, uuid.UUID)
    assert u.version == 7
    assert u.variant == uuid.RFC_4122
    # Verify version nibble (bits 48..51 == 0111) and variant bits (bits 64..65 == 10)
    assert (u.int >> 76) & 0xF == 0x7
    assert (u.int >> 62) & 0x3 == 0x2


@pytest.mark.parametrize("generator", [uuid7, _uuid7_fallback], ids=["uuid7", "fallback"])
def test_uuid7_encodes_current_unix_timestamp_ms(generator):
    before_ms = time.time_ns() // 1_000_000
    u = generator()
    after_ms = time.time_ns() // 1_000_000
    embedded_ms = u.int >> 80
    # Allow small drift if monotonic counter overflow advanced logical clock in earlier tests
    assert embedded_ms >= before_ms - 5
    assert embedded_ms <= after_ms + 5000


@pytest.mark.parametrize("generator", [uuid7, _uuid7_fallback], ids=["uuid7", "fallback"])
def test_uuid7_strictly_monotonic_and_lexicographically_sortable(generator):
    count = 5000
    generated = [generator() for _ in range(count)]

    # Distinct and strictly increasing as UUID ints and canonical hyphenated strings
    assert len(set(generated)) == count
    for prev, curr in itertools.pairwise(generated):
        assert prev < curr
        assert str(prev) < str(curr)


def test_uuid7_fallback_handles_clock_rollback_and_counter_overflow(monkeypatch):
    # Reset fallback state cleanly and restore after test
    monkeypatch.setattr(ids_module, "_last_ms", 1_800_000_000_000)
    monkeypatch.setattr(ids_module, "_last_counter", ids_module._COUNTER_MAX - 1)
    # Simulate clock moving backward by 10 seconds
    monkeypatch.setattr(ids_module.time, "time_ns", lambda: 1_799_999_990_000 * 1_000_000)

    u1 = _uuid7_fallback()
    u2 = _uuid7_fallback()

    assert u1.version == 7
    assert u2.version == 7
    assert u1 < u2
    assert (u1.int >> 80) == 1_800_000_000_000
    # Counter overflowed _COUNTER_MAX -> logical timestamp advanced by 1 ms
    assert (u2.int >> 80) == 1_800_000_000_001


@pytest.mark.parametrize("generator", [uuid7, _uuid7_fallback], ids=["uuid7", "fallback"])
def test_uuid7_thread_safety_and_per_thread_monotonicity(generator):
    num_threads = 8
    per_thread = 1000
    barrier = threading.Barrier(num_threads)

    def worker() -> list[uuid.UUID]:
        barrier.wait()
        return [generator() for _ in range(per_thread)]

    with ThreadPoolExecutor(max_workers=num_threads) as pool:
        futures = [pool.submit(worker) for _ in range(num_threads)]
        batches = [f.result() for f in futures]

    all_ids: list[uuid.UUID] = []
    for batch in batches:
        for prev, curr in itertools.pairwise(batch):
            assert prev < curr
        all_ids.extend(batch)

    assert len(set(all_ids)) == num_threads * per_thread


def test_uuid7_django_drf_and_json_compatibility():
    u = uuid7()

    # Standard JSON serialization via string
    encoded = json.dumps({"id": str(u)})
    assert json.loads(encoded)["id"] == str(u)

    # Django UUIDField round-trip
    field = models.UUIDField(primary_key=True, default=uuid7, editable=False)
    assert field.to_python(u) == u
    assert field.to_python(str(u)) == u

    # DRF UUIDField round-trip
    drf_field = serializers.UUIDField()
    rep = drf_field.to_representation(u)
    assert rep == str(u)
    assert drf_field.to_internal_value(rep) == u


def test_uuid7_fallback_buffers_csprng_syscalls(monkeypatch):
    """Performance guard: _uuid7_fallback() must buffer os.urandom bytes, not syscall per UUID."""
    real_urandom = ids_module.os.urandom
    urandom_calls = 0

    def counting_urandom(n: int) -> bytes:
        nonlocal urandom_calls
        urandom_calls += 1
        return real_urandom(n)

    monkeypatch.setattr(ids_module, "_rand_buf", b"")
    monkeypatch.setattr(ids_module, "_rand_pos", 0)
    monkeypatch.setattr(ids_module.os, "urandom", counting_urandom)

    generated = [_uuid7_fallback() for _ in range(1000)]
    assert len(set(generated)) == 1000
    for prev, curr in itertools.pairwise(generated):
        assert prev < curr
    assert urandom_calls <= 3, (
        f"Expected buffered os.urandom (<=3 calls for 1000 UUIDs), got {urandom_calls}"
    )
