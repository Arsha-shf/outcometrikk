from access.http import DefaultApiPagination, controller, get, patch, post, put, scoped_permission
from access.policy import AuthorizationService
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from catalog.serializers import ProgramMembershipSerializer
from catalog.services import ProgramMembershipService


@controller("program-memberships", basename="program-membership")
class ProgramMembershipController(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Controller for program memberships with explicit constructor injection and guard protection."""

    serializer_class = ProgramMembershipSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination

    def __init__(self, service: ProgramMembershipService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or ProgramMembershipService(AuthorizationService())

    def get_queryset(self):
        filters = dict(self.request.query_params.items())
        return self.service.get_queryset(actor=self.request.user, **filters)

    @get()
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @get("{id}")
    def retrieve(self, request, *args, **kwargs):
        return super().retrieve(request, *args, **kwargs)

    @post(
        permission_classes=[
            IsAuthenticated,
            scoped_permission("program.manage", scope_field="program"),
        ]
    )
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @put(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("program.manage", scope_field="program"),
        ],
    )
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @patch(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("program.manage", scope_field="program"),
        ],
    )
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.instance = self.service.create(**serializer.validated_data)

    def perform_update(self, serializer):
        serializer.instance = self.service.update(
            instance=serializer.instance,
            **serializer.validated_data,
        )

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response
