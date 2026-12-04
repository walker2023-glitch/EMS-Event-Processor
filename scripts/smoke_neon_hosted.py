"""Real development Neon services; runner-hosted FastAPI, never Vercel evidence.

No synthetic users, fabricated JWTs, email-verification bypass, reset, or cleanup
of existing application data. Test accounts must already be verified in Auth.
"""

import hashlib
import io
import os
import socket
import threading
import time
from pathlib import Path
from uuid import uuid4

from scripts.neon_safety import SetupFailure

ROOT = Path(__file__).resolve().parents[1]


def require(condition, code):
    if not condition:
        raise SetupFailure(code)


def readiness(settings, gateway, client):
    jwks = client.get(settings.neon_auth_jwks_url)
    require(jwks.status_code == 200 and jwks.json().get("keys"), "hosted-jwks-unavailable")
    gateway.client().head_bucket(Bucket="uploads")


def authenticate(settings, role):
    import httpx

    from ems_backend.neon_gateway import NeonIdentity

    prefix = "NEON_SMOKE_" + role.upper()
    email, password = os.getenv(prefix + "_EMAIL", ""), os.getenv(prefix + "_PASSWORD", "")
    require(bool(email and password), "missing-verified-smoke-account-secrets")
    # The management key is never sent to the Auth service.
    with httpx.Client(timeout=30, follow_redirects=False) as auth:
        response = auth.post(
            settings.neon_auth_base_url + "/sign-in/email",
            json={
                "email": email,
                "password": password,
            },
        )
        require(response.status_code == 200, "hosted-auth-sign-in-failed")
        session = auth.get(settings.neon_auth_base_url + "/get-session")
        require(session.status_code == 200, "hosted-auth-session-failed")
        data = session.json()
        token = session.headers.get("set-auth-jwt") or data.get("session", {}).get("token", "")
        require(isinstance(token, str) and len(token.split(".")) == 3, "hosted-auth-jwt-missing")
        claims = NeonIdentity(settings).verify(token)
        require(claims["email"].casefold() == email.casefold(), "hosted-auth-account-mismatch")
        # Cookie session is closed locally. No Auth policy or verification flags change.
        return token, claims


def bootstrap(settings, gateway, token, claims, role, guard):
    import psycopg

    guard()
    with psycopg.connect(settings.database_url_unpooled, connect_timeout=15) as conn:
        profile = conn.execute(
            "select external_subject,role,is_active from public.profiles "
            "where lower(email)=lower(%s) or external_subject=%s",
            (claims["email"], claims["sub"]),
        ).fetchone()
        if profile:
            require(
                profile == (claims["sub"], role, True),
                "existing-smoke-membership-needs-owner-review",
            )
            return
        pending = conn.execute(
            "select role,(expires_at>now()) from public.invitations "
            "where lower(email)=lower(%s) and accepted_at is null and revoked_at is null",
            (claims["email"],),
        ).fetchone()
        if pending:
            require(pending == (role, True), "existing-smoke-invitation-needs-owner-review")
        else:
            conn.execute(
                "insert into public.invitations(email,role) values(%s,%s)", (claims["email"], role)
            )
    guard()
    gateway.rpc(token, "accept_invitation", {})


def fixture_workbook(marker, *, ambiguous=False):
    import openpyxl

    source = ROOT / "tests/fixtures/sanitized_setup.xlsx"
    book = openpyxl.load_workbook(source)
    offset = int(marker[:8], 16) * 10000 + (100000000000000 if ambiguous else 0)
    try:
        for sheet in book:
            for row in sheet:
                for cell in row:
                    if cell.column == 23 and isinstance(cell.value, int):
                        cell.value += offset
                    elif cell.value in {"Example Gathering", "Second Gathering"}:
                        cell.value = "EMS CI " + marker + " " + cell.value
                    elif ambiguous and cell.value == "Example Contact 555-0100":
                        cell.value = "CI duplicate review " + marker
        result = io.BytesIO()
        book.save(result)
        return result.getvalue()
    finally:
        book.close()


