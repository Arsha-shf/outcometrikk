from dataclasses import FrozenInstanceError
from importlib import import_module
from uuid import uuid4

import pytest
from catalog import OfferingSnapshot, ProgramSnapshot
from curriculum import LearningOutcomeSnapshot
from django.apps import apps
from django.db.migrations import SeparateDatabaseAndState
from gradebook import EligibleEnrollmentSnapshot
from scoring import ScoringSelectors


def test_context_contracts_are_importable_from_public_packages() -> None:
    assert ScoringSelectors.__module__ == "scoring.inputs"


def test_context_snapshots_are_immutable_values() -> None:
    offering = OfferingSnapshot(
        id=uuid4(),
        program_id=uuid4(),
        course_id=uuid4(),
        term_id=uuid4(),
        section="A",
        status="active",
        input_revision=0,
    )
    program = ProgramSnapshot(
        id=uuid4(), department_id=uuid4(), code="CSE", status="active", input_revision=0
    )
    outcome = LearningOutcomeSnapshot(id=uuid4(), code="LO1", title="Design", sequence=1)
    enrollment = EligibleEnrollmentSnapshot(
        id=uuid4(), student_id=uuid4(), status="enrolled", attempt_number=1
    )

    with pytest.raises(FrozenInstanceError):
        offering.status = "archived"

    assert (program.code, outcome.code, enrollment.status) == ("CSE", "LO1", "enrolled")


def test_catalog_models_keep_legacy_table_names_and_import_paths() -> None:
    from catalog.models import (
        AcademicTerm,
        Course,
        CourseOffering,
        Department,
        Institution,
        InstructorAssignment,
        Program,
        ProgramCourse,
        ProgramMembership,
    )

    from academic.models import CourseOffering as CompatibilityOffering

    assert CompatibilityOffering is CourseOffering
    catalog_models = (
        Institution,
        Department,
        Program,
        AcademicTerm,
        Course,
        ProgramCourse,
        CourseOffering,
        ProgramMembership,
        InstructorAssignment,
    )
    for model in catalog_models:
        assert model._meta.app_label == "catalog"
        assert model._meta.db_table == f"academic_{model._meta.model_name}"
        assert apps.get_model("catalog", model.__name__) is model


def test_catalog_handoff_migrations_are_database_noops() -> None:
    migration_names = (
        "catalog.migrations.0001_catalog_model_state_handoff",
        "curriculum.migrations.0001_context_model_state_handoffs",
        "gradebook.migrations.0001_context_model_state_handoffs",
        "scoring.migrations.0001_context_model_state_handoffs",
        "academic.migrations.0014_catalog_model_state_handoff",
        "academic.migrations.0015_context_model_state_handoffs",
    )
    for name in migration_names:
        migration = import_module(name).Migration
        assert len(migration.operations) == 1
        operation = migration.operations[0]
        assert isinstance(operation, SeparateDatabaseAndState)
        assert operation.database_operations == []


def test_academic_models_are_registered_to_their_bounded_contexts() -> None:
    from catalog.models import (
        AcademicTerm,
        Course,
        CourseOffering,
        Department,
        Institution,
        InstructorAssignment,
        Program,
        ProgramCourse,
        ProgramMembership,
    )
    from curriculum.models import (
        AssessmentLOMapping,
        CoursePOContribution,
        LearningOutcome,
        LOPOMapping,
        PolicyDecision,
        ProgramOutcome,
        ProgramOutcomeSet,
        Syllabus,
        SyllabusAssessment,
    )
    from gradebook.models import (
        Assessment,
        Enrollment,
        EnrollmentStatusEvent,
        Grade,
        GradeBatch,
        GradeHistory,
        GradeImportRecord,
    )
    from scoring.models import CalculationRun, OutcomeScore, Publication

    models = (
        Institution,
        Department,
        Program,
        AcademicTerm,
        Course,
        CourseOffering,
        ProgramCourse,
        ProgramMembership,
        InstructorAssignment,
        Syllabus,
        LearningOutcome,
        SyllabusAssessment,
        ProgramOutcomeSet,
        ProgramOutcome,
        CoursePOContribution,
        AssessmentLOMapping,
        LOPOMapping,
        PolicyDecision,
        Enrollment,
        EnrollmentStatusEvent,
        Assessment,
        GradeBatch,
        Grade,
        GradeHistory,
        GradeImportRecord,
        CalculationRun,
        OutcomeScore,
        Publication,
    )
    for model in models:
        assert model._meta.app_label == model.__module__.split(".")[0]
        assert model._meta.db_table == f"academic_{model._meta.model_name}"
