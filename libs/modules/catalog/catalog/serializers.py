"""HTTP serializers for the academic catalog bounded context."""

from rest_framework import serializers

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


class InstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Institution
        fields = ["id", "code", "name", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "institution", "code", "name", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = [
            "id",
            "department",
            "code",
            "title",
            "status",
            "input_revision",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "input_revision", "created_at", "updated_at"]


class AcademicTermSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicTerm
        fields = [
            "id",
            "institution",
            "year",
            "season",
            "starts_at",
            "ends_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class CourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = [
            "id",
            "home_department",
            "code",
            "title",
            "ects",
            "credits",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ProgramCourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProgramCourse
        fields = [
            "id",
            "program",
            "course",
            "effective_from",
            "effective_to",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class CourseOfferingSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourseOffering
        fields = [
            "id",
            "program",
            "course",
            "term",
            "section",
            "status",
            "input_revision",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "input_revision", "created_at", "updated_at"]


class ProgramMembershipSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProgramMembership
        fields = [
            "id",
            "program",
            "user",
            "student_number",
            "admitted_term",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class InstructorAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstructorAssignment
        fields = ["id", "offering", "user", "assignment_role", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]
