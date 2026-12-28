"""Tests for the explicit Celery queue and Valkey transport contract."""

from __future__ import annotations

from config.celery import app


def test_queue_topology_is_explicit_and_does_not_create_unknown_queues():
    queues = {queue.name: queue for queue in app.conf.task_queues}

    assert set(queues) == {"default", "scoring", "imports", "reports", "maintenance"}
    assert app.conf.task_default_queue == "default"
    assert app.conf.task_create_missing_queues is False
    assert all(queue.durable for queue in queues.values())
    assert all(queue.exchange.name == "outcometrik" for queue in queues.values())
    assert all(queue.routing_key == queue.name for queue in queues.values())


def test_task_routes_reserve_domain_queues_without_registering_tasks():
    assert app.conf.task_routes == {
        "scoring.tasks.*": {"queue": "scoring", "routing_key": "scoring"},
        "imports.tasks.*": {"queue": "imports", "routing_key": "imports"},
        "gradebook.tasks.*": {"queue": "imports", "routing_key": "imports"},
        "reports.tasks.*": {"queue": "reports", "routing_key": "reports"},
        "maintenance.tasks.*": {"queue": "maintenance", "routing_key": "maintenance"},
    }
    assert not app.tasks.get("scoring.tasks.run")


def test_transport_serialization_prefixes_and_visibility_policy_are_explicit():
    assert app.conf.task_serializer == "json"
    assert app.conf.result_serializer == "json"
    assert app.conf.accept_content == ("json",)
    assert app.conf.task_protocol == 2
    assert app.conf.result_expires == 86400
    assert app.conf.broker_transport_options["visibility_timeout"] == 7200
    assert app.conf.broker_transport_options["global_keyprefix"] == "outcometrik:broker:"
    assert app.conf.result_backend_transport_options["visibility_timeout"] == 7200
    assert app.conf.result_backend_transport_options["global_keyprefix"] == "outcometrik:result:"


def test_worker_defaults_bound_prefetch_retries_and_execution_time():
    assert app.conf.worker_prefetch_multiplier == 1
    assert app.conf.task_acks_late is True
    assert app.conf.task_reject_on_worker_lost is True
    assert app.conf.task_default_retry_delay == 30
    assert app.conf.task_max_retries == 5
    assert app.conf.task_soft_time_limit == 1800
    assert app.conf.task_time_limit == 2100
    assert app.Task.default_retry_delay == 30
    assert app.Task.max_retries == 5
