"""Manual Actions-only setup. Secrets stay in process memory, never files or outputs.

Management endpoints follow Neon's v2 OpenAPI. No CLI env pull/deploy, production
branch mutation, Vercel operation, or reset/delete of application data is exposed.
"""

import contextlib
import io
import logging
import os
import re
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

from scripts.neon_safety import SAFE_DIAGNOSTICS, SetupFailure

PROJECT = "restless-grass-51807778"
BRANCH_NAME = "development"
DATABASE = "neondb"
REPOSITORY = "walker2023-glitch/EMS-Event-Processor"
GIT_REF = "refs/heads/codex/ems-neon-migration"
ROOT = Path(__file__).resolve().parents[1]
API_BASE = "https://console.neon.tech/api/v2"
PHASES = (
    "Actions context and secret availability",
    "Project and development branch verification",
    "Managed Better Auth provisioning",
    "Private uploads bucket provisioning",
    "Development database migrations",
    "Hosted service readiness",
    "Hosted account and workbook smoke",
    "Temporary storage credential revocation",
)


class Quiet(io.TextIOBase):
    def write(self, text):
        return len(text)


def actions_context(environment):
    if (
        environment.get("GITHUB_ACTIONS") != "true"
        or environment.get("GITHUB_EVENT_NAME") != "workflow_dispatch"
        or environment.get("GITHUB_REPOSITORY") != REPOSITORY
        or environment.get("GITHUB_REF") != GIT_REF
        or environment.get("CONFIRM_NEON_TARGET") != "development"
    ):
        raise SetupFailure("manual-development-context-required")
    if not environment.get("NEON_API_KEY", "").strip():
        raise SetupFailure("missing-actions-neon-api-key-secret")
    if environment.get("ACTIONS_STEP_DEBUG") == "true" or environment.get("RUNNER_DEBUG") == "1":
        raise SetupFailure("disable-actions-debug-logging")


def checked_branch(branch, expected_id=None):
    if (
        not isinstance(branch, dict)
        or branch.get("project_id") != PROJECT
        or branch.get("name") != BRANCH_NAME
        or branch.get("default") is not False
        or branch.get("protected") is not False
        or branch.get("primary") is True
        or not re.fullmatch(r"br-[a-z0-9-]{1,57}", branch.get("id", ""))
        or (expected_id is not None and branch.get("id") != expected_id)
    ):
        raise SetupFailure("target-not-explicitly-unprotected-nondefault-development")
    return branch["id"]


def public_service_url(value, *, branch=None):
    parsed = urlparse(value)
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or not parsed.hostname.endswith(".neon.tech")
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or (branch is not None and parsed.hostname.split(".")[0] != branch)
    ):
        raise SetupFailure("unexpected-neon-service-endpoint")
    return value.rstrip("/")


