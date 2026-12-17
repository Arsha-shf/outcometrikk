"""Bootstrap the Outcometrik Django API environment for standalone observe-perf commands."""

from __future__ import annotations

import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
API_ROOT = REPO_ROOT / "apps" / "api"


def setup_django() -> None:
    """Add apps/api to sys.path and initialize Django using config.settings."""
    api_str = str(API_ROOT)
    if api_str not in sys.path:
        sys.path.insert(0, api_str)
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    import django
    from django.apps import apps

    if not apps.ready:
        django.setup()
