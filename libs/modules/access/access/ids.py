"""RFC 9562 UUIDv7 primary-key generator (Python 3.13 and 3.14+ compatible).

Produces standard :class:`uuid.UUID` instances ordered by Unix epoch milliseconds
with a monotonic sub-millisecond counter (RFC 9562 Section 6.2 Method 1) so
PostgreSQL B-tree primary-key indexes receive sequential right-edge inserts.
"""

from __future__ import annotations

import os
import threading
import time
import uuid

_LOCK = threading.Lock()
_STDLIB_UUID7 = getattr(uuid, "uuid7", None)

# RFC 9562 §6.2 Method 1 state for the Python 3.13 fallback:
# 42-bit monotonic counter (MSB seeded to 0 so at least 2^41 increments fit in one ms)
# plus a 32-bit random tail.
_COUNTER_MAX = 0x3FF_FFFF_FFFF
_COUNTER_INIT_MASK = 0x1FF_FFFF_FFFF
_VERSION_7_FLAGS = (0x7 << 76) | (0x2 << 62)

_last_ms: int = -1
_last_counter: int = 0
_RAND_CHUNK = 4096
_rand_buf: bytes = b""
_rand_pos: int = 0


def _next_random_bytes(size: int) -> bytes:
    """Return *size* CSPRNG bytes from a lock-protected os.urandom buffer."""
    global _rand_buf, _rand_pos
    end = _rand_pos + size
    if end > len(_rand_buf):
        _rand_buf = os.urandom(_RAND_CHUNK)
        _rand_pos = 0
        end = size
    chunk = _rand_buf[_rand_pos:end]
    _rand_pos = end
    return chunk


def _seed_counter_and_tail() -> tuple[int, int]:
    """Return a fresh (42-bit counter with MSB=0, 32-bit random tail)."""
    rand_bytes = _next_random_bytes(10)
    counter = int.from_bytes(rand_bytes[:6], "big") & _COUNTER_INIT_MASK
    tail = int.from_bytes(rand_bytes[6:], "big")
    return counter, tail


def _uuid7_fallback() -> uuid.UUID:
    """Thread-safe, strictly monotonic RFC 9562 UUIDv7 generator for Python 3.13."""
    global _last_ms, _last_counter

    with _LOCK:
        ts_ms = time.time_ns() // 1_000_000
        if ts_ms > _last_ms:
            counter, tail = _seed_counter_and_tail()
        else:
            ts_ms = max(ts_ms, _last_ms)
            counter = _last_counter + 1
            if counter > _COUNTER_MAX:
                ts_ms += 1
                counter, tail = _seed_counter_and_tail()
            else:
                tail = int.from_bytes(_next_random_bytes(4), "big")

        _last_ms = ts_ms
        _last_counter = counter

    unix_ts_ms = ts_ms & 0xFFFF_FFFF_FFFF
    counter_hi = (counter >> 30) & 0x0FFF
    counter_lo = counter & 0x3FFF_FFFF

    value = (
        (unix_ts_ms << 80)
        | (counter_hi << 64)
        | (counter_lo << 32)
        | (tail & 0xFFFF_FFFF)
        | _VERSION_7_FLAGS
    )
    return uuid.UUID(int=value)


def uuid7() -> uuid.UUID:
    """Return a thread-safe, strictly monotonic RFC 9562 UUIDv7 instance.

    Uses :func:`uuid.uuid7` on Python 3.14+ under a lock (to preserve strict
    cross-thread monotonicity) and falls back to the pure-Python RFC 9562
    Method 1 implementation on Python 3.13.
    """
    if _STDLIB_UUID7 is not None:
        with _LOCK:
            return _STDLIB_UUID7()
    return _uuid7_fallback()
