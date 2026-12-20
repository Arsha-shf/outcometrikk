from access.http import DefaultApiPagination, controller, get, patch, post, put, scoped_permission
from access.policy import AuthorizationService
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from catalog.serializers import AcademicTermSerializer
from catalog.services import AcademicTermService


@controller("terms", basename="term")
class AcademicTermController(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Controller for academic terms with explicit constructor injection and guard protection."""

    serializer_class = AcademicTermSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = DefaultApiPagination

    def __init__(self, service: AcademicTermService | None = None, **kwargs):
        super().__init__(**kwargs)
        self.service = service or AcademicTermService(AuthorizationService())

    def get_queryset(self):
        return self.service.get_queryset(actor=self.request.user)

    @get()
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @get("{id}")
    def retrieve(self, request, *args, **kwargs):
        return super().retrieve(request, *args, **kwargs)

    @post(
        permission_classes=[
            IsAuthenticated,
            scoped_permission("access.manage", scope_field="institution"),
        ]
    )
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @put(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("access.manage", scope_field="institution"),
        ],
    )
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @patch(
        "{id}",
        permission_classes=[
            IsAuthenticated,
            scoped_permission("access.manage", scope_field="institution"),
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
