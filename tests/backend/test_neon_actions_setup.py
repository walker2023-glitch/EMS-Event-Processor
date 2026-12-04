"""Fail-closed workflow guards and safe reporting; no hosted credentials needed."""

import json
import logging
from pathlib import Path

import httpx
import pytest

from scripts import neon_development_setup as setup
from scripts.neon_safety import SetupFailure
from scripts.smoke_neon_hosted import fixture_workbook

BRANCH = {
    "id": "br-ci-development",
    "project_id": setup.PROJECT,
    "name": "development",
    "default": False,
    "protected": False,
}
ROOT = Path(__file__).resolve().parents[2]


def context():
    return {
        "GITHUB_ACTIONS": "true",
        "GITHUB_EVENT_NAME": "workflow_dispatch",
        "GITHUB_REPOSITORY": setup.REPOSITORY,
        "GITHUB_REF": setup.GIT_REF,
        "CONFIRM_NEON_TARGET": "development",
        "NEON_API_KEY": "fictional-private-key",
    }


@pytest.mark.parametrize(
    "field,value",
    [
        ("name", "production"),
        ("default", True),
        ("protected", True),
        ("primary", True),
        ("project_id", "another-project"),
        ("default", None),
        ("protected", None),
        ("id", "br/../production"),
    ],
)
def test_branch_guard_rejects_unsafe_or_unknown_targets(field, value):
    with pytest.raises(SetupFailure):
        setup.checked_branch({**BRANCH, field: value})


@pytest.mark.parametrize(
    "field,value",
    [
        ("GITHUB_EVENT_NAME", "push"),
        ("GITHUB_EVENT_NAME", "pull_request"),
        ("GITHUB_REF", "refs/heads/main"),
        ("GITHUB_REPOSITORY", "fork/EMS-Event-Processor"),
        ("NEON_API_KEY", ""),
        ("CONFIRM_NEON_TARGET", "production"),
        ("RUNNER_DEBUG", "1"),
    ],
)
def test_workflow_context_rejects_other_sources(field, value):
    with pytest.raises(SetupFailure):
        setup.actions_context({**context(), field: value})


def test_valid_context_and_branch():
    setup.actions_context(context())
    assert setup.checked_branch(BRANCH) == BRANCH["id"]


@pytest.mark.parametrize(
    "state", ["missing", "default", "protected", "unknown-protection", "wrong-project"]
)
def test_rejected_target_never_reaches_a_mutation(state):
    seen = []

    def handler(request):
        seen.append(request.method)
        if request.url.path.endswith("/projects/" + setup.PROJECT):
            return httpx.Response(200, json={"project": {"id": setup.PROJECT}})
        branch = dict(BRANCH)
        if state == "default":
            branch["default"] = True
        if state == "protected":
            branch["protected"] = True
        if state == "unknown-protection":
            del branch["protected"]
        if state == "wrong-project":
            branch["project_id"] = "other"
        return httpx.Response(200, json={"branches": [] if state == "missing" else [branch]})

    manager = setup.NeonDevelopment(
        "fictional-private-key", httpx.Client(transport=httpx.MockTransport(handler))
    )
    with pytest.raises(SetupFailure):
        manager.select_target()
    assert all(method == "GET" for method in seen)


def test_public_bucket_is_never_replaced_or_deleted():
    seen = []

    def handler(request):
        seen.append(request.method)
        if request.url.path.endswith("/storage"):
            return httpx.Response(
                200,
                json={
                    "enabled": True,
                    "force_path_style": True,
                    "s3_endpoint": "https://br-ci-development.storage.aws.neon.tech",
                    "region": "us-east-2",
                },
            )
        return httpx.Response(
            200, json={"buckets": [{"name": "uploads", "access_level": "public_read"}]}
        )

    manager = setup.NeonDevelopment(
        "fictional-private-key", httpx.Client(transport=httpx.MockTransport(handler))
    )
    manager.branch_id = BRANCH["id"]
    with pytest.raises(SetupFailure, match="not-private"):
        manager.provision_bucket()
    assert seen == ["GET", "GET"]


