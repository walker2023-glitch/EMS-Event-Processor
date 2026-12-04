"""Neon transport and authorization: real PostgreSQL, signed JWT/JWKS, S3 emulator."""

import hashlib
import io
import os
from dataclasses import replace
from datetime import UTC, datetime
from uuid import uuid4

import jwt
import openpyxl
import pytest
from fastapi.testclient import TestClient

from ems_backend.app import create_app
from ems_backend.config import Settings
from ems_backend.gateway import BackendError
from ems_backend.neon_gateway import NeonIdentity
from ems_backend.processing import XLS, XLSX
from scripts.migrate_neon import apply
from tests.backend import test_vertical_slice as shared
from tests.backend.neon_support import ROOT, Issuer, database, services


@pytest.fixture(scope="module")
def neon_database():
    if not os.getenv("EMS_TEST_DATABASE_URL"):
        pytest.skip("Set EMS_TEST_DATABASE_URL for disposable local Neon-schema integration tests")
    with database() as dsn:
        yield dsn


@pytest.fixture
def api(neon_database):
    import psycopg

    with psycopg.connect(neon_database, autocommit=True) as conn:
        conn.execute(
            "truncate public.profiles,public.invitations,public.imports,public.events,"
            "public.import_events,public.resource_requests,public.issues,"
            'public.calendar_items,public.export_files,neon_auth."user" cascade'
        )
    with services(neon_database) as (settings, gateway, users, owner, issuer):
        gateway.test_issuer = issuer
        with TestClient(create_app(settings, gateway)) as client:
            yield client, gateway, users, owner


# Run the existing business acceptance scenarios unchanged through the Neon adapter.
@pytest.mark.parametrize(
    "scenario",
    [
        shared.test_idempotent_reupload_and_approval,
        shared.test_changed_import_preserves_planning_and_manual_calendar,
        shared.test_stale_preview_and_atomic_rollback,
        shared.test_viewer_cannot_edit_planning_calendar_or_issues,
        shared.test_calendar_types_filters_pagination_and_validation,
        shared.test_midnight_calendar_end_is_exclusive,
        shared.test_duplicate_candidates_require_explicit_decisions_and_preserve_both,
        shared.test_transaction_rolls_back_earlier_candidates_on_late_failure,
        shared.test_concurrent_approvals_are_idempotent,
        shared.test_request_limit_and_validation_do_not_echo_user_input,
        shared.test_existing_possible_matches_require_an_allowed_target,
        shared.test_auto_calendar_updates_same_item_when_reliable_event_time_changes,
    ],
    ids=lambda scenario: scenario.__name__,
)
def test_business_contract(api, tmp_path, scenario):
    import inspect

    arguments = {"api": api, "tmp_path": tmp_path}
    scenario(**{k: arguments[k] for k in inspect.signature(scenario).parameters})


