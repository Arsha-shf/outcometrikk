from datetime import UTC, datetime

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils.crypto import get_random_string
from rest_framework.test import APIClient

from .models import AuditEvent, RoleAssignment, Scope

pytestmark = pytest.mark.django_db
TEST_PASSWORD = get_random_string(48)


@pytest.fixture(autouse=True)
def reset_throttle():
    cache.clear()


@pytest.fixture
def institution():
    admin = get_user_model().objects.create_user("operator", password=TEST_PASSWORD)
    root = Scope.objects.create(kind="institution", label="Northbridge University")
    program = Scope.objects.create(kind="program", label="Engineering", parent=root)
    offering = Scope.objects.create(kind="offering", label="CSE 301", parent=program)
    RoleAssignment.objects.create(user=admin, role_id="administrator", scope=root)
    client = APIClient()
    client.force_login(admin)
    return client, admin, root, program, offering


def account_body(offering, **overrides):
    return {
        "username": "new.student",
        "email": "student@example.edu",
        "first_name": "Ada",
        "last_name": "Lovelace",
        "password": TEST_PASSWORD,
        "role": "student",
        "scope": str(offering.pk),
        **overrides,
    }


@pytest.mark.parametrize("role", ["student", "instructor"])
def test_create_account_with_hashed_password_and_scoped_role(institution, role):
    client, _, root, _, offering = institution
    response = client.post("/api/access/accounts/", account_body(offering, role=role))
    assert response.status_code == 201, response.data
    user = get_user_model().objects.get(pk=response.data["id"])
    assert user.check_password(TEST_PASSWORD)
    assert "password" not in response.data
    assert RoleAssignment.objects.get(user=user).scope == offering
    assert RoleAssignment.objects.get(user=user).role_id == role
    assert set(AuditEvent.objects.values_list("action", flat=True)) == {
        "account.created",
        "role.assigned",
    }
    dashboard = client.get("/api/access/dashboard/", {"scope": str(root.pk)})
    assert dashboard.status_code == 200
    assert dashboard.data["counts"]["users"] == 2


@pytest.mark.parametrize(
    "changes",
    [
        {"password": "password"},
        {"username": "spaces not valid"},
        {"email": "invalid"},
        {"role": "administrator"},
        {"role": "unknown"},
    ],
)
def test_invalid_account_does_not_leave_user_or_audit(institution, changes):
    client, _, _, _, offering = institution
    response = client.post("/api/access/accounts/", account_body(offering, **changes))
    assert response.status_code == 400
    assert get_user_model().objects.count() == 1
    assert not AuditEvent.objects.exists()


def test_duplicate_username_safe_and_no_extra_assignment(institution):
    client, _, _, _, offering = institution
    assert client.post("/api/access/accounts/", account_body(offering)).status_code == 201
    assert client.post("/api/access/accounts/", account_body(offering)).status_code == 400
    assert get_user_model().objects.count() == 2
    assert AuditEvent.objects.count() == 2


def test_account_creation_audit_failure_rolls_back(institution, monkeypatch):
    client, _, _, _, offering = institution

    def fail(**kwargs):
        raise RuntimeError("Audit unavailable")

    monkeypatch.setattr(AuditEvent.objects, "create", fail)
    with pytest.raises(RuntimeError):
        client.post("/api/access/accounts/", account_body(offering))
    assert get_user_model().objects.count() == 1


def test_institution_dashboard_isolates_accounts_assignments_and_audit(institution):
    client, admin, root, _, offering = institution
    other_root = Scope.objects.create(kind="institution", label="Another institution")
    other_admin = get_user_model().objects.create_user("other-admin")
    RoleAssignment.objects.create(user=other_admin, role_id="administrator", scope=other_root)
    # A shared person must not reveal their role in the other institution.
    RoleAssignment.objects.create(user=admin, role_id="administrator", scope=other_root)
    AuditEvent.objects.create(actor=other_admin, scope=other_root, action="private.event")
    response = client.get("/api/access/dashboard/", {"scope": str(root.pk)})
    assert response.status_code == 200
    assert [u["username"] for u in response.data["users"]] == ["operator"]
    assert len(response.data["users"][0]["roles"]) == 1
    assert not response.data["audit"]
    assert other_root.pk not in {s["id"] for s in response.data["scopes"]}
    client.force_login(other_admin)
    assert client.get("/api/access/dashboard/", {"scope": str(root.pk)}).status_code == 403
    assert client.post("/api/access/accounts/", account_body(offering)).status_code == 403
    assert not get_user_model().objects.filter(username="new.student").exists()


