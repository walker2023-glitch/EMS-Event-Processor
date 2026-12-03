"""Checksummed, transactional migrations; hosted execution is development-only.

No environment file is loaded, no connection strings/errors are printed. This
command never provisions resources. An existing populated Supabase database
requires a separately reviewed data-copy/identity-mapping cutover.
"""

import hashlib
import os
from pathlib import Path
from urllib.parse import urlparse

import httpx
import psycopg

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = [
    ROOT / "migrations/neon/001_backend.sql",
    *sorted((ROOT / "migrations/shared").glob("*.sql")),
]


def verify_target(dsn: str, client: httpx.Client | None = None) -> None:
    host = urlparse(dsn).hostname or ""
    if host in {"127.0.0.1", "localhost", "postgres"}:
        return
    project, branch, key = (
        os.getenv(name, "") for name in ("NEON_PROJECT_ID", "NEON_BRANCH_ID", "NEON_API_KEY")
    )
    if project != "restless-grass-51807778" or not branch or not key:
        raise ValueError("Verified development project/branch and management credentials required")
    with client or httpx.Client(timeout=15) as api:
        headers = {"Authorization": "Bearer " + key}
        base = "https://console.neon.tech/api/v2/projects/" + project
        response = api.get(base + "/branches/" + branch, headers=headers)
        response.raise_for_status()
        selected = response.json()["branch"]
        if (
            selected["id"] != branch
            or selected["name"] != "development"
            or selected.get("default", True)
            or selected.get("protected", False)
        ):
            raise ValueError("Refusing a default, protected or non-development branch")
        response = api.get(base + "/endpoints", headers=headers)
        response.raise_for_status()
        endpoints = response.json()["endpoints"]
        if not any(
            item["branch_id"] == branch and item.get("host") == host and "-pooler." not in host
            for item in endpoints
        ):
            raise ValueError("Direct database host does not match the verified development branch")


def apply(dsn: str) -> list[str]:
    verify_target(dsn)
    applied = []
    with psycopg.connect(dsn, connect_timeout=10) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(19471122)")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS public.ems_schema_migrations "
            "(name text primary key, checksum text not null, applied_at timestamptz default now())"
        )
        conn.execute("REVOKE ALL ON public.ems_schema_migrations FROM PUBLIC")
        for path in MIGRATIONS:
            content = path.read_text()
            checksum = hashlib.sha256(content.encode()).hexdigest()
            name = path.name
            existing = conn.execute(
                "SELECT checksum FROM public.ems_schema_migrations WHERE name=%s", (name,)
            ).fetchone()
            if existing:
                if existing[0] != checksum:
                    raise ValueError("Applied migration checksum mismatch: " + name)
                continue
            # Keep migration + tracking in the same transaction, without nested BEGIN/COMMIT.
            body = content.strip()
            start = body.lower().index("begin;")
            if not body.lower().endswith("commit;"):
                raise ValueError("Migration must have explicit transaction markers")
            conn.execute(body[start + len("begin;") : -len("commit;")])
            conn.execute(
                "INSERT INTO public.ems_schema_migrations(name,checksum) VALUES(%s,%s)",
                (name, checksum),
            )
            applied.append(name)
    return applied


def main() -> None:
    dsn = os.getenv("DATABASE_URL_UNPOOLED", "")
    if not dsn:
        raise SystemExit("DATABASE_URL_UNPOOLED is required; no migrations were run.")
    try:
        applied = apply(dsn)
    except (psycopg.Error, httpx.HTTPError, ValueError, KeyError):
        raise SystemExit(
            "Migration failed; transaction rolled back. Check target, Auth schema, "
            "permissions and migration history privately. No credentials were printed."
        ) from None
    print("Migrations applied: " + (", ".join(applied) if applied else "none (up to date)"))


if __name__ == "__main__":
    main()