class NeonDevelopment:
    def __init__(self, key, client=None):
        import httpx

        self.client = client or httpx.Client(timeout=30, follow_redirects=False)
        self._key = key
        self.branch_id = None
        self.credential_id = None

    def request(self, method, suffix="", **kwargs):
        # Project is a literal, not a workflow input or provider-controlled URL.
        response = self.client.request(
            method,
            f"{API_BASE}/projects/{PROJECT}{suffix}",
            headers={"Authorization": "Bearer " + self._key},
            **kwargs,
        )
        if response.status_code not in {200, 201, 202, 204}:
            # No response body, URL, request headers or exceptions are logged.
            raise SetupFailure("neon-management-request-failed")
        return response.json() if response.content else {}

    def select_target(self):
        project = self.request("GET")["project"]
        if project.get("id") != PROJECT:
            raise SetupFailure("wrong-project")
        branches, cursor = [], None
        for _ in range(20):
            params = {"search": BRANCH_NAME, "limit": 100}
            if cursor:
                params["cursor"] = cursor
            page = self.request("GET", "/branches", params=params)
            branches.extend(b for b in page["branches"] if b.get("name") == BRANCH_NAME)
            cursor = page.get("pagination", {}).get("cursor")
            if not cursor:
                break
        else:
            raise SetupFailure("branch-list-pagination-incomplete")
        if len(branches) != 1:
            raise SetupFailure("development-branch-missing-or-ambiguous")
        self.branch_id = checked_branch(branches[0])
        self.guard()

    @property
    def prefix(self):
        if self.branch_id is None:
            raise SetupFailure("target-not-verified")
        return "/branches/" + self.branch_id

    def guard(self):
        branch = self.request("GET", self.prefix)["branch"]
        checked_branch(branch, self.branch_id)

    def get(self, route):
        # Only relative, branch-scoped resource paths written by this script.
        response = self.client.get(
            f"{API_BASE}/projects/{PROJECT}{self.prefix}{route}",
            headers={"Authorization": "Bearer " + self._key},
        )
        if response.status_code == 404:
            return None
        if response.status_code != 200:
            raise SetupFailure("neon-branch-resource-read-failed")
        return response.json()

    def mutate(self, method, route, body=None):
        self.guard()
        allowed = (method == "POST" and route in {"/auth", "/buckets", "/credentials"}) or (
            method == "DELETE"
            and self.credential_id
            and route == "/credentials/" + quote(self.credential_id, safe="")
        )
        if not allowed:
            raise SetupFailure("management-mutation-not-allowlisted")
        return self.request(method, self.prefix + route, **({"json": body} if body else {}))

    def provision_auth(self):
        auth = self.get("/auth")
        if auth is None:
            self.mutate(
                "POST", "/auth", {"auth_provider": "better_auth", "database_name": DATABASE}
            )
            auth = self.get("/auth")
        if not auth or auth.get("auth_provider") != "better_auth":
            raise SetupFailure("managed-better-auth-not-ready")
        if auth.get("branch_id") != self.branch_id or auth.get("db_name") != DATABASE:
            raise SetupFailure("managed-auth-target-mismatch")
        base = public_service_url(auth["base_url"])
        jwks = public_service_url(auth["jwks_url"])
        if jwks != base + "/.well-known/jwks.json":
            raise SetupFailure("managed-auth-jwks-mismatch")
        return base, jwks

    def provision_bucket(self):
        storage = self.get("/storage")
        if (
            not storage
            or storage.get("enabled") is not True
            or storage.get("force_path_style") is not True
        ):
            raise SetupFailure("branch-object-storage-unavailable")
        endpoint = public_service_url(storage["s3_endpoint"], branch=self.branch_id)
        buckets = self.get("/buckets")
        if buckets is None:
            raise SetupFailure("bucket-list-unavailable")
        uploads = [b for b in buckets["buckets"] if b.get("name") == "uploads"]
        if not uploads:
            self.mutate("POST", "/buckets", {"name": "uploads", "access_level": "private"})
            buckets = self.get("/buckets")
            uploads = [b for b in buckets["buckets"] if b.get("name") == "uploads"]
        if len(uploads) != 1 or uploads[0].get("access_level") != "private":
            # Never change/delete a public or otherwise unexpected existing bucket.
            raise SetupFailure("uploads-bucket-is-not-private")
        return endpoint, storage["region"]

    def database_urls(self):
        databases = self.get("/databases")
        matches = [d for d in databases["databases"] if d.get("name") == DATABASE]
        if len(matches) != 1 or not matches[0].get("owner_name"):
            raise SetupFailure("development-database-missing")
        endpoints = self.request("GET", "/endpoints")["endpoints"]
        matches_ep = [
            e
            for e in endpoints
            if e.get("branch_id") == self.branch_id and e.get("type") == "read_write"
        ]
        if len(matches_ep) != 1:
            raise SetupFailure("development-write-endpoint-missing-or-ambiguous")
        values = []
        for pooled in (False, True):
            uri = self.request(
                "GET",
                "/connection_uri",
                params={
                    "branch_id": self.branch_id,
                    "endpoint_id": matches_ep[0]["id"],
                    "database_name": DATABASE,
                    "role_name": matches[0]["owner_name"],
                    "pooled": str(pooled).lower(),
                },
            )["uri"]
            parsed = urlparse(uri)
            expected = matches_ep[0]["host"]
            expected = expected.replace(".", "-pooler.", 1) if pooled else expected
            if (
                parsed.scheme not in {"postgresql", "postgres"}
                or parsed.hostname != expected
                or parsed.path != "/" + DATABASE
                or parse_qs(parsed.query).get("sslmode") not in [["require"], ["verify-full"]]
            ):
                raise SetupFailure("connection-uri-does-not-match-development")
            values.append(uri)
        return values

    def storage_credential(self):
        credential = self.mutate(
            "POST",
            "/credentials",
            {
                "name": "ems-actions-hosted-smoke",
                "scopes": ["storage:read", "storage:write"],
                "principal_type": "user",
                "expires_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(
                    timespec="seconds"
                ),
            },
        )
        self.credential_id = credential["token_id"]
        if credential.get("branch_id") != self.branch_id:
            raise SetupFailure("storage-credential-branch-mismatch")
        return credential["token_id"], credential["s3_secret_access_key"]

    def revoke(self):
        if self.credential_id:
            self.mutate("DELETE", "/credentials/" + quote(self.credential_id, safe=""))
            self.credential_id = None