def test_only_institution_administrators_can_use_dashboard(institution):
    client, _, root, program, offering = institution
    user = get_user_model().objects.create_user("faculty")
    RoleAssignment.objects.create(user=user, role_id="instructor", scope=offering)
    client.force_login(user)
    assert client.get("/api/access/dashboard/", {"scope": str(root.pk)}).status_code == 403
    assert client.post("/api/access/accounts/", account_body(offering)).status_code == 403
    assert client.get("/api/access/dashboard/", {"scope": str(program.pk)}).status_code == 400
    client.logout()
    assert client.get("/api/access/dashboard/", {"scope": str(root.pk)}).status_code == 403


def test_dashboard_search_and_pagination(institution):
    client, _, root, _, offering = institution
    for index in range(22):
        user = get_user_model().objects.create_user(
            f"learner{index}", email=f"l{index}@example.edu"
        )
        RoleAssignment.objects.create(user=user, role_id="student", scope=offering)
    response = client.get("/api/access/dashboard/", {"scope": str(root.pk)})
    assert response.data["total"] == 23
    assert len(response.data["users"]) == 20
    response = client.get("/api/access/dashboard/", {"scope": str(root.pk), "page": 2})
    assert len(response.data["users"]) == 3
    response = client.get("/api/access/dashboard/", {"scope": str(root.pk), "search": "l21@"})
    assert [u["username"] for u in response.data["users"]] == ["learner21"]
    assert (
        client.get("/api/access/dashboard/", {"scope": str(root.pk), "page": 0}).status_code == 400
    )


def test_last_administrator_cannot_be_revoked(institution):
    client, admin, root, _, _ = institution
    assignment = RoleAssignment.objects.get(user=admin, scope=root)
    response = client.delete(f"/api/access/roles/{assignment.pk}/")
    assert response.status_code == 400
    assignment.refresh_from_db()
    assert assignment.revoked_at is None
    assert not AuditEvent.objects.exists()


