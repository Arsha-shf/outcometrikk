import uuid

import pytest
from academic import policy
from academic.models import Department, Institution, PolicyDecision, Program
from academic.services import academic_service_provider
from access.models import AuditEvent, Role, RoleAssignment, Scope
from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from rest_framework.test import APIClient

from curriculum.controllers.policy_decisions import PolicyDecisionController
from curriculum.services import PolicyDecisionService

URL = "/api/v1/policy-decisions/"
QUESTIONS_URL = f"{URL}questions/"
LINKED_TEST = "libs/modules/scoring/scoring/tests/test_calc03_publications.py::test_publication_immutability_enforced"
ROUNDING_OPTION = "display_one_decimal_round_half_up"


def _client(user=None):
    c = APIClient()
    if user is not None:
        c.force_authenticate(user=user)
    return c


def _payload(program, **overrides):
    payload = {
        "program": str(program.pk),
        "question_key": policy.QUESTION_ROUNDING,
        "status": "approved",
        "expected_revision": 0,
        "selected_option": ROUNDING_OPTION,
        "effective_version": "calc-policy-v1",
        "rationale": "Confirmed by the program coordinator.",
        "linked_tests": [LINKED_TEST],
    }
    payload.update(overrides)
    return payload


@pytest.fixture
def dec_world(db):
    user_model = get_user_model()
    admin = user_model.objects.create_user("dec01_admin")
    coord = user_model.objects.create_user("dec01_coord")
    other_coord = user_model.objects.create_user("dec01_other_coord")
    student = user_model.objects.create_user("dec01_student")
    outsider = user_model.objects.create_user("dec01_outsider")

    root = Scope.objects.create(kind=Scope.Kind.INSTITUTION, label="DEC01 University")
    RoleAssignment.objects.create(user=admin, role=Role.objects.get(pk="administrator"), scope=root)
    inst = Institution.objects.create(pk=root.pk, code="DECU", name="DEC01 University")
    dept = Department.objects.create(institution=inst, code="CSE", name="Computer Engineering")
    program = Program.objects.create(
        department=dept,
        code="CSE-BS",
        title="B.S. in Computer Engineering",
        status=Program.Status.ACTIVE,
    )
    other_program = Program.objects.create(
        department=dept,
        code="EEE-BS",
        title="B.S. in Electrical Engineering",
        status=Program.Status.ACTIVE,
    )

    coordinator_role = Role.objects.get(pk="program-coordinator")
    RoleAssignment.objects.create(
        user=coord, role=coordinator_role, scope=Scope.objects.get(pk=program.pk)
    )
    RoleAssignment.objects.create(
        user=other_coord, role=coordinator_role, scope=Scope.objects.get(pk=other_program.pk)
    )
    RoleAssignment.objects.create(
        user=student, role=Role.objects.get(pk="student"), scope=Scope.objects.get(pk=program.pk)
    )
    return {
        "admin": admin,
        "coord": coord,
        "other_coord": other_coord,
        "student": student,
        "outsider": outsider,
        "inst": inst,
        "program": program,
        "other_program": other_program,
    }


def test_di_container_resolves_policy_decision_service():
    service = academic_service_provider.provide(PolicyDecisionService)
    assert isinstance(service, PolicyDecisionService)

    stub = object()
    assert PolicyDecisionController(service=stub).service is stub


def test_every_question_has_unique_options_and_matches_model_choices():
    assert set(policy.POLICY_QUESTION_OPTIONS) == set(PolicyDecision.Question.values)
    for options in policy.POLICY_QUESTION_OPTIONS.values():
        assert options
        assert len(set(options)) == len(options)


def test_coordinator_approves_and_decision_is_recorded_with_audit(dec_world):
    resp = _client(dec_world["coord"]).post(URL, _payload(dec_world["program"]), format="json")
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["revision"] == 1
    assert body["status"] == "approved"
    assert body["selected_option"] == ROUNDING_OPTION
    assert body["effective_version"] == "calc-policy-v1"
    assert body["supersedes"] is None
    assert str(body["decided_by"]) == str(dec_world["coord"].pk)

    decision = PolicyDecision.objects.get()
    assert decision.linked_tests == [LINKED_TEST]

    audit = AuditEvent.objects.filter(action="policy.decided").get()
    assert audit.actor.pk == dec_world["coord"].pk
    assert audit.scope.pk == dec_world["program"].pk
    assert audit.metadata["question_key"] == policy.QUESTION_ROUNDING
    assert audit.metadata["revision"] == 1


def test_administrator_can_decide(dec_world):
    resp = _client(dec_world["admin"]).post(URL, _payload(dec_world["program"]), format="json")
    assert resp.status_code == 201, resp.content


