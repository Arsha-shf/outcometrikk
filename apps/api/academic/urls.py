import academic.controllers  # noqa: F401 - ensure controllers are imported and registered via @controller
import jobs.controllers  # noqa: F401 - register jobs in the shared API router

from .router import academic_router

urlpatterns = academic_router.urls