def test_real_login_csrf_rotation_and_logout(institution):
    _, _, root, _, _ = institution
    client = APIClient(enforce_csrf_checks=True)
    assert (
        client.post(
            "/api/auth/login/", {"username": "operator", "password": TEST_PASSWORD}
        ).status_code
        == 403
    )
    response = client.get("/api/auth/session/")
    assert response.data == {"user": None, "scopes": [], "roles": []}
    token = client.cookies["csrftoken"].value
    response = client.post(
        "/api/auth/login/",
        {"username": "operator", "password": TEST_PASSWORD},
        HTTP_X_CSRFTOKEN=token,
        HTTP_ORIGIN="http://localhost:3000",
    )
    assert response.status_code == 200
    assert response.data["user"]["username"] == "operator"
    assert response["Cache-Control"] == "no-store"
    assert any(role["role"] == "administrator" for role in response.data["roles"])
    assert "password" not in response.data["user"]
    assert any(s["id"] == str(root.pk) for s in response.data["scopes"])
    assert client.get("/api/access/dashboard/", {"scope": str(root.pk)}).status_code == 200
    assert client.post("/api/auth/logout/").status_code == 403
    response = client.post("/api/auth/logout/", HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    assert response.status_code == 200
    assert client.get("/api/auth/session/").data["user"] is None


def test_login_invalid_inactive_and_throttled(institution):
    _, admin, _, _, _ = institution
    client = APIClient(enforce_csrf_checks=True)
    client.get("/api/auth/session/")
    token = client.cookies["csrftoken"].value
    for username in ("operator", "missing"):
        response = client.post(
            "/api/auth/login/", {"username": username, "password": "wrong"}, HTTP_X_CSRFTOKEN=token
        )
        assert response.status_code == 400
        assert response.data == {"detail": "Invalid username or password."}
    admin.is_active = False
    admin.save()
    assert (
        client.post(
            "/api/auth/login/",
            {"username": "operator", "password": TEST_PASSWORD},
            HTTP_X_CSRFTOKEN=token,
        ).status_code
        == 400
    )
    for _ in range(7):
        client.post(
            "/api/auth/login/", {"username": "missing", "password": "wrong"}, HTTP_X_CSRFTOKEN=token
        )
    assert (
        client.post(
            "/api/auth/login/", {"username": "missing", "password": "wrong"}, HTTP_X_CSRFTOKEN=token
        ).status_code
        == 429
    )


def test_membership_survives_last_role_revocation(institution):
    client, _, root, _, offering = institution
    response = client.post("/api/access/accounts/", account_body(offering))
    user_id = response.data["id"]
    assignment = RoleAssignment.objects.get(user_id=user_id)
    assert client.delete(f"/api/access/roles/{assignment.pk}/").status_code == 204
    response = client.get("/api/access/dashboard/", {"scope": str(root.pk)})
    user = next(u for u in response.data["users"] if u["id"] == user_id)
    assert user["roles"] == []
    assert user["grants"] == []
    assert (
        client.post(
            "/api/access/assignments/",
            {
                "user": user_id,
                "scope": str(offering.pk),
                "role": "student",
            },
        ).status_code
        == 201
    )


def test_account_payload_cannot_set_global_privileges(institution):
    client, _, _, _, offering = institution
    response = client.post(
        "/api/access/accounts/", account_body(offering, is_staff=True, is_superuser=True)
    )
    assert response.status_code == 201
    user = get_user_model().objects.get(pk=response.data["id"])
    assert not user.is_staff
    assert not user.is_superuser


def test_coordinator_creates_pending_accounts_only_in_assigned_program(institution):
    client, admin, root, program, offering = institution
    other_program = Scope.objects.create(kind="program", label="Medicine", parent=root)
    other_offering = Scope.objects.create(kind="offering", label="MED 101", parent=other_program)
    coordinator = get_user_model().objects.create_user("coordinator")
    RoleAssignment.objects.create(user=coordinator, role_id="program-coordinator", scope=program)
    client.force_login(coordinator)
    session = client.get("/api/auth/session/")
    assert str(program.pk) in {scope["id"] for scope in session.data["scopes"]}
    assert str(other_program.pk) not in {scope["id"] for scope in session.data["scopes"]}
    body = account_body(offering, username="pending.teacher", role="instructor")
    body.pop("password")
    response = client.post("/api/access/coordinator/accounts/", body)
    assert response.status_code == 201, response.data
    user = get_user_model().objects.get(username="pending.teacher")
    assert not user.is_active and not user.has_usable_password()
    assert RoleAssignment.objects.get(user=user).role_id == "instructor"
    assert AuditEvent.objects.filter(action="role.assigned", subject=user).exists()
    dashboard = client.get("/api/access/coordinator/")
    assert dashboard.status_code == 200, dashboard.data
    assert [program["id"] for program in dashboard.data["programs"]] == [str(program.pk)]
    assert [person["username"] for person in dashboard.data["people"]] == ["pending.teacher"]
    assert client.post("/api/access/coordinator/accounts/", body).status_code == 400
    body.update(username="foreign.student", scope=str(other_offering.pk), role="student")
    assert client.post("/api/access/coordinator/accounts/", body).status_code == 403
    body.update(username="forbidden.admin", scope=str(offering.pk), role="administrator")
    assert client.post("/api/access/coordinator/accounts/", body).status_code == 403
    assert client.get("/api/access/dashboard/", {"scope": str(root.pk)}).status_code == 403
    assert (
        not get_user_model()
        .objects.filter(username__in=["foreign.student", "forbidden.admin"])
        .exists()
    )
    client.force_login(admin)
    pending_login = client.post(
        "/api/auth/login/",
        {"username": user.username, "password": TEST_PASSWORD},
    )
    assert pending_login.status_code == 400
    invalid_password = client.post(
        f"/api/access/accounts/{user.pk}/activate/", {"password": "password"}
    )
    assert invalid_password.status_code == 400
    user.refresh_from_db()
    assert not user.is_active and not user.has_usable_password()
    activated = client.post(
        f"/api/access/accounts/{user.pk}/activate/",
        {"password": TEST_PASSWORD},
    )
    assert activated.status_code == 200, activated.data
    user.refresh_from_db()
    assert user.is_active and user.check_password(TEST_PASSWORD)
    assert AuditEvent.objects.filter(action="account.activated", subject=user).exists()
    activated_login = client.post(
        "/api/auth/login/",
        {"username": user.username, "password": TEST_PASSWORD},
    )
    assert activated_login.status_code == 200


def record_event(monkeypatch, *, actor, scope, action, at, subject=None):
    monkeypatch.setattr(
        "django.utils.timezone.now", lambda: datetime.fromisoformat(at).replace(tzinfo=UTC)
    )
    return AuditEvent.objects.create(actor=actor, subject=subject, scope=scope, action=action)


@pytest.fixture
def audit_world(institution, monkeypatch):
    client, admin, root, program, offering = institution
    teacher = get_user_model().objects.create_user("teacher")
    for action, actor, at in (
        ("role.assigned", admin, "2026-11-16T09:05:00"),
        ("capability.granted", admin, "2026-11-17T10:30:00"),
        ("grade.corrected", teacher, "2026-11-18T14:22:00"),
        ("reports.exported", teacher, "2026-11-19T08:00:00"),
    ):
        record_event(
            monkeypatch, actor=actor, scope=offering, action=action, at=at, subject=teacher
        )
    monkeypatch.undo()
    return client, root, program, offering


def feed(client, root, **params):
    return client.get("/api/access/audit-feed/", {"scope": str(root.pk), **params})


def test_audit_feed_lists_newest_first_with_target_scope(audit_world):
    client, root, _, offering = audit_world
    response = feed(client, root)
    assert response.status_code == 200
    assert response["Cache-Control"] == "no-store"
    assert [e["action"] for e in response.data["results"]] == [
        "reports.exported",
        "grade.corrected",
        "capability.granted",
        "role.assigned",
    ]
    first = response.data["results"][0]
    assert first["actor"] == "teacher"
    assert first["subject"] == "teacher"
    assert first["scope"]["id"] == str(offering.pk)
    assert first["scope"]["label"] == "CSE 301"
    assert response.data["total"] == 4
    assert [c["slug"] for c in response.data["categories"]] == [
        "role.assign",
        "capability.grant",
        "grades.correct",
        "syllabus.approve",
        "outcomes.publish",
        "report.export",
    ]


def test_audit_feed_filters_by_actor_category_and_dates(audit_world):
    client, root, _, _ = audit_world
    assert feed(client, root, actor="TEACH").data["total"] == 2
    assert feed(client, root, actor="nobody").data["total"] == 0
    by_category = feed(client, root, category="capability.grant").data["results"]
    assert [e["action"] for e in by_category] == ["capability.granted"]
    window = feed(client, root, date_from="2026-11-17", date_to="2026-11-18").data
    assert [e["action"] for e in window["results"]] == ["grade.corrected", "capability.granted"]
    combined = feed(client, root, actor="operator", date_from="2026-11-17")
    assert [e["action"] for e in combined.data["results"]] == ["capability.granted"]


def test_audit_feed_rejects_invalid_filters(audit_world):
    client, root, _, _ = audit_world
    assert feed(client, root, category="made.up").status_code == 400
    assert feed(client, root, date_from="18/11/2026").status_code == 400
    assert feed(client, root, date_from="2026-11-19", date_to="2026-11-18").status_code == 400
    assert feed(client, root, page=0).status_code == 400


def test_audit_feed_paginates(institution):
    client, admin, root, _, offering = institution
    for _ in range(23):
        AuditEvent.objects.create(actor=admin, scope=offering, action="role.assigned")
    assert len(feed(client, root).data["results"]) == 20
    page_two = feed(client, root, page=2).data
    assert len(page_two["results"]) == 3
    assert page_two["total"] == 23


def test_audit_feed_denies_non_admins_and_other_institutions(audit_world):
    client, root, program, offering = audit_world
    other_root = Scope.objects.create(kind="institution", label="Another institution")
    other_scope = Scope.objects.create(kind="program", label="Hidden", parent=other_root)
    other_admin = get_user_model().objects.create_user("other-admin")
    RoleAssignment.objects.create(user=other_admin, role_id="administrator", scope=other_root)
    AuditEvent.objects.create(actor=other_admin, scope=other_scope, action="role.assigned")
    assert feed(client, root, actor="other-admin").data["total"] == 0
    for name, role, scope in (
        ("coordinator", "program-coordinator", program),
        ("teacher2", "instructor", offering),
        ("pupil", "student", offering),
    ):
        user = get_user_model().objects.create_user(name)
        RoleAssignment.objects.create(user=user, role_id=role, scope=scope)
        client.force_login(user)
        assert feed(client, root).status_code == 403
    client.force_login(other_admin)
    assert feed(client, root).status_code == 403
    client.logout()
    assert feed(client, root).status_code == 403
    assert client.get("/api/access/audit-feed/", {"scope": str(program.pk)}).status_code == 403


def test_audit_feed_search_and_ordering(institution):
    client, actor, root, _, offering = institution
    for action in ("z.created", "a.created", "unrelated"):
        AuditEvent.objects.create(actor=actor, scope=offering, action=action)
    response = client.get(
        "/api/access/audit-feed/", {"scope": str(root.pk), "search": "created", "ordering": "event"}
    )
    assert response.status_code == 200
    assert [entry["action"] for entry in response.data["results"]] == ["a.created", "z.created"]


def test_people_order_across_scoped_role_results(institution):
    client, _, root, _, offering = institution
    for username, first_name in (("aa", "Zane"), ("zz", "Ada")):
        user = get_user_model().objects.create_user(username, first_name=first_name)
        RoleAssignment.objects.create(user=user, scope=offering, role_id="student")
    response = client.get(
        "/api/access/dashboard/", {"scope": str(root.pk), "ordering": "person", "role": "student"}
    )
    assert response.status_code == 200
    assert [user["first_name"] for user in response.data["users"]] == ["Ada", "Zane"]