def smoke(settings, gateway, guard):
    import httpx
    import openpyxl
    import uvicorn

    from ems_backend.app import create_app
    from ems_backend.gateway import BackendError
    from ems_backend.processing import XLSX

    accounts = {}
    for role in ("admin", "viewer"):
        token, claims = authenticate(settings, role)
        bootstrap(settings, gateway, token, claims, role, guard)
        accounts[role] = {"Authorization": "Bearer " + token}
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    server = uvicorn.Server(
        uvicorn.Config(create_app(settings, gateway), log_level="critical", access_log=False)
    )
    worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
    worker.start()
    source_path = ROOT / "tests/fixtures/sanitized_setup.xlsx"
    before = hashlib.sha256(source_path.read_bytes()).digest(), source_path.stat().st_mtime_ns
    try:
        deadline = time.monotonic() + 15
        while not server.started and time.monotonic() < deadline:
            time.sleep(0.05)
        require(server.started, "runner-api-did-not-start")
        with httpx.Client(
            base_url=f"http://127.0.0.1:{listener.getsockname()[1]}", timeout=120
        ) as api:

            def request(method, path, role="admin", expected=200, **kwargs):
                response = api.request(
                    method, path, headers=accounts[role] if role else {}, **kwargs
                )
                require(response.status_code == expected, "hosted-api-workflow-failed")
                return response

            request("GET", "/auth/me")
            request("GET", "/auth/me", role="viewer")
            guard()
            marker = uuid4().hex
            content = fixture_workbook(marker)
            record = request(
                "POST", "/imports", expected=201, files={"file": ("ci-source.xlsx", content, XLSX)}
            ).json()
            require(record["status"] == "preview_ready", "hosted-import-not-ready")
            require(
                gateway.get(accounts["admin"]["Authorization"][7:], record["storage_path"])
                == content,
                "hosted-source-bytes-changed",
            )
            try:
                gateway.get(accounts["viewer"]["Authorization"][7:], record["storage_path"])
            except BackendError as exc:
                require(exc.status in {403, 404}, "unexpected-private-source-denial")
            else:
                raise SetupFailure("viewer-read-private-original")
            anonymous = httpx.get(
                settings.aws_endpoint_url_s3 + "/uploads/" + record["storage_path"], timeout=30
            )
            require(anonymous.status_code in {401, 403}, "anonymous-object-download-not-denied")
            preview = request("GET", f"/imports/{record['id']}/preview").json()
            require(
                preview["counts"]["new"] == 3 and len(preview["issues"]) == 2,
                "hosted-preview-counts-mismatch",
            )
            preapproval = request("GET", f"/exports?import_id={record['id']}", role="viewer").json()
            require(not preapproval["items"], "viewer-saw-preapproval-exports")
            guard()
            approval = request(
                "POST",
                f"/imports/{record['id']}/approve",
                json={"preview_version": preview["preview_version"]},
            ).json()
            require(approval["events_applied"] == 3, "hosted-approval-count-mismatch")
            events = request("GET", f"/events?import_id={record['id']}", role="viewer").json()[
                "items"
            ]
            require(len(events) == 3, "hosted-events-not-persisted")
            event = events[0]
            note = "Hosted CI planning note " + marker
            guard()
            request(
                "PATCH",
                f"/events/{event['id']}/planning",
                json={"planning_status": "Ready to plan", "planning_notes": note},
            )
            request(
                "PATCH",
                f"/events/{event['id']}/planning",
                role="viewer",
                expected=403,
                json={"planning_notes": "denied"},
            )
            saved = request("GET", f"/events/{event['id']}", role="viewer").json()
            require(
                saved["planning_notes"] == note and saved["planning_status"] == "Ready to plan",
                "hosted-cross-user-planning-not-persisted",
            )
            repeated = request(
                "POST", "/imports", expected=201, files={"file": ("ci-source.xlsx", content, XLSX)}
            ).json()
            require(repeated["id"] == record["id"], "hosted-import-not-idempotent")
            # Same uniquely named CI occurrences with conflicting identities require
            # explicit duplicate matches; staff events are never selected or edited.
            guard()
            second = request(
                "POST",
                "/imports",
                expected=201,
                files={
                    "file": ("ci-duplicate.xlsx", fixture_workbook(marker, ambiguous=True), XLSX)
                },
            ).json()
            duplicate = request("GET", f"/imports/{second['id']}/preview").json()
            require(
                duplicate["counts"]["possible_duplicate"] == 3,
                "hosted-duplicate-preview-not-ambiguous",
            )
            resolutions = []
            for item in duplicate["items"]:
                require(len(item["possible_matches"]) == 1, "hosted-duplicate-target-not-unique")
                require(
                    item["possible_matches"][0] in {e["id"] for e in events},
                    "hosted-duplicate-target-not-ci-owned",
                )
                resolutions.append(
                    {
                        "candidate_id": item["candidate"]["candidate_id"],
                        "action": "match",
                        "event_id": item["possible_matches"][0],
                    }
                )
            guard()
            request(
                "POST",
                f"/imports/{second['id']}/approve",
                json={"preview_version": duplicate["preview_version"], "resolutions": resolutions},
            )
            require(
                request("GET", f"/events/{event['id']}", role="viewer").json()["planning_notes"]
                == note,
                "hosted-duplicate-review-lost-notes",
            )
            files = request("GET", f"/exports?import_id={record['id']}", role="viewer").json()[
                "items"
            ]
            require(
                {f["file_type"] for f in files} == {"organized_workbook", "issues_workbook"},
                "hosted-workbooks-missing",
            )
            for file in files:
                path = f"/exports/{file['id']}/download"
                request("GET", path, role=None, expected=401)
                downloaded = request("GET", path, role="viewer")
                book = openpyxl.load_workbook(io.BytesIO(downloaded.content))
                try:
                    expected = (
                        ["Issues"]
                        if file["file_type"] == "issues_workbook"
                        else ["Events", "Equipment Requests", "Equipment Summary"]
                    )
                    require(book.sheetnames == expected, "hosted-workbook-format-mismatch")
                finally:
                    book.close()
            require(
                (hashlib.sha256(source_path.read_bytes()).digest(), source_path.stat().st_mtime_ns)
                == before,
                "source-fixture-changed",
            )
    finally:
        server.should_exit = True
        worker.join(timeout=15)
        listener.close()
