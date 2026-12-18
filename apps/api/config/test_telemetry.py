"""Unit tests for opt-in OpenTelemetry tracing, JSON log correlation, and Pyroscope bootstrap."""

from __future__ import annotations

import json
import logging
import sys
import types
from unittest.mock import MagicMock

import pytest
from access.policy import AuthorizationService
from opentelemetry import trace
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from config import telemetry


@pytest.fixture(autouse=True)
def _reset_otel_state():
    """Ensure each test starts and ends with clean telemetry and OTel provider state."""
    telemetry.reset_telemetry_for_tests()
    prev_provider = trace._TRACER_PROVIDER
    prev_done = trace._TRACER_PROVIDER_SET_ONCE._done
    trace._TRACER_PROVIDER = None
    trace._TRACER_PROVIDER_SET_ONCE._done = False
    yield
    telemetry.reset_telemetry_for_tests()
    trace._TRACER_PROVIDER = prev_provider
    trace._TRACER_PROVIDER_SET_ONCE._done = prev_done


def test_otel_disabled_by_default_is_strict_noop(monkeypatch):
    monkeypatch.delenv("OTEL_ENABLED", raising=False)
    monkeypatch.delenv("PYROSCOPE_ENABLED", raising=False)

    assert telemetry.is_otel_enabled() is False
    assert telemetry.is_pyroscope_enabled() is False
    assert telemetry.configure_telemetry() is False
    assert telemetry.configure_pyroscope() is False

    with telemetry.traced_span("calc.run", {"calc.scope_kind": "offering"}) as span:
        assert span is None
        assert telemetry.current_trace_ids() == (None, None)


def test_otel_explicit_false_is_strict_noop(monkeypatch):
    monkeypatch.setenv("OTEL_ENABLED", "false")
    monkeypatch.setenv("PYROSCOPE_ENABLED", "false")

    exporter = InMemorySpanExporter()
    assert telemetry.configure_telemetry(span_exporter=exporter) is False
    with telemetry.traced_span("reports.export", {"reports.format": "csv"}) as span:
        assert span is None
    assert len(exporter.get_finished_spans()) == 0


def test_otel_enabled_emits_custom_spans_with_in_memory_exporter(monkeypatch):
    monkeypatch.setenv("OTEL_ENABLED", "true")
    monkeypatch.setenv("OTEL_SERVICE_NAME", "outcometrik-api-test")

    exporter = InMemorySpanExporter()
    initialized = telemetry.configure_telemetry(
        span_exporter=exporter,
        instrument_libraries=False,
        configure_logging=False,
    )
    assert initialized is True

    with telemetry.traced_span(
        "calc.run", {"calc.scope_kind": "offering", "calc.score_rows": 42}
    ) as span:
        assert span is not None
        trace_id, span_id = telemetry.current_trace_ids()
        assert trace_id is not None and len(trace_id) == 32
        assert span_id is not None and len(span_id) == 16

    with telemetry.traced_span("academic.publish", {"academic.audience": "student"}):
        pass

    with telemetry.traced_span("reports.export", {"reports.format": "pdf", "reports.rows": 120}):
        pass

    spans = exporter.get_finished_spans()
    names = [s.name for s in spans]
    assert names == ["calc.run", "academic.publish", "reports.export"]
    assert spans[0].attributes["calc.scope_kind"] == "offering"
    assert spans[0].attributes["calc.score_rows"] == 42
    assert spans[1].attributes["academic.audience"] == "student"
    assert spans[2].attributes["reports.format"] == "pdf"
    assert spans[2].attributes["reports.rows"] == 120


def test_authorization_service_emits_access_authorize_span(monkeypatch):
    monkeypatch.setenv("OTEL_ENABLED", "true")

    exporter = InMemorySpanExporter()
    assert (
        telemetry.configure_telemetry(
            span_exporter=exporter,
            instrument_libraries=False,
            configure_logging=False,
        )
        is True
    )

    auth = AuthorizationService()
    fake_scope = types.SimpleNamespace(pk="00000000-0000-0000-0000-000000000001")
    allowed = auth.allows(principal=None, capability="outcomes.view", scope=fake_scope)

    assert allowed is False
    spans = exporter.get_finished_spans()
    assert len(spans) == 1
    assert spans[0].name == "access.authorize"
    assert spans[0].attributes["access.capability"] == "outcomes.view"
    assert spans[0].attributes["access.scope_id"] == "00000000-0000-0000-0000-000000000001"
    assert spans[0].attributes["access.has_resource"] is False
    assert spans[0].attributes["access.allowed"] is False


def test_json_trace_formatter_correlates_active_span_ids(monkeypatch):
    monkeypatch.setenv("OTEL_ENABLED", "true")

    exporter = InMemorySpanExporter()
    assert (
        telemetry.configure_telemetry(
            span_exporter=exporter,
            instrument_libraries=False,
            configure_logging=False,
        )
        is True
    )

    formatter = telemetry.JsonTraceFormatter(service_name="outcometrik-api")
    record = logging.LogRecord(
        name="outcometrik.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="scoring finished for %s",
        args=("CSE321",),
        exc_info=None,
    )

    with telemetry.traced_span("calc.run"):
        expected_trace_id, expected_span_id = telemetry.current_trace_ids()
        formatted = formatter.format(record)

    payload = json.loads(formatted)
    assert payload["level"] == "INFO"
    assert payload["service"] == "outcometrik-api"
    assert payload["message"] == "scoring finished for CSE321"
    assert payload["trace_id"] == expected_trace_id
    assert payload["span_id"] == expected_span_id


def test_pyroscope_opt_in_bootstrap(monkeypatch):
    monkeypatch.setenv("PYROSCOPE_ENABLED", "true")
    monkeypatch.setenv("PYROSCOPE_SERVER_ADDRESS", "http://pyroscope:4040")
    monkeypatch.setenv("PYROSCOPE_APPLICATION_NAME", "outcometrik-api-perf")

    fake_pyroscope = types.ModuleType("pyroscope")
    fake_pyroscope.configure = MagicMock()
    monkeypatch.setitem(sys.modules, "pyroscope", fake_pyroscope)

    assert telemetry.configure_pyroscope() is True
    fake_pyroscope.configure.assert_called_once_with(
        application_name="outcometrik-api-perf",
        server_address="http://pyroscope:4040",
        tags={"env": "development"},
    )
    # Second call is idempotent.
    assert telemetry.configure_pyroscope() is True
    assert fake_pyroscope.configure.call_count == 1
