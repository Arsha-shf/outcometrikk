import pytest
from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils.crypto import get_random_string
from rest_framework.test import APIClient

from .models import AuditEvent, Capability, DirectCapabilityGrant, RoleAssignment, Scope

pytestmark = pytest.mark.django_db
TEST_PASSWORD = get_random_string(48)
HEADER = "username,email,first_name,last_name,role\n"


@pytest.fixture(autouse=True)
def reset_throttle():
    cache.clear()


@pytest.fixture
def world():
    User = get_user_model()
    admin = User.objects.create_user("operator", password=TEST_PASSWORD)
    root = Scope.objects.create(kind="institution", label="Northbridge University")
    program = Scope.objects.create(kind="program", label="Engineering", parent=root)
    offering = Scope.objects.create(kind="offering", label="CSE 301", parent=program)
    RoleAssignment.objects.create(user=admin, role_id="administrator", scope=root)
    client = APIClient()
    client.force_login(admin)
    return client, admin, root, program, offering


def person(name, scope=None, role=None, **extra):
    user = get_user_model().objects.create_user(name, email=f"{name}@example.edu", **extra)
    if role:
        RoleAssignment.objects.create(user=user, role_id=role, scope=scope)
    return user


def other_institution_user():
    other = Scope.objects.create(kind="institution", label="Another institution")
    return person("outsider", other, "administrator")


def import_body(root, csv, dry_run=True, scope=None):
    return {"scope": str((scope or root).pk), "csv": csv, "dry_run": dry_run}


def test_dashboard_filters_people_by_role(world):
    client, _, root, program, offering = world
    person("coordinator", program, "program-coordinator")
    person("both", program, "program-coordinator")
    RoleAssignment.objects.create(
        user=get_user_model().objects.get(username="both"), role_id="instructor", scope=offering
    )
    person("learner", offering, "student")
    query = {"scope": str(root.pk)}
    everyone = client.get("/api/access/dashboard/", query).data
    assert everyone["total"] == 4
    coordinators = client.get("/api/access/dashboard/", {**query, "role": "program-coordinator"})
    assert [u["username"] for u in coordinators.data["users"]] == ["both", "coordinator"]
    both = next(u for u in coordinators.data["users"] if u["username"] == "both")
    assert {r["role_id"] for r in both["roles"]} == {"program-coordinator", "instructor"}
    assert (
        client.get("/api/access/dashboard/", {**query, "role": "no-such-role"}).status_code == 400
    )
    narrowed = client.get(
        "/api/access/dashboard/", {**query, "role": "instructor", "search": "coord"}
    )
    assert narrowed.data["total"] == 0


def test_dashboard_search_includes_scoped_student_numbers(world):
    client, _, root, program, offering = world
    student = person("student.account", offering, "student")
    institution_model = apps.get_model("catalog", "Institution")
    department_model = apps.get_model("catalog", "Department")
    program_model = apps.get_model("catalog", "Program")
    membership_model = apps.get_model("catalog", "ProgramMembership")
    institution = institution_model.objects.create(
        id=root.pk,
        code="NORTHBRIDGE",
        name=root.label,
    )
    department = department_model.objects.create(
        institution=institution,
        code="ENG",
        name="Engineering",
    )
    program_model.objects.create(
        id=program.pk,
        department=department,
        code="CSE",
        title="Computer Engineering",
    )
    membership_model.objects.create(
        program_id=program.pk,
        user=student,
        student_number="STU-2026-0042",
    )

    response = client.get(
        "/api/access/dashboard/",
        {"scope": str(root.pk), "search": "2026-0042"},
    )

    assert response.status_code == 200, response.data
    assert [user["username"] for user in response.data["users"]] == ["student.account"]


def test_grant_list_shows_exact_scope_granted_by_and_persists(world):
    client, _, root, _, offering = world
    grantee = person("grantee", offering, "instructor")
    capability = Capability.objects.get(pk="grades.release")
    created = client.post(
        "/api/access/assignments/",
        {"user": grantee.pk, "scope": str(offering.pk), "capability": capability.pk},
    )
    assert created.status_code == 201
    listing = client.get("/api/access/grants/", {"scope": str(root.pk)})
    assert listing.status_code == 200
    assert listing["Cache-Control"] == "no-store"
    assert listing.data["total"] == 1
    (row,) = listing.data["results"]
    assert row["capability"] == "grades.release"
    assert row["user"]["username"] == "grantee"
    assert row["scope"]["id"] == str(offering.pk)
    assert row["granted_by"] == "operator"
    revoked = client.delete(f"/api/access/grants/{row['id']}/")
    assert revoked.status_code == 204
    assert client.get("/api/access/grants/", {"scope": str(root.pk)}).data["total"] == 0
    assert DirectCapabilityGrant.objects.get().revoked_at is not None


