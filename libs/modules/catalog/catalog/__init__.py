"""Public contracts for the academic catalog bounded context."""

from .selectors import CatalogSelectors, DjangoCatalogSelectors, OfferingSnapshot, ProgramSnapshot


def scope_programs(*args, **kwargs):
    """Apply catalog program visibility without importing Django models at app load time."""
    from .scoping import scope_programs as apply_scope

    return apply_scope(*args, **kwargs)


__all__ = [
    "CatalogSelectors",
    "DjangoCatalogSelectors",
    "OfferingSnapshot",
    "ProgramSnapshot",
    "scope_programs",
]