def test_deferral_keeps_the_question_explicitly_unresolved(dec_world):
    program = dec_world["program"]
    client = _client(dec_world["coord"])
    resp = client.post(
        URL,
        _payload(
            program,
            question_key=policy.QUESTION_RETAKE_ATTEMPT,
            status="deferred",
            selected_option="",
            effective_version="",
            linked_tests=[],
            rationale="Awaiting department board.",
        ),
        format="json",
    )
    assert resp.status_code == 201, resp.content
    assert resp.json()["status"] == "deferred"
    assert resp.json()["selected_option"] == ""
    assert resp.json()["effective_version"] == ""

    rows = {
        r["question_key"]: r for r in client.get(QUESTIONS_URL, {"program": str(program.pk)}).json()
    }
    assert len(rows) == 5
    assert rows[policy.QUESTION_RETAKE_ATTEMPT]["state"] == "deferred"
    assert rows[policy.QUESTION_RETAKE_ATTEMPT]["current_revision"] == 1
    for key, row in rows.items():
        if key != policy.QUESTION_RETAKE_ATTEMPT:
            assert row["state"] == "proposed"
            assert row["current"] is None
            assert row["current_revision"] == 0


def test_questions_endpoint_reports_every_question_as_proposed_when_nothing_decided(dec_world):
    resp = _client(dec_world["coord"]).get(QUESTIONS_URL, {"program": str(dec_world["program"].pk)})
    assert resp.status_code == 200
    rows = resp.json()
    assert [r["question_key"] for r in rows] == list(PolicyDecision.Question.values)
    for row in rows:
        assert row["state"] == "proposed"
        assert row["current"] is None
        assert row["default_proposal"] == row["options"][0]


@pytest.mark.parametrize(
    "overrides",
    [
        {"linked_tests": []},
        {"linked_tests": ["tbd"]},
        {"selected_option": "made_up_option"},
        {"selected_option": ""},
        {"selected_option": "latest_approved_attempt"},  # belongs to another question
        {"effective_version": ""},
        {"status": "deferred"},  # deferred must not carry an option, version or tests
        {"status": "maybe"},
        {"question_key": "not_a_question"},
        {"expected_revision": -1},
    ],
    ids=[
        "approved-without-tests",
        "malformed-test-id",
        "unknown-option",
        "blank-option",
        "option-from-other-question",
        "blank-effective-version",
        "deferred-with-approval-fields",
        "unknown-status",
        "unknown-question",
        "negative-revision",
    ],
)
def test_invalid_input_is_rejected_and_nothing_is_recorded(dec_world, overrides):
    resp = _client(dec_world["coord"]).post(
        URL, _payload(dec_world["program"], **overrides), format="json"
    )
    assert resp.status_code == 400, resp.content
    assert PolicyDecision.objects.count() == 0
    assert not AuditEvent.objects.filter(action="policy.decided").exists()


def test_stale_revision_conflicts_and_revisions_chain(dec_world):
    program = dec_world["program"]
    client = _client(dec_world["coord"])

    first = client.post(URL, _payload(program), format="json")
    assert first.status_code == 201

    stale = client.post(URL, _payload(program, rationale="stale attempt"), format="json")
    assert stale.status_code == 409
    assert stale.json()["code"] == "revision_conflict"
    assert PolicyDecision.objects.count() == 1

    # Another question has its own revision counter.
    other = client.post(
        URL,
        _payload(
            program,
            question_key=policy.QUESTION_EXCUSAL_WITHDRAWAL,
            selected_option="exempt_removes_weight",
        ),
        format="json",
    )
    assert other.status_code == 201
    assert other.json()["revision"] == 1

    # Revisiting the first decision creates revision 2 that supersedes revision 1.
    second = client.post(
        URL,
        _payload(
            program,
            status="deferred",
            selected_option="",
            effective_version="",
            linked_tests=[],
            expected_revision=1,
            rationale="Reopened pending review.",
        ),
        format="json",
    )
    assert second.status_code == 201, second.content
    assert second.json()["revision"] == 2
    assert str(second.json()["supersedes"]) == str(first.json()["id"])

    history = client.get(
        URL, {"program": str(program.pk), "question_key": policy.QUESTION_ROUNDING}
    ).json()["results"]
    assert [row["revision"] for row in history] == [2, 1]
    assert PolicyDecision.objects.count() == 3
    assert AuditEvent.objects.filter(action="policy.decided").count() == 3


@pytest.mark.parametrize("who", ["other_coord", "student", "outsider"])
def test_scope_denial_blocks_read_and_write(dec_world, who):
    program = dec_world["program"]
    client = _client(dec_world[who])
    assert client.post(URL, _payload(program), format="json").status_code == 403
    assert client.get(URL, {"program": str(program.pk)}).status_code == 403
    assert client.get(QUESTIONS_URL, {"program": str(program.pk)}).status_code == 403
    assert PolicyDecision.objects.count() == 0
    assert not AuditEvent.objects.filter(action="policy.decided").exists()