def test_provisioning_and_cleanup_only_use_verified_branch_paths():
    calls = []
    created = {"auth": False, "bucket": False}

    def handler(request):
        calls.append(request)
        suffix = request.url.path.split("/projects/" + setup.PROJECT)[1]
        if suffix == "":
            return httpx.Response(200, json={"project": {"id": setup.PROJECT}})
        if suffix == "/branches":
            return httpx.Response(200, json={"branches": [BRANCH]})
        prefix = "/branches/" + BRANCH["id"]
        if suffix == prefix:
            return httpx.Response(200, json={"branch": BRANCH})
        route = suffix.removeprefix(prefix)
        if route == "/auth":
            if request.method == "POST":
                created["auth"] = True
            if not created["auth"]:
                return httpx.Response(404)
            return httpx.Response(
                200,
                json={
                    "branch_id": BRANCH["id"],
                    "db_name": "neondb",
                    "auth_provider": "better_auth",
                    "base_url": "https://ci.neon.tech/neondb/auth",
                    "jwks_url": "https://ci.neon.tech/neondb/auth/.well-known/jwks.json",
                },
            )
        if route == "/storage":
            return httpx.Response(
                200,
                json={
                    "enabled": True,
                    "force_path_style": True,
                    "s3_endpoint": "https://br-ci-development.storage.aws.neon.tech",
                    "region": "us-east-2",
                },
            )
        if route == "/buckets":
            if request.method == "POST":
                assert json.loads(request.content) == {"name": "uploads", "access_level": "private"}
                created["bucket"] = True
            return httpx.Response(
                200,
                json={
                    "buckets": [{"name": "uploads", "access_level": "private"}]
                    if created["bucket"]
                    else []
                },
            )
        if route == "/credentials":
            body = json.loads(request.content)
            assert body["scopes"] == ["storage:read", "storage:write"] and body["expires_at"]
            return httpx.Response(
                201,
                json={
                    "branch_id": BRANCH["id"],
                    "token_id": "fictional-storage-access",
                    "s3_secret_access_key": "fictional-storage-secret",
                },
            )
        if route == "/credentials/fictional-storage-access" and request.method == "DELETE":
            return httpx.Response(204)
        return httpx.Response(500)

    manager = setup.NeonDevelopment(
        "fictional-private-key", httpx.Client(transport=httpx.MockTransport(handler))
    )
    manager.select_target()
    manager.provision_auth()
    manager.provision_bucket()
    manager.storage_credential()
    manager.revoke()
    writes = [r for r in calls if r.method != "GET"]
    assert len(writes) == 4
    assert all(f"/projects/{setup.PROJECT}/branches/{BRANCH['id']}/" in r.url.path for r in writes)
    with pytest.raises(SetupFailure):
        manager.mutate("DELETE", "/auth")


@pytest.mark.parametrize(
    "uri",
    [
        "postgresql://owner:secret@ep-production.aws.neon.tech/neondb?sslmode=require",
        "postgresql://owner:secret@ep-development.aws.neon.tech/production?sslmode=require",
        "postgresql://owner:secret@ep-development.aws.neon.tech/neondb?sslmode=disable",
    ],
)
def test_database_uri_is_bound_to_expected_branch_endpoint(uri):
    def handler(request):
        path = request.url.path
        if path.endswith("/databases"):
            return httpx.Response(
                200, json={"databases": [{"name": "neondb", "owner_name": "neondb_owner"}]}
            )
        if path.endswith("/endpoints"):
            return httpx.Response(
                200,
                json={
                    "endpoints": [
                        {
                            "id": "ep-development",
                            "branch_id": BRANCH["id"],
                            "type": "read_write",
                            "host": "ep-development.aws.neon.tech",
                        }
                    ]
                },
            )
        assert request.url.params["branch_id"] == BRANCH["id"]
        return httpx.Response(200, json={"uri": uri})

    manager = setup.NeonDevelopment(
        "fictional-private-key", httpx.Client(transport=httpx.MockTransport(handler))
    )
    manager.branch_id = BRANCH["id"]
    with pytest.raises(SetupFailure):
        manager.database_urls()


