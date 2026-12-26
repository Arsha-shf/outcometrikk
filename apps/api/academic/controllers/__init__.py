"""Compose context controllers into the academic API route registry."""

from catalog.controllers import (
    AcademicTermController,
    CourseController,
    DepartmentController,
    InstitutionController,
    InstructorAssignmentController,
    ProgramController,
    ProgramCourseController,
    ProgramMembershipController,
)
from curriculum.controllers import (
    PolicyDecisionController,
    ProgramOutcomeController,
    ProgramOutcomeSetController,
    SyllabusController,
)
from gradebook.controllers import (
    AssessmentController,
    EnrollmentController,
    GradeBatchController,
    GradeController,
)
from scoring.controllers import AnalyticsController, CalculationRunController, PublicationController

from ..router import academic_router
from .coordinator_dashboard import CoordinatorDashboardController
from .instructor_dashboard import InstructorOfferingDashboardController
from .offerings import CourseOfferingController
from .workspaces import (
    CoordinatorWorkspaceController,
    InstructorWorkspaceController,
    StudentWorkspaceController,
)

_CONTEXT_CONTROLLERS = (
    AcademicTermController,
    CourseController,
    DepartmentController,
    InstitutionController,
    InstructorAssignmentController,
    ProgramController,
    ProgramCourseController,
    ProgramMembershipController,
    PolicyDecisionController,
    ProgramOutcomeController,
    ProgramOutcomeSetController,
    SyllabusController,
    AssessmentController,
    EnrollmentController,
    GradeBatchController,
    GradeController,
    AnalyticsController,
    CalculationRunController,
    PublicationController,
)

for _controller in _CONTEXT_CONTROLLERS:
    for _prefix, _basename in _controller._controller_registrations:
        academic_router.register_controller(_prefix, _controller, basename=_basename)

__all__ = [
    "AcademicTermController",
    "AnalyticsController",
    "AssessmentController",
    "CalculationRunController",
    "CoordinatorDashboardController",
    "CoordinatorWorkspaceController",
    "CourseController",
    "CourseOfferingController",
    "DepartmentController",
    "EnrollmentController",
    "GradeBatchController",
    "GradeController",
    "InstitutionController",
    "InstructorAssignmentController",
    "InstructorOfferingDashboardController",
    "InstructorWorkspaceController",
    "PolicyDecisionController",
    "ProgramController",
    "ProgramCourseController",
    "ProgramMembershipController",
    "ProgramOutcomeController",
    "ProgramOutcomeSetController",
    "PublicationController",
    "StudentWorkspaceController",
    "SyllabusController",
]