def test_grant_list_is_scoped_and_admin_only(world):
    client, admin, root, _, offering = world
    outsider = other_institution_user()
    foreign = Scope.objects.get(label="Another institution")
    grant = DirectCapabilityGrant.objects.create(
        user=outsider, scope=foreign, capability_id="grades.release"
    )
    assert client.get("/api/access/grants/", {"scope": str(root.pk)}).data["total"] == 0
    local_user = person("local-grantee", offering, "instructor")
    local_grant = DirectCapabilityGrant.objects.create(
        user=local_user, scope=offering, capability_id="grades.release"
    )
    AuditEvent.objects.create(
        actor=outsider,
        scope=foreign,
        action="capability.granted",
        metadata={"assignment_id": str(local_grant.pk)},
    )
    AuditEvent.objects.create(
        actor=admin,
        scope=offering,
        action="capability.granted",
        metadata={"assignment_id": str(local_grant.pk)},
    )
    local_listing = client.get("/api/access/grants/", {"scope": str(root.pk)})
    assert local_listing.data["results"][0]["granted_by"] == admin.username
    assert str(grant.pk) not in {row["id"] for row in local_listing.data["results"]}
    teacher = person("teacher", offering, "instructor")
    client.force_login(teacher)
    assert client.get("/api/access/grants/", {"scope": str(root.pk)}).status_code == 403
    client.logout()
    assert client.get("/api/access/grants/", {"scope": str(root.pk)}).status_code == 403


def test_reset_password_returns_one_time_password_and_audits(world):
    client, admin, root, _, offering = world
    pupil = person("pupil", offering, "student", password=TEST_PASSWORD)
    response = client.post(
        f"/api/access/accounts/{pupil.pk}/reset-password/", {"scope": str(root.pk)}
    )
    assert response.status_code == 200, response.data
    assert response["Cache-Control"] == "no-store"
    temporary = response.data["temporary_password"]
    assert response.data["username"] == "pupil"
    pupil.refresh_from_db()
    assert pupil.check_password(temporary)
    assert not pupil.check_password(TEST_PASSWORD)
    event = AuditEvent.objects.get(action="account.password_reset")
    assert (event.actor, event.subject, event.scope) == (admin, pupil, root)
    assert temporary not in str(event.metadata)


def test_reset_password_guards(world):
    client, admin, root, _, offering = world
    pupil = person("pupil", offering, "student")
    url = f"/api/access/accounts/{pupil.pk}/reset-password/"
    assert (
        client.post(
            f"/api/access/accounts/{admin.pk}/reset-password/", {"scope": str(root.pk)}
        ).status_code
        == 400
    )
    outsider = other_institution_user()
    assert (
        client.post(
            f"/api/access/accounts/{outsider.pk}/reset-password/", {"scope": str(root.pk)}
        ).status_code
        == 400
    )
    inactive = person("dormant", offering, "student", is_active=False)
    assert (
        client.post(
            f"/api/access/accounts/{inactive.pk}/reset-password/", {"scope": str(root.pk)}
        ).status_code
        == 404
    )
    assert client.post(url, {"scope": str(offering.pk)}).status_code == 400
    assert client.post(url, {}).status_code == 400
    teacher = person("teacher", offering, "instructor")
    client.force_login(teacher)
    assert client.post(url, {"scope": str(root.pk)}).status_code == 403
    client.logout()
    assert client.post(url, {"scope": str(root.pk)}).status_code == 403
    assert not AuditEvent.objects.filter(action="account.password_reset").exists()


GOOD = HEADER + "ada@example.edu,ada.l@example.edu,Ada,Lovelace,student\n"


def test_import_dry_run_validates_without_writing(world):
    client, _, _, _, offering = world
    person("taken", offering, "student")
    csv = (
        HEADER
        + "good.one,good.one@example.edu,Good,One,student\n"
        + "bad-email,not-an-email,Bad,Email,student\n"
        + "taken,fresh@example.edu,Dup,User,student\n"
        + "other,taken@example.edu,Dup,Email,student\n"
        + "good.one,again@example.edu,Dup,File,student\n"
        + "wrong.role,wrong@example.edu,Wrong,Role,wizard\n"
        + "wrong.kind,kind@example.edu,Wrong,Kind,program-coordinator\n"
        + ",missing@example.edu,No,Name,student\n"
    )
    before = get_user_model().objects.count()
    response = client.post("/api/access/accounts/import/", import_body(offering, csv))
    assert response.status_code == 200, response.data
    assert response.data["summary"] == {"total": 8, "valid": 1, "invalid": 7}
    errors = {row["row"]: row["errors"] for row in response.data["rows"]}
    assert errors[2] == []
    assert errors[3] == ["Email address is invalid."]
    assert errors[4] == ["A user with this username already exists."]
    assert errors[5] == ["A user with this email already exists."]
    assert errors[6] == ["Username is repeated in this file."]
    assert errors[7] == ["Role is invalid."]
    assert errors[8] == ["Role program-coordinator cannot be assigned to a offering scope."]
    assert errors[9] == ["Username is required."]
    assert get_user_model().objects.count() == before
    assert not AuditEvent.objects.filter(action="accounts.imported").exists()