def test_main_reports_only_safe_diagnostics(monkeypatch, capsys, tmp_path):
    marker = "fictional-private-value-never-output"

    def broken(results):
        print(marker)
        raise RuntimeError(marker)

    monkeypatch.setattr(setup, "run", broken)
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    previous = logging.root.manager.disable
    try:
        assert setup.main() == 1
    finally:
        logging.disable(previous)
    output = capsys.readouterr()
    assert marker not in output.out + output.err + summary.read_text()
    assert "FAILED / INCOMPLETE" in summary.read_text()
    assert (
        "::error title=Neon development verification::Setup: "
        "unexpected-provider-or-database-error" in output.out
    )


def test_workflow_is_manual_only_and_neon_key_is_secret_bound():
    import yaml

    # BaseLoader avoids YAML 1.1 treating the workflow's on key as a boolean.
    path = ROOT / ".github/workflows/neon-development-setup.yml"
    text = path.read_text()
    config = yaml.load(text, Loader=yaml.BaseLoader)
    assert set(config["on"]) == {"workflow_dispatch"}
    assert config["permissions"] == {"contents": "read"}
    assert config["concurrency"]["cancel-in-progress"] == "false"
    steps = config["jobs"]["setup-development"]["steps"]
    binding = [s for s in steps if "NEON_API_KEY" in s.get("env", {})]
    assert len(binding) == 1
    assert binding[0]["env"]["NEON_API_KEY"] == "${{ secrets.NEON_API_KEY }}"
    assert binding[0]["run"] == "python -m scripts.neon_development_setup"
    assert "upload-artifact" not in text and "pull_request" not in config["on"]
    assert "GITHUB_OUTPUT" not in text and "GITHUB_ENV" not in text
    assert "persist-credentials: false" in text


def test_hosted_fixture_identity_is_unique_but_keeps_parser_behavior():
    from ems_backend.config import Settings
    from ems_backend.processing import process

    marker = "a1b2c3d4" + ("1" * 24)
    first = process(fixture_workbook(marker), ".xlsx", Settings(), "ci-source.xlsx")
    second = process(
        fixture_workbook(marker, ambiguous=True), ".xlsx", Settings(), "ci-duplicate.xlsx"
    )
    assert first["counts"] == {"events": 3, "resource_requests": 5, "summary_rows": 3, "issues": 2}
    assert len(second["candidates"]) == 3
    assert all(marker in item["source"]["event_name"] for item in first["candidates"])
    for a, b in zip(first["candidates"], second["candidates"], strict=True):
        assert a["source"]["event_name"] == b["source"]["event_name"]
        assert not set(a["match_keys"]).intersection(b["match_keys"])


def test_unknown_sensitive_diagnostic_is_not_reported(capsys, monkeypatch):
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    setup.report({}, "fictional-sensitive-diagnostic")
    assert "fictional-sensitive-diagnostic" not in capsys.readouterr().out


def test_full_hosted_smoke_code_with_disposable_local_services(monkeypatch):
    import os
    from dataclasses import replace

    from scripts import smoke_neon_hosted
    from tests.backend.neon_support import database, services

    if not os.getenv("EMS_TEST_DATABASE_URL"):
        pytest.skip("Set EMS_TEST_DATABASE_URL to verify the full runner against local substitutes")
    with (
        database() as dsn,
        services(dsn, s3_http=True) as (settings, gateway, users, _owner, _issuer),
    ):
        settings = replace(settings, database_url_unpooled=dsn)

        def local_signin(_settings, role):
            token = users[role]
            return token, gateway.identity.verify(token)

        monkeypatch.setattr(smoke_neon_hosted, "authenticate", local_signin)
        with httpx.Client(timeout=30) as external:
            smoke_neon_hosted.readiness(settings, gateway, external)
        smoke_neon_hosted.smoke(settings, gateway, lambda: None)
