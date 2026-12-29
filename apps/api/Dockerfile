FROM ghcr.io/astral-sh/uv:0.12.6 AS uv

FROM python:3.13-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENV UV_PROJECT_ENVIRONMENT=/opt/venv
ENV PATH="/opt/venv/bin:$PATH"
WORKDIR /workspace/apps/api
COPY --from=uv /uv /uvx /bin/
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy

FROM base AS dependencies

COPY apps/api/pyproject.toml apps/api/uv.lock ./
COPY libs/modules/access /workspace/libs/modules/access
COPY libs/modules/calc /workspace/libs/modules/calc
COPY libs/modules/catalog /workspace/libs/modules/catalog
COPY libs/modules/curriculum /workspace/libs/modules/curriculum
COPY libs/modules/gradebook /workspace/libs/modules/gradebook
COPY libs/modules/scoring /workspace/libs/modules/scoring
COPY libs/generics/perf /workspace/libs/generics/perf
RUN uv sync --locked --no-dev

FROM base

RUN apt-get update \
    && apt-get install --no-install-recommends -y postgresql-client \
    && rm -rf /var/lib/apt/lists/* \
    && addgroup --system app \
    && adduser --system --ingroup app app

COPY --from=dependencies /opt/venv /opt/venv
COPY libs/modules/access /workspace/libs/modules/access
COPY libs/modules/calc /workspace/libs/modules/calc 
COPY libs/modules/catalog /workspace/libs/modules/catalog
COPY libs/modules/curriculum /workspace/libs/modules/curriculum
COPY libs/modules/gradebook /workspace/libs/modules/gradebook
COPY libs/modules/scoring /workspace/libs/modules/scoring
COPY apps/api .
COPY --chmod=0555 infra/scripts/backup-db.sh /workspace/infra/scripts/backup-db.sh
RUN chown -R app:app /workspace
USER app
EXPOSE 8000
CMD ["sh", "-c", "python manage.py safe_migrate && exec gunicorn config.wsgi:application --bind 0.0.0.0:${PORT:-8000}"]
