import os
from decimal import Decimal
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from kombu import Exchange, Queue
from psycopg.conninfo import conninfo_to_dict
from wireup.integration.django import WireupSettings

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


def parse_conn_max_age(name: str = "DJANGO_DB_CONN_MAX_AGE", default: int = 60) -> int | None:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    normalized = raw.strip().lower()
    if normalized in {"none", "null"}:
        return None
    try:
        value = int(normalized)
    except ValueError as exc:
        raise ImproperlyConfigured(
            f"{name} must be a non-negative integer or 'none', got {raw!r}"
        ) from exc
    if value < 0:
        raise ImproperlyConfigured(f"{name} must be >= 0, got {value}")
    return value


def parse_positive_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw.strip())
    except ValueError as exc:
        raise ImproperlyConfigured(f"{name} must be a positive integer, got {raw!r}") from exc
    if value <= 0:
        raise ImproperlyConfigured(f"{name} must be > 0, got {value}")
    return value


def parse_positive_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = float(raw.strip())
    except ValueError as exc:
        raise ImproperlyConfigured(f"{name} must be a positive number, got {raw!r}") from exc
    if value <= 0:
        raise ImproperlyConfigured(f"{name} must be > 0, got {value}")
    return value


def parse_prepare_threshold(name: str = "DJANGO_DB_PREPARE_THRESHOLD") -> tuple[bool, int | None]:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return (False, None)
    normalized = raw.strip().lower()
    if normalized in {"none", "null", "off", "false"}:
        return (True, None)
    try:
        value = int(normalized)
    except ValueError as exc:
        raise ImproperlyConfigured(
            f"{name} must be a non-negative integer or 'none', got {raw!r}"
        ) from exc
    if value < 0:
        raise ImproperlyConfigured(f"{name} must be >= 0, got {value}")
    return (True, value)


DEBUG = env_bool("DJANGO_DEBUG", True)
SECRET_KEY = os.getenv(
    "DJANGO_SECRET_KEY", "insecure-dev-secret-key-change-in-production" if DEBUG else ""
)
if not DEBUG and not SECRET_KEY:
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG=false")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")
render_hostname = os.getenv("RENDER_EXTERNAL_HOSTNAME")
if render_hostname and render_hostname not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(render_hostname)


INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "wireup.integration.django",
    "health",
    "access",
    "catalog.apps.CatalogConfig",
    "curriculum.apps.CurriculumConfig",
    "gradebook.apps.GradebookConfig",
    "scoring.apps.ScoringConfig",
    "academic",
    "reports",
    "jobs.apps.JobsConfig",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "wireup.integration.django.wireup_middleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

WIREUP = WireupSettings(
    injectables=[
        "config.config_service",
        "academic.interceptors",
        "access.policy",
        "catalog.services.structure",
        "catalog.services.programs",
        "catalog.services.offerings",
        "catalog.services.workspaces",
        "gradebook.services.enrollments",
        "curriculum.services.outcomes",
        "gradebook.services.grades",
        "gradebook.services.grade_import",
        "academic.services.workspaces",
        "academic.services.instructor_dashboard",
        "academic.services.coordinator_dashboard",
        "curriculum.services.syllabi",
        "gradebook.services.assessments",
        "scoring.services.calculations",
        "scoring.services.publications",
        "scoring.services.analytics",
        "gradebook.services.grade_import",
        "gradebook.services.roster_import",
        "academic.services.workspaces",
        "curriculum.services.policy_decisions",
        "jobs.services",
    ],
    auto_inject_views=False,
)

ROOT_URLCONF = "config.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]
WSGI_APPLICATION = "config.wsgi.application"

database_url = os.getenv("DATABASE_URL")
db_conn_max_age = parse_conn_max_age()
db_conn_health_checks = env_bool("DJANGO_DB_CONN_HEALTH_CHECKS", False)
db_disable_server_side_cursors = env_bool(
    "DJANGO_DB_DISABLE_SERVER_SIDE_CURSORS", bool(database_url)
)
has_prepare_threshold, db_prepare_threshold = parse_prepare_threshold()

