from django.urls import path

from .controllers import ReportExportController, ReportExportDownloadController

urlpatterns = [
    path("reports/exports/", ReportExportController.as_view()),
    path("reports/exports/<uuid:job_id>/download/", ReportExportDownloadController.as_view()),
]
