"""Opt-in OpenTelemetry tracing, structured JSON logging, and Pyroscope profiling bootstrap.

Both OpenTelemetry (`OTEL_ENABLED=true`) and Grafana Pyroscope (`PYROSCOPE_ENABLED=true`)
are strictly disabled by default so normal development, unit tests, and deployments without
a collector incur zero startup errors or runtime overhead.
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any

from access.audit import SensitiveDataRedactionFilter, redact_sensitive_text

logger = logging.getLogger(__name__)

_TRUTHY = {"1", "true", "yes", "on"}
_otel_initialized = False
_pyroscope_initialized = False
_tracer_provider: Any = None


def _env_flag(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in _TRUTHY


def is_otel_enabled() -> bool:
    """Return True when OpenTelemetry instrumentation is explicitly enabled."""
    return _env_flag("OTEL_ENABLED", False)


def is_pyroscope_enabled() -> bool:
    """Return True when Grafana Pyroscope continuous profiling is explicitly enabled."""
    return _env_flag("PYROSCOPE_ENABLED", False)


def current_trace_ids() -> tuple[str | None, str | None]:
    """Return (trace_id, span_id) hex strings for the active OTel span, if any."""
    if not is_otel_enabled():
        return None, None
    try:
        from opentelemetry import trace
    except ImportError:
        return None, None

    span = trace.get_current_span()
    if span is None:
        return None, None
    ctx = span.get_span_context()
    if ctx is None or not ctx.is_valid:
        return None, None
    return f"{ctx.trace_id:032x}", f"{ctx.span_id:016x}"


class JsonTraceFormatter(logging.Formatter):
    """Structured JSON log formatter with OpenTelemetry trace_id/span_id correlation."""

    def __init__(self, service_name: str | None = None) -> None:
        super().__init__()
        self.service_name = service_name or os.getenv("OTEL_SERVICE_NAME", "outcometrik-api")

    def format(self, record: logging.LogRecord) -> str:
        trace_id, span_id = current_trace_ids()
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "service": self.service_name,
            "message": redact_sensitive_text(record.getMessage()),
            "trace_id": trace_id or getattr(record, "otelTraceID", None),
            "span_id": span_id or getattr(record, "otelSpanID", None),
        }
        if record.exc_info:
            payload["exception"] = redact_sensitive_text(self.formatException(record.exc_info))
        return json.dumps(payload, default=str)


def _configure_json_logging(service_name: str) -> None:
    """Attach JsonTraceFormatter and secret redaction filter to root logger handlers."""
    formatter = JsonTraceFormatter(service_name=service_name)
    redaction_filter = SensitiveDataRedactionFilter()
    root = logging.getLogger()
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(formatter)
        handler.addFilter(redaction_filter)
        root.addHandler(handler)
        return
    for handler in root.handlers:
        handler.setFormatter(formatter)
        if not any(isinstance(f, SensitiveDataRedactionFilter) for f in handler.filters):
            handler.addFilter(redaction_filter)


def _otlp_traces_endpoint(base_endpoint: str) -> str:
    cleaned = base_endpoint.rstrip("/")
    if cleaned.endswith("/v1/traces"):
        return cleaned
    return f"{cleaned}/v1/traces"


def configure_telemetry(
    *,
    span_exporter: Any = None,
    instrument_libraries: bool = True,
    configure_logging: bool = True,
) -> bool:
    """Initialize OpenTelemetry tracing and correlated JSON logging if OTEL_ENABLED=true.

    Returns True if telemetry was initialized (or already active), False when disabled
    or when optional OpenTelemetry packages are not installed.
    """
    global _otel_initialized, _tracer_provider

    if not is_otel_enabled():
        return False
    if _otel_initialized:
        return True

    try:
        from opentelemetry import trace
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor, SimpleSpanProcessor
    except ImportError:
        logger.warning(
            "OTEL_ENABLED=true but opentelemetry-sdk is not installed; skipping telemetry setup."
        )
        return False

    service_name = os.getenv("OTEL_SERVICE_NAME", "outcometrik-api")
    environment = os.getenv("OTEL_ENVIRONMENT", "development")
    resource = Resource.create(
        {
            "service.name": service_name,
            "service.namespace": "outcometrik",
            "deployment.environment": environment,
        }
    )

    provider = TracerProvider(resource=resource)
    if span_exporter is not None:
        provider.add_span_processor(SimpleSpanProcessor(span_exporter))
    else:
        try:
            from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

            endpoint = _otlp_traces_endpoint(
                os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4318")
            )
            provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint)))
        except ImportError:
            logger.warning(
                "OTEL_ENABLED=true but opentelemetry-exporter-otlp-proto-http is not installed; "
                "spans will not be exported."
            )

    trace.set_tracer_provider(provider)
    _tracer_provider = provider

    if instrument_libraries:
        _instrument_django()
        _instrument_psycopg()
        _instrument_celery()
        _instrument_logging()

    if configure_logging:
        _configure_json_logging(service_name=service_name)

    _otel_initialized = True
    return True


def _instrument_django() -> None:
    try:
        from opentelemetry.instrumentation.django import DjangoInstrumentor

        instrumentor = DjangoInstrumentor()
        if not instrumentor.is_instrumented_by_opentelemetry:
            instrumentor.instrument()
    except Exception:
        logger.debug("Django auto-instrumentation skipped.", exc_info=True)


def _instrument_psycopg() -> None:
    try:
        from opentelemetry.instrumentation.psycopg import PsycopgInstrumentor

        instrumentor = PsycopgInstrumentor()
        if not instrumentor.is_instrumented_by_opentelemetry:
            instrumentor.instrument()
    except Exception:
        logger.debug("Psycopg auto-instrumentation skipped.", exc_info=True)


def _instrument_celery() -> None:
    try:
        from opentelemetry.instrumentation.celery import CeleryInstrumentor

        instrumentor = CeleryInstrumentor()
        if not instrumentor.is_instrumented_by_opentelemetry:
            instrumentor.instrument()
    except Exception:
        logger.debug("Celery auto-instrumentation skipped.", exc_info=True)


def _instrument_logging() -> None:
    try:
        from opentelemetry.instrumentation.logging import LoggingInstrumentor

        instrumentor = LoggingInstrumentor()
        if not instrumentor.is_instrumented_by_opentelemetry:
            instrumentor.instrument(set_logging_format=False)
    except Exception:
        logger.debug("Logging auto-instrumentation skipped.", exc_info=True)


def configure_pyroscope() -> bool:
    """Initialize Grafana Pyroscope continuous profiling if PYROSCOPE_ENABLED=true.

    Returns True when configured, False when disabled or when `pyroscope-io` is unavailable.
    """
    global _pyroscope_initialized

    if not is_pyroscope_enabled():
        return False
    if _pyroscope_initialized:
        return True

    try:
        import pyroscope  # type: ignore[import-not-found]
    except ImportError:
        logger.warning(
            "PYROSCOPE_ENABLED=true but pyroscope-io is not installed; skipping profiling setup."
        )
        return False

    application_name = os.getenv(
        "PYROSCOPE_APPLICATION_NAME",
        os.getenv("OTEL_SERVICE_NAME", "outcometrik-api"),
    )
    server_address = os.getenv("PYROSCOPE_SERVER_ADDRESS", "http://pyroscope:4040")
    environment = os.getenv("OTEL_ENVIRONMENT", "development")

    pyroscope.configure(
        application_name=application_name,
        server_address=server_address,
        tags={"env": environment},
    )
    _pyroscope_initialized = True
    return True


@contextmanager
def traced_span(
    name: str,
    attributes: dict[str, Any] | None = None,
) -> Iterator[Any]:
    """Emit a lightweight OpenTelemetry span when OTEL_ENABLED=true; no-op otherwise.

    Callers MUST only pass non-PII attributes (identifiers, counts, scope kinds, formats).
    """
    if not is_otel_enabled():
        yield None
        return

    try:
        from opentelemetry import trace
    except ImportError:
        yield None
        return

    tracer = trace.get_tracer("outcometrik")
    with tracer.start_as_current_span(name) as span:
        if attributes:
            for key, value in attributes.items():
                if value is not None:
                    span.set_attribute(key, value)
        yield span


def reset_telemetry_for_tests() -> None:
    """Reset module state between unit tests."""
    global _otel_initialized, _pyroscope_initialized, _tracer_provider
    if _tracer_provider is not None:
        try:
            _tracer_provider.shutdown()
        except Exception:
            logger.debug("Ignoring TracerProvider shutdown error during test reset.", exc_info=True)
    _otel_initialized = False
    _pyroscope_initialized = False
    _tracer_provider = None
