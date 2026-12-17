"""Translate academic records to the scope and capability required for an action."""

from access.models import Scope
from access.policy import authorization
from django.core.exceptions import PermissionDenied


def require(actor, capability, scope_id):
    try:
        scope = Scope.objects.get(pk=scope_id)
    except Scope.DoesNotExist as exc:
        raise PermissionDenied("This action is not permitted in this scope.") from exc
    authorization.require(principal=actor, capability=capability, scope=scope)


class OfferingAuthorization:
    """Select candidate offerings for which an actor may edit grades."""

    @staticmethod
    def editable_ids(*, actor, candidate_ids):
        ids = list(candidate_ids)
        if not ids:
            return set()
        inherited, exact = authorization.scope_ids(actor, "grades.edit")
        if not inherited and not exact:
            return set()
        return set(
            Scope.objects.filter(pk__in=ids)
            .filter(authorization.scope_filter_from_ids(inherited, exact, prefix=""))
            .values_list("pk", flat=True)
        )


def require_institution(actor, capability, institution_id):
    require(actor, capability, institution_id)


def require_program(actor, capability, program_id):
    require(actor, capability, program_id)


def require_offering(actor, capability, offering_id):
    require(actor, capability, offering_id)