def test_unauthenticated_and_missing_scope_are_denied(dec_world):
    assert _client().post(URL, _payload(dec_world["program"]), format="json").status_code in (
        401,
        403,
    )
    assert _client(dec_world["coord"]).get(URL).status_code == 403


def test_service_reauthorizes_independently_of_the_controller(dec_world):
    with pytest.raises(PermissionDenied):
        PolicyDecisionService().decide(
            actor=dec_world["student"],
            program=dec_world["program"],
            question_key=policy.QUESTION_ROUNDING,
            status="approved",
            expected_revision=0,
            selected_option=ROUNDING_OPTION,
            effective_version="calc-policy-v1",
            linked_tests=[LINKED_TEST],
        )
    assert PolicyDecision.objects.count() == 0


def test_policy_decision_immutability_enforced(dec_world):
    decision = PolicyDecisionService().decide(
        actor=dec_world["coord"],
        program=dec_world["program"],
        question_key=policy.QUESTION_ROUNDING,
        status="approved",
        expected_revision=0,
        selected_option=ROUNDING_OPTION,
        effective_version="calc-policy-v1",
        linked_tests=[LINKED_TEST],
    )

    decision.rationale = "edited"
    with pytest.raises(ValidationError, match="immutable"):
        decision.save()

    with pytest.raises(ValidationError):
        PolicyDecision.objects.filter(pk=decision.pk).update(rationale="edited")

    with pytest.raises(ProtectedError):
        decision.delete()


@pytest.mark.parametrize("bad", ["not-a-uuid", "", "123"])
def test_malformed_program_id_is_denied_not_a_server_error(dec_world, bad):
    client = _client(dec_world["coord"])
    assert client.get(URL, {"program": bad}).status_code == 403
    assert client.get(QUESTIONS_URL, {"program": bad}).status_code == 403
    resp = client.post(URL, {**_payload(dec_world["program"]), "program": bad}, format="json")
    assert resp.status_code == 403


def test_service_rejects_malformed_program_id(dec_world):
    with pytest.raises(ValidationError):
        PolicyDecisionService().list_for_program(program_id="not-a-uuid", actor=dec_world["coord"])


def test_database_backs_up_revision_uniqueness_and_status_rules(dec_world):
    base = {
        "program": dec_world["program"],
        "question_key": policy.QUESTION_ROUNDING,
        "decided_by": dec_world["coord"],
    }
    rev1 = PolicyDecision.objects.create(revision=1, status="deferred", **base)

    with pytest.raises(IntegrityError), transaction.atomic():
        PolicyDecision.objects.create(revision=1, status="deferred", **base)

    with pytest.raises(IntegrityError), transaction.atomic():
        PolicyDecision.objects.create(
            revision=2,
            status="approved",
            selected_option="",
            effective_version="",
            supersedes=rev1,
            **base,
        )

    with pytest.raises(IntegrityError), transaction.atomic():
        PolicyDecision.objects.create(revision=2, status="deferred", supersedes=None, **base)


def test_post_ignores_query_param_scope_to_prevent_cross_program_oracle(dec_world):
    coord_client = _client(dec_world["coord"])
    url_with_query = f"{URL}?program={dec_world['program'].pk}"

    for target_id in (str(dec_world["other_program"].pk), str(uuid.uuid4())):
        payload = {**_payload(dec_world["program"]), "program": target_id}
        resp = coord_client.post(url_with_query, payload, format="json")
        assert resp.status_code == 403, resp.content


def test_non_program_scope_uuid_is_rejected_for_admin_reads(dec_world):
    admin_client = _client(dec_world["admin"])
    inst_id = str(dec_world["inst"].pk)
    assert admin_client.get(QUESTIONS_URL, {"program": inst_id}).status_code == 400
    assert admin_client.get(URL, {"program": inst_id}).status_code == 400


def test_invalid_input_returns_400_before_revision_conflict_check(dec_world):
    program = dec_world["program"]
    client = _client(dec_world["coord"])
    assert client.post(URL, _payload(program), format="json").status_code == 201

    resp = client.post(
        URL,
        _payload(program, expected_revision=0, selected_option="made_up_option"),
        format="json",
    )
    assert resp.status_code == 400, resp.content

    with pytest.raises(ValidationError):
        PolicyDecisionService().decide(
            actor=dec_world["coord"],
            program=program,
            question_key=policy.QUESTION_ROUNDING,
            status="deferred",
            expected_revision=1,
            linked_tests=["   "],
        )


