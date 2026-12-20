"""HTTP controllers for catalog-owned routes."""

from .courses import CourseController
from .departments import DepartmentController
from .institutions import InstitutionController
from .instructor_assignments import InstructorAssignmentController
from .program_courses import ProgramCourseController
from .program_memberships import ProgramMembershipController
from .programs import ProgramController
from .terms import AcademicTermController

__all__ = [
    "AcademicTermController",
    "CourseController",
    "DepartmentController",
    "InstitutionController",
    "InstructorAssignmentController",
    "ProgramController",
    "ProgramCourseController",
    "ProgramMembershipController",
]