if database_url:
    database_config = conninfo_to_dict(database_url)
    db_options: dict[str, object] = {
        key: value
        for key, value in database_config.items()
        if key not in {"dbname", "user", "password", "host", "port"}
    }
    if has_prepare_threshold:
        db_options["prepare_threshold"] = db_prepare_threshold
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": database_config.get("dbname", ""),
            "USER": database_config.get("user", ""),
            "PASSWORD": database_config.get("password", ""),
            "HOST": database_config.get("host", ""),
            "PORT": database_config.get("port", "5432"),
            "OPTIONS": db_options,
            "CONN_MAX_AGE": db_conn_max_age,
            "CONN_HEALTH_CHECKS": db_conn_health_checks,
            "DISABLE_SERVER_SIDE_CURSORS": db_disable_server_side_cursors,
        }
    }
else:
    db_options = {}
    if has_prepare_threshold:
        db_options["prepare_threshold"] = db_prepare_threshold
    DATABASES = {
        "default": {
            "ENGINE": os.getenv("DJANGO_DB_ENGINE", "django.db.backends.postgresql"),
            "NAME": os.getenv("POSTGRES_DB", "outcometrik"),
            "USER": os.getenv("POSTGRES_USER", "outcometrik"),
            "PASSWORD": os.getenv("POSTGRES_PASSWORD", ""),
            "HOST": os.getenv("POSTGRES_HOST", "localhost"),
            "PORT": os.getenv("POSTGRES_PORT", "5432"),
            "OPTIONS": db_options,
            "CONN_MAX_AGE": db_conn_max_age,
            "CONN_HEALTH_CHECKS": db_conn_health_checks,
            "DISABLE_SERVER_SIDE_CURSORS": db_disable_server_side_cursors,
        }
    }
if DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3":
    DATABASES["default"] = {
        "ENGINE": DATABASES["default"]["ENGINE"],
        "NAME": os.getenv("DJANGO_SQLITE_NAME", ":memory:"),
    }

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT", str(BASE_DIR / "media")))
MEDIA_URL = "/media/"
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "EXCEPTION_HANDLER": "academic.filters.academic_exception_handler",
}
# Celery and Django use the Redis protocol URL scheme for Valkey compatibility.
# The deployed service is Valkey; the client libraries still identify the RESP
# transport as Redis.
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", "redis://valkey:6379/0")
CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", "redis://valkey:6379/1")

# Keep the broker and result backend contracts explicit.  The broker's
# visibility timeout must exceed the hard task limit and the retry backoff
# window, otherwise a running task can be delivered a second time before it
# has a chance to acknowledge the original message.
CELERY_DEFAULT_EXCHANGE = "outcometrik"
CELERY_DEFAULT_QUEUE = "default"
CELERY_VISIBILITY_TIMEOUT = parse_positive_int("CELERY_VISIBILITY_TIMEOUT", 7200)
_CELERY_RESULT_EXPIRES = parse_positive_int("CELERY_RESULT_EXPIRES", 86400)
CELERY_BROKER_KEY_PREFIX = os.getenv("CELERY_BROKER_KEY_PREFIX", "outcometrik:broker:")
CELERY_RESULT_KEY_PREFIX = os.getenv("CELERY_RESULT_KEY_PREFIX", "outcometrik:result:")

CELERY_TASK_DEFAULT_QUEUE = CELERY_DEFAULT_QUEUE
CELERY_TASK_DEFAULT_EXCHANGE = CELERY_DEFAULT_EXCHANGE
CELERY_TASK_DEFAULT_EXCHANGE_TYPE = "direct"
CELERY_TASK_DEFAULT_ROUTING_KEY = CELERY_DEFAULT_QUEUE
CELERY_TASK_CREATE_MISSING_QUEUES = False
CELERY_TASK_QUEUES = tuple(
    Queue(
        queue_name,
        exchange=Exchange(CELERY_DEFAULT_EXCHANGE, type="direct", durable=True),
        routing_key=queue_name,
        durable=True,
    )
    for queue_name in ("default", "scoring", "imports", "reports", "maintenance")
)
CELERY_TASK_ROUTES = {
    "scoring.tasks.*": {"queue": "scoring", "routing_key": "scoring"},
    "imports.tasks.*": {"queue": "imports", "routing_key": "imports"},
    "gradebook.tasks.*": {"queue": "imports", "routing_key": "imports"},
    "reports.tasks.*": {"queue": "reports", "routing_key": "reports"},
    "maintenance.tasks.*": {"queue": "maintenance", "routing_key": "maintenance"},
}

CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ("json",)
CELERY_TASK_PROTOCOL = 2
CELERY_RESULT_EXPIRES = _CELERY_RESULT_EXPIRES
CELERY_BROKER_TRANSPORT_OPTIONS = {
    "visibility_timeout": CELERY_VISIBILITY_TIMEOUT,
    "global_keyprefix": CELERY_BROKER_KEY_PREFIX,
    "retry_policy": {
        "max_retries": 5,
        "interval_start": 0,
        "interval_step": 0.5,
        "interval_max": 5,
    },
}
CELERY_RESULT_BACKEND_TRANSPORT_OPTIONS = {
    "visibility_timeout": CELERY_VISIBILITY_TIMEOUT,
    "global_keyprefix": CELERY_RESULT_KEY_PREFIX,
    "retry_policy": {"timeout": 5.0, "max_retries": 5},
}
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BROKER_CONNECTION_MAX_RETRIES = 5
CELERY_BROKER_POOL_LIMIT = 10

# Conservative defaults for the first worker-backed jobs.  Individual tasks
# still own their retryable exception set and may tighten these limits.
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_SEND_SENT_EVENT = True
CELERY_TASK_DEFAULT_RETRY_DELAY = 30
CELERY_TASK_MAX_RETRIES = 5
CELERY_TASK_SOFT_TIME_LIMIT = 1800
CELERY_TASK_TIME_LIMIT = 2100
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_WORKER_SEND_TASK_EVENTS = True
CELERY_WORKER_ENABLE_REMOTE_CONTROL = True
CELERY_BEAT_SCHEDULE = {
    "jobs.relay-outbox": {
        "task": "jobs.relay_outbox",
        "schedule": 5.0,
    },
}

DJANGO_CACHE_URL = os.getenv("DJANGO_CACHE_URL", "").strip()
_CACHE_KEY_PREFIX = os.getenv("DJANGO_CACHE_KEY_PREFIX", "outcometrik")
_CACHE_DEFAULT_TIMEOUT = parse_positive_int("DJANGO_CACHE_DEFAULT_TIMEOUT", 300)
PUBLISHED_CACHE_TIMEOUT = parse_positive_int("PUBLISHED_CACHE_TIMEOUT", 300)
PUBLISHED_CACHE_LOCK_TIMEOUT = parse_positive_int("PUBLISHED_CACHE_LOCK_TIMEOUT", 5)
PUBLISHED_CACHE_LOCK_WAIT = parse_positive_float("PUBLISHED_CACHE_LOCK_WAIT", 0.25)
PUBLISHED_CACHE_LOCK_POLL = parse_positive_float("PUBLISHED_CACHE_LOCK_POLL", 0.02)
if DJANGO_CACHE_URL:
    if not DJANGO_CACHE_URL.startswith(("redis://", "rediss://", "unix://")):
        raise ImproperlyConfigured(
            "DJANGO_CACHE_URL must use redis://, rediss://, or unix:// scheme for Valkey"
        )
    CACHES = {
        "default": {
            "BACKEND": "config.cache.FailOpenValkeyCache",
            "LOCATION": DJANGO_CACHE_URL,
            "KEY_PREFIX": _CACHE_KEY_PREFIX,
            "TIMEOUT": _CACHE_DEFAULT_TIMEOUT,
            "OPTIONS": {
                "socket_connect_timeout": parse_positive_float(
                    "DJANGO_CACHE_SOCKET_CONNECT_TIMEOUT", 1.0
                ),
                "socket_timeout": parse_positive_float("DJANGO_CACHE_SOCKET_TIMEOUT", 1.0),
                "retry_on_timeout": False,
                "max_connections": parse_positive_int("DJANGO_CACHE_MAX_CONNECTIONS", 32),
            },
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "outcometrik-local-cache",
            "KEY_PREFIX": _CACHE_KEY_PREFIX,
            "TIMEOUT": _CACHE_DEFAULT_TIMEOUT,
        }
    }

SECURE_CONTENT_TYPE_NOSNIFF = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"

# Session mutations are same-origin; HTTPS cookies are mandatory outside development.
SESSION_COOKIE_SECURE = env_bool("DJANGO_SESSION_COOKIE_SECURE", not DEBUG)
CSRF_COOKIE_SECURE = env_bool("DJANGO_CSRF_COOKIE_SECURE", not DEBUG)

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

CSRF_TRUSTED_ORIGINS = env_list(
    "DJANGO_CSRF_TRUSTED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000" if DEBUG else ""
)

REPORT_EXPORT_MAX_ROWS = int(os.getenv("REPORT_EXPORT_MAX_ROWS", "5000"))

OUTCOME_ATTAINMENT_THRESHOLD = Decimal(os.getenv("OUTCOME_ATTAINMENT_THRESHOLD", "60.0"))