def report(results, failure=None):
    if failure is not None and failure not in SAFE_DIAGNOSTICS:
        failure = "unexpected-provider-or-database-error"
    lines = ["## Neon development setup", "", f"Project: `{PROJECT}`; branch: `development`.", ""]
    for phase in PHASES:
        lines.append(f"- {phase}: {results.get(phase, 'NOT RUN')}")
    if failure:
        lines += ["", "Result: FAILED / INCOMPLETE. Diagnostic: `" + failure + "`."]
    else:
        lines += [
            "",
            "Result: PASSED. Hosted Neon services checked; Vercel was not deployed or verified.",
        ]
    content = "\n".join(lines) + "\n"
    print(content)
    if failure:
        # Annotations remain readable through GitHub's API when artifact/log
        # downloads are unavailable. Both the phase and diagnostic are constants.
        phase = next((p for p in PHASES if results.get(p) == "FAILED"), "Setup")
        print(f"::error title=Neon development verification::{phase}: {failure}")
    if path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(path, "a", encoding="utf8") as stream:
            stream.write(content)


def run(results):
    results[PHASES[0]] = "FAILED"
    actions_context(os.environ)

    import httpx
    import psycopg

    from ems_backend.config import Settings
    from ems_backend.neon_gateway import NeonGateway
    from scripts.migrate_neon import apply
    from scripts.smoke_neon_hosted import readiness, smoke

    # Reject a changed IaC declaration instead of silently provisioning a different design.
    declaration = (ROOT / "neon.ts").read_text()
    normalized = re.sub(r"//[^\n]*|\s", "", declaration).replace('"', "'")
    if not normalized.endswith(
        "exportdefaultdefineConfig({auth:true,buckets:{uploads:{access:'private'},},});"
    ):
        raise SetupFailure("neon-declaration-does-not-match-reviewed-services")
    results[PHASES[0]] = "PASSED"
    manager = NeonDevelopment(os.environ["NEON_API_KEY"])
    try:
        results[PHASES[1]] = "FAILED"
        manager.select_target()
        results[PHASES[1]] = "PASSED"
        results[PHASES[2]] = "FAILED"
        auth_url, jwks_url = manager.provision_auth()
        results[PHASES[2]] = "PASSED"
        results[PHASES[3]] = "FAILED"
        storage_url, region = manager.provision_bucket()
        results[PHASES[3]] = "PASSED"
        results[PHASES[4]] = "FAILED"
        direct, pooled = manager.database_urls()
        os.environ["NEON_PROJECT_ID"] = PROJECT
        os.environ["NEON_BRANCH_ID"] = manager.branch_id
        manager.guard()
        apply(direct)
        results[PHASES[4]] = "PASSED"
        results[PHASES[5]] = "FAILED"
        access, secret = manager.storage_credential()
        settings = Settings(
            backend_provider="neon",
            database_url=pooled,
            database_url_unpooled=direct,
            neon_auth_base_url=auth_url,
            neon_auth_jwks_url=jwks_url,
            aws_endpoint_url_s3=storage_url,
            aws_region=region,
            aws_access_key_id=access,
            aws_secret_access_key=secret,
        )
        with httpx.Client(timeout=30, follow_redirects=False) as external:
            with psycopg.connect(direct, connect_timeout=15) as conn:
                conn.execute("select 1")
            gateway = NeonGateway(settings)
            try:
                readiness(settings, gateway, external)
                results[PHASES[5]] = "PASSED"
                manager.guard()
                results[PHASES[6]] = "FAILED"
                smoke(settings, gateway, manager.guard)
                results[PHASES[6]] = "PASSED"
            finally:
                gateway.close()
    finally:
        try:
            results[PHASES[7]] = "FAILED"
            manager.revoke()
            results[PHASES[7]] = "PASSED (or no credential issued)"
        finally:
            manager.client.close()


def main():
    results, failure = {}, None
    logging.disable(logging.CRITICAL)
    # Prevent SDK/library diagnostic output from reaching Actions logs. Never print
    # raw exceptions, HTTP bodies/headers, database URLs, passwords or access JWTs.
    with contextlib.redirect_stdout(Quiet()), contextlib.redirect_stderr(Quiet()):
        try:
            run(results)
        except SetupFailure as exc:
            failure = str(exc)
        except BaseException:
            failure = "unexpected-provider-or-database-error"
    report(results, failure)
    return 1 if failure else 0


if __name__ == "__main__":
    sys.exit(main())