@pytest.mark.parametrize(
    "bad_node_id",
    [
        "../academic/test_calc03_publications.py::test_publication_immutability_enforced",
        "/etc/passwd.py::test_x",
        "academic/../../test_x.py::test_x",
    ],
)
def test_path_traversal_in_linked_tests_is_rejected(dec_world, bad_node_id):
    resp = _client(dec_world["coord"]).post(
        URL, _payload(dec_world["program"], linked_tests=[bad_node_id]), format="json"
    )
    assert resp.status_code == 400, resp.content


def test_model_clean_rejects_deferred_with_linked_tests(dec_world):
    decision = PolicyDecision(
        program=dec_world["program"],
        question_key=policy.QUESTION_ROUNDING,
        revision=1,
        status="deferred",
        linked_tests=[LINKED_TEST],
        decided_by=dec_world["coord"],
    )
    with pytest.raises(ValidationError):
        decision.full_clean()


class TestClassNodeIdSupport:
    def test_method_resolves(self):
        assert True


def test_check_policy_tests_supports_class_node_ids_and_ignores_superseded_revisions(dec_world):
    service = PolicyDecisionService()
    common = {
        "actor": dec_world["coord"],
        "program": dec_world["program"],
        "question_key": policy.QUESTION_ROUNDING,
        "status": "approved",
        "effective_version": "calc-policy-v1",
        "selected_option": ROUNDING_OPTION,
    }
    service.decide(
        expected_revision=0,
        linked_tests=[
            "libs/modules/scoring/scoring/tests/test_calc03_publications.py::test_does_not_exist"
        ],
        **common,
    )
    service.decide(
        expected_revision=1,
        linked_tests=[
            "libs/modules/curriculum/curriculum/tests/test_dec01_policy_decisions.py::TestClassNodeIdSupport::test_method_resolves"
        ],
        **common,
    )
    call_command("check_policy_tests")


def test_deferred_question_can_later_be_approved(dec_world):
    program = dec_world["program"]
    client = _client(dec_world["coord"])
    deferred = client.post(
        URL,
        _payload(
            program,
            status="deferred",
            selected_option="",
            effective_version="",
            linked_tests=[],
        ),
        format="json",
    )
    assert deferred.status_code == 201

    approved = client.post(URL, _payload(program, expected_revision=1), format="json")
    assert approved.status_code == 201, approved.content
    assert approved.json()["revision"] == 2
    assert approved.json()["status"] == "approved"
    assert str(approved.json()["supersedes"]) == str(deferred.json()["id"])


def test_check_policy_tests_command_detects_missing_tests(dec_world):
    service = PolicyDecisionService()
    common = {
        "actor": dec_world["coord"],
        "program": dec_world["program"],
        "status": "approved",
        "expected_revision": 0,
        "effective_version": "calc-policy-v1",
    }
    service.decide(
        question_key=policy.QUESTION_ROUNDING,
        selected_option=ROUNDING_OPTION,
        linked_tests=[LINKED_TEST],
        **common,
    )
    call_command("check_policy_tests")  # existing test resolves

    service.decide(
        question_key=policy.QUESTION_RETAKE_ATTEMPT,
        selected_option="latest_approved_attempt",
        linked_tests=[
            "libs/modules/scoring/scoring/tests/test_calc03_publications.py::test_does_not_exist"
        ],
        **common,
    )
    with pytest.raises(CommandError, match="test_does_not_exist"):
        call_command("check_policy_tests")


@pytest.mark.parametrize(
    "file_part",
    [
        "libs/modules/curriculum/curriculum/models.py",
        "../apps/api/academic/models.py",
        "/etc/passwd",
    ],
)
def test_check_policy_tests_rejects_paths_outside_test_files(file_part):
    from academic.management.commands.check_policy_tests import _resolve_confined_path

    assert _resolve_confined_path(file_part) is None


@pytest.mark.parametrize(
    ("node_id", "expected"),
    [
        (
            "libs/modules/curriculum/curriculum/tests/test_policy.py::test_valid_node",
            True,
        ),
        (
            "libs/modules/curriculum/curriculum/tests/test_policy.py::TestPolicy::test_valid_node[param-1]",
            True,
        ),
        ("libs/modules/curriculum/curriculum/tests/test_policy.py::", False),
        ("libs/modules/curriculum/curriculum/tests/test_policy.py::test bad", False),
        ("libs/modules/curriculum/curriculum/tests/test_policy.py::test[param with space]", False),
    ],
)
def test_linked_test_node_id_validation_is_bounded(node_id, expected):
    from curriculum.policy import is_valid_linked_test_node_id

    assert is_valid_linked_test_node_id(node_id) is expected


def test_linked_test_node_id_validation_handles_repeated_user_characters():
    from curriculum.policy import is_valid_linked_test_node_id

    node_id = f"{'-' * 100_000}.py::{'A[' * 100_000}"
    assert not is_valid_linked_test_node_id(node_id)