def test_import_apply_is_blocked_by_invalid_rows_and_writes_nothing(world):
    client, _, _, _, offering = world
    csv = HEADER + "fine.user,fine@example.edu,Fine,User,student\nbroken,nope,Bro,Ken,student\n"
    before = get_user_model().objects.count()
    response = client.post(
        "/api/access/accounts/import/", import_body(offering, csv, dry_run=False)
    )
    assert response.status_code == 400
    assert response.data["summary"]["invalid"] == 1
    assert "credentials" not in response.data
    assert get_user_model().objects.count() == before
    assert RoleAssignment.objects.filter(scope=offering).count() == 0


def test_import_dry_run_reports_overlong_names_on_their_rows(world):
    client, _, _, _, offering = world
    user_model = get_user_model()
    first_name_limit = user_model._meta.get_field("first_name").max_length
    last_name_limit = user_model._meta.get_field("last_name").max_length
    csv = (
        HEADER
        + f"too.long.first,first@example.edu,{'A' * (first_name_limit + 1)},Name,student\n"
        + f"too.long.last,last@example.edu,Valid,{'B' * (last_name_limit + 1)},student\n"
    )

    response = client.post("/api/access/accounts/import/", import_body(offering, csv))

    assert response.status_code == 200, response.data
    assert response.data["summary"] == {"total": 2, "valid": 0, "invalid": 2}
    assert response.data["rows"][0]["errors"] == [
        f"First name must be at most {first_name_limit} characters."
    ]
    assert response.data["rows"][1]["errors"] == [
        f"Last name must be at most {last_name_limit} characters."
    ]


def test_import_apply_creates_accounts_roles_and_one_time_credentials(world):
    client, admin, _, _, offering = world
    csv = (
        "﻿Username, Email ,first_name,last_name,ROLE\n"
        "ada.l,ada@example.edu,Ada,Lovelace,student\n"
        "grace.h,grace@example.edu,Grace,Hopper,instructor\n"
    )
    response = client.post(
        "/api/access/accounts/import/", import_body(offering, csv, dry_run=False)
    )
    assert response.status_code == 201, response.data
    assert response["Cache-Control"] == "no-store"
    assert response.data["summary"] == {"total": 2, "valid": 2, "invalid": 0}
    credentials = {c["username"]: c["temporary_password"] for c in response.data["credentials"]}
    assert set(credentials) == {"ada.l", "grace.h"}
    for name, password in credentials.items():
        assert get_user_model().objects.get(username=name).check_password(password)
    roles = {a.user.username: a.role_id for a in RoleAssignment.objects.filter(scope=offering)}
    assert roles == {"ada.l": "student", "grace.h": "instructor"}
    assert AuditEvent.objects.filter(action="account.created").count() == 2
    imported = AuditEvent.objects.get(action="accounts.imported")
    assert imported.metadata == {"count": 2} and imported.actor == admin
    assert "temporary_password" not in str(imported.metadata)


def test_import_rejects_bad_files_and_non_admins(world):
    client, _, _, _, offering = world
    url = "/api/access/accounts/import/"
    assert client.post(url, import_body(offering, "username,email\na,b@c.de\n")).status_code == 400
    extra = HEADER.strip() + ",nickname\n"
    assert (
        client.post(url, import_body(offering, extra + "a,a@b.cd,A,B,student,x\n")).status_code
        == 400
    )
    assert client.post(url, import_body(offering, HEADER)).status_code == 400
    many = HEADER + "".join(f"u{i},u{i}@example.edu,A,B,student\n" for i in range(501))
    assert client.post(url, import_body(offering, many)).status_code == 400
    assert client.post(url, {"scope": str(offering.pk), "csv": GOOD}).status_code == 400
    teacher = person("teacher", offering, "instructor")
    client.force_login(teacher)
    assert client.post(url, import_body(offering, GOOD)).status_code == 403
    client.logout()
    assert client.post(url, import_body(offering, GOOD)).status_code == 403


def test_grant_search_filters_and_sorts_before_pagination(world):
    client, _, root, _, offering = world
    for index in range(21):
        user = person(f"filter-user-{index:02}", offering, "instructor")
        DirectCapabilityGrant.objects.create(
            user=user, scope=offering, capability_id="grades.release"
        )

    params = {
        "scope": str(root.pk),
        "search": "filter-user",
        "ordering": "-grantee",
        "kind": "offering",
    }
    first = client.get("/api/access/grants/", params)
    assert first.status_code == 200
    assert first.data["total"] == 21
    assert first.data["results"][0]["user"]["username"] == "filter-user-20"
    second = client.get("/api/access/grants/", {**params, "page": 2})
    assert [row["user"]["username"] for row in second.data["results"]] == ["filter-user-00"]
    assert client.get("/api/access/grants/", {**params, "kind": "program"}).data["total"] == 0
    assert client.get("/api/access/grants/", {**params, "ordering": "unknown"}).status_code == 400