@pytest.mark.parametrize("extension,mime", [("xlsx", XLSX), ("xls", XLS)])
def test_neon_end_to_end(api, extension, mime):
    client, gateway, users, owner = api
    auth = shared.header(users)
    assert client.get("/auth/me", headers=auth).json()["role"] == "admin"
    path = ROOT / f"tests/fixtures/sanitized_setup.{extension}"
    before = hashlib.sha256(path.read_bytes()).digest(), path.stat().st_mtime_ns
    record = shared.upload(api, extension=extension)
    assert record["storage_path"] == f"incoming/{record['id']}/source.{extension}"
    assert gateway.get(users["admin"], record["storage_path"]) == path.read_bytes()
    with pytest.raises(BackendError):
        gateway.get(users["viewer"], record["storage_path"])
    assert client.get("/exports", headers=shared.header(users, "viewer")).json()["total"] == 0
    shared.preview_approve(api, record)
    events = client.get("/events", headers=auth).json()
    assert events["total"] == 3 and events["fetched_at"]
    event = events["items"][0]
    patched = client.patch(
        f"/events/{event['id']}/planning",
        headers=shared.header(users, "editor"),
        json={"planning_notes": "Persistent local smoke note", "planning_status": "Confirmed"},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["updated_at"] > event["updated_at"]
    assert owner.execute(
        "select planning_notes from events where id=%s", (event["id"],)
    ).fetchone() == ("Persistent local smoke note",)
    files = client.get("/exports", headers=shared.header(users, "viewer")).json()["items"]
    assert len(files) == 2
    for export in files:
        url = f"/exports/{export['id']}/download"
        assert client.get(url).status_code == 401
        assert client.get(url, headers={"Authorization": "Bearer forged"}).status_code == 401
        downloaded = client.get(url, headers=shared.header(users, "viewer"))
        assert downloaded.status_code == 200
        book = openpyxl.load_workbook(io.BytesIO(downloaded.content))
        if export["file_type"] == "organized_workbook":
            assert book.sheetnames == ["Events", "Equipment Requests", "Equipment Summary"]
            assert sorted(r[4] for r in list(book["Equipment Summary"].values)[1:]) == [4, 5, 12]
        else:
            assert book.sheetnames == ["Issues"]
            assert book["Issues"].max_row == 3
        book.close()
    keys = [o["Key"] for o in gateway.client().list_objects_v2(Bucket="uploads")["Contents"]]
    assert sorted(keys) == sorted(
        [
            record["storage_path"],
            f"exports/{record['id']}/cleaned-events.xlsx",
            f"exports/{record['id']}/issues.xlsx",
        ]
    )
    assert (hashlib.sha256(path.read_bytes()).digest(), path.stat().st_mtime_ns) == before


def test_invitations_and_authoritative_identity_revocation(api):
    client, gateway, users, owner = api
    subject, email = str(uuid4()), "invitee@example.invalid"
    issuer = gateway.test_issuer
    token = issuer.token(subject, email)
    headers = {"Authorization": "Bearer " + token}
    owner.execute(
        'insert into neon_auth."user"(id,email,"emailVerified") values(%s,%s,true)',
        (subject, email),
    )
    assert client.get("/auth/me", headers=headers).status_code == 403
    invitation = client.post(
        "/auth/invitations", headers=shared.header(users), json={"email": email, "role": "editor"}
    )
    assert invitation.status_code == 201
    assert invitation.json()["delivery"] == "admin_link"
    assert client.get("/auth/me", headers=headers).status_code == 403
    assert client.post("/auth/accept-invitation", headers=headers).json()["role"] == "editor"
    assert client.get("/auth/me", headers=headers).status_code == 200
    owner.execute('update neon_auth."user" set banned=true where id=%s', (subject,))
    assert client.get("/auth/me", headers=headers).status_code == 401
    owner.execute(
        'update neon_auth."user" set banned=false,"emailVerified"=false where id=%s', (subject,)
    )
    assert client.get("/auth/me", headers=headers).status_code == 401


@pytest.mark.parametrize("role", ["viewer", "editor", "admin"])
def test_no_direct_writes_and_runtime_role(api, role):
    client, gateway, users, owner = api
    with (
        pytest.raises(BackendError) as rejected,
        gateway.connection(users[role]) as (conn, identity),
    ):
        assert conn.execute("select current_user as role").fetchone()["role"] == "ems_runtime"
        conn.execute("update public.profiles set role='admin'")
    assert rejected.value.status == 403
    if role != "admin":
        with pytest.raises(BackendError) as rejected:
            gateway.rpc(
                users[role], "register_import", {"p_filename": "fake.xlsx", "p_hash": "0" * 64}
            )
        assert rejected.value.status == 403


def test_deactivation_and_last_admin_protection(api):
    client, gateway, users, owner = api
    admin = client.get("/auth/me", headers=shared.header(users)).json()["id"]
    assert (
        client.patch(
            f"/auth/profiles/{admin}", headers=shared.header(users), json={"role": "viewer"}
        ).status_code
        == 409
    )
    viewer = client.get("/auth/me", headers=shared.header(users, "viewer")).json()["id"]
    owner.execute("update profiles set is_active=false where id=%s", (viewer,))
    assert client.get("/events", headers=shared.header(users, "viewer")).status_code == 403


@pytest.mark.parametrize(
    "change",
    [
        {"aud": "wrong"},
        {"iss": "https://wrong.invalid"},
        {"exp": 1},
        {"iat": 9999999999},
        {"emailVerified": False},
        {"banned": True},
        {"sub": ""},
    ],
)
def test_invalid_signed_jwt_is_rejected(change):
    issuer = Issuer("https://auth.example.invalid")

    class Keys:
        def get_signing_key_from_jwt(self, _token):
            return type("Key", (), {"key": issuer.key.public_key()})()

    identity = NeonIdentity(Settings(neon_auth_base_url=issuer.origin), Keys())
    with pytest.raises(BackendError) as error:
        identity.verify(issuer.token("subject", "user@example.invalid", **change))
    assert error.value.status == 401


def test_tampered_signature_and_missing_claims(api):
    client, gateway, users, owner = api
    forged = Issuer(gateway.test_issuer.origin).token("subject", "admin@example.invalid")
    assert client.get("/auth/me", headers={"Authorization": "Bearer " + forged}).status_code == 401
    missing = jwt.encode(
        {"sub": "fake", "exp": int(datetime.now(UTC).timestamp()) + 90},
        gateway.test_issuer.key,
        algorithm="EdDSA",
        headers={"kid": "local-test-only"},
    )
    assert client.get("/auth/me", headers={"Authorization": "Bearer " + missing}).status_code == 401


def test_migration_checksum_and_secrets_safe_config(api, monkeypatch):
    import tempfile
    from pathlib import Path

    from scripts import migrate_neon

    client, gateway, users, owner = api
    with tempfile.TemporaryDirectory() as folder:
        altered = Path(folder) / "001_backend.sql"
        altered.write_text("begin; select 1; commit;")
        monkeypatch.setattr(migrate_neon, "MIGRATIONS", [altered])
        with pytest.raises(ValueError, match="checksum"):
            apply(gateway.settings.database_url)
    settings = replace(
        gateway.settings,
        database_url="private-db-secret",
        aws_secret_access_key="private-s3-secret",
    )
    assert "private-db-secret" not in repr(settings) and "private-s3-secret" not in repr(settings)


def test_failed_export_retry_reuses_immutable_objects(api, monkeypatch):
    client, gateway, users, owner = api
    original_put = gateway.put
    once = [True]

    def fail_last_export(token, path, content, mime):
        if path.endswith("/issues.xlsx") and once[0]:
            once[0] = False
            raise BackendError(503, "storage_failure", "Fictional transient failure")
        return original_put(token, path, content, mime)

    monkeypatch.setattr(gateway, "put", fail_last_export)
    source = (ROOT / "tests/fixtures/sanitized_setup.xlsx").read_bytes()
    first = client.post(
        "/imports", headers=shared.header(users), files={"file": ("worksheet.xlsx", source, XLSX)}
    )
    assert first.status_code == 503
    objects = gateway.client().list_objects_v2(Bucket="uploads")["Contents"]
    original_etags = {item["Key"]: item["ETag"] for item in objects}
    assert len(original_etags) == 2
    retried = shared.upload(api)
    assert retried["status"] == "preview_ready"
    for item in gateway.client().list_objects_v2(Bucket="uploads")["Contents"]:
        if item["Key"] in original_etags:
            assert item["ETag"] == original_etags[item["Key"]]
    shared.preview_approve(api, retried)


def test_export_comparison_does_not_ignore_cell_or_style_changes():
    import zipfile

    from ems_backend.uploads import equivalent_export

    def archive(cell, modified):
        result = io.BytesIO()
        with zipfile.ZipFile(result, "w") as z:
            z.writestr("xl/worksheets/sheet1.xml", cell)
            z.writestr(
                "docProps/core.xml",
                '<p xmlns:d="http://purl.org/dc/terms/"><d:modified>'
                + modified
                + "</d:modified></p>",
            )
        return result.getvalue()

    assert equivalent_export(archive("same", "one"), archive("same", "two"))
    assert not equivalent_export(archive("original", "one"), archive("changed", "two"))
    assert not equivalent_export(b"bad zip", archive("same", "one"))


@pytest.mark.parametrize(
    "flags",
    [{"default": True}, {"name": "production"}, {"protected": True}, {"host": "other.neon.tech"}],
)
def test_migrations_refuse_wrong_host_or_default_branch(monkeypatch, flags):
    import httpx

    from scripts.migrate_neon import verify_target

    monkeypatch.setenv("NEON_PROJECT_ID", "restless-grass-51807778")
    monkeypatch.setenv("NEON_BRANCH_ID", "br-development")
    monkeypatch.setenv("NEON_API_KEY", "fictional-local-test-management-key")

    def handler(request):
        if "/branches/" in request.url.path:
            branch = {"id": "br-development", "name": "development", "default": False}
            branch.update({k: v for k, v in flags.items() if k != "host"})
            return httpx.Response(200, json={"branch": branch})
        return httpx.Response(
            200,
            json={
                "endpoints": [
                    {
                        "branch_id": "br-development",
                        "host": flags.get("host", "ep-development.neon.tech"),
                    }
                ]
            },
        )

    with pytest.raises(ValueError):
        verify_target(
            "postgresql://fictional@ep-development.neon.tech/neondb",
            httpx.Client(transport=httpx.MockTransport(handler)),
        )


def test_duplicate_skip_is_audited(api, tmp_path):
    from tests.fixture_factory import setup_rows, write_rows

    client, gateway, users, owner = api
    rows, breaks = setup_rows()
    for row in rows:
        if len(row) > 22 and isinstance(row[22], int):
            row[22] = None
        if len(row) > 6 and row[6] == "Second Gathering":
            row[6] = "Example Gathering"
    record = shared.upload(api, write_rows(tmp_path / "ambiguous.xlsx", rows, breaks).read_bytes())
    preview = client.get(f"/imports/{record['id']}/preview", headers=shared.header(users)).json()
    resolutions = [
        {"candidate_id": r["candidate"]["candidate_id"], "action": "skip"}
        for r in preview["items"]
        if r["classification"] == "possible_duplicate"
    ]
    assert len(resolutions) == 2
    result = client.post(
        f"/imports/{record['id']}/approve",
        headers=shared.header(users),
        json={"preview_version": preview["preview_version"], "resolutions": resolutions},
    )
    assert result.status_code == 200, result.text
    assert (
        owner.execute("select count(*) from duplicate_reviews where action='skip'").fetchone()[0]
        == 2
    )


def test_legacy_status_values_are_preserved(api):
    import psycopg

    _, gateway, _, _ = api
    shared.preview_approve(api, shared.upload(api))

    # Exercise the status upgrade in a disposable transaction, preserving the DB history.
    with psycopg.connect(gateway.settings.database_url) as conn:
        conn.execute("alter table events drop constraint events_planning_status_check")
        conn.execute("update events set planning_status='Complete'")
        count = conn.execute("select count(*) from events").fetchone()[0]
        assert count > 0
        conn.execute("alter table events add constraint events_planning_status_check check (true)")
        conn.execute("alter table events drop column legacy_planning_status")
        content = (ROOT / "migrations/shared/002_event_planning_status.sql").read_text()
        conn.execute(content[content.index("begin;") + 6 : content.rindex("commit;")])
        assert (
            conn.execute(
                "select count(*) from events where planning_status='Needs discussion' "
                "and legacy_planning_status='Complete'"
            ).fetchone()[0]
            == count
        )
        conn.rollback()
