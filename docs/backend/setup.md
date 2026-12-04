# EMS Planner backend setup

For a browser-only, manually triggered Neon setup, follow
[GitHub Actions development setup](github-actions-neon-setup.md).

The optional FastAPI API defaults to Neon. It reuses the original parser and
exporter without changing the desktop application. PostgreSQL stores application
data, Managed Better Auth supplies verified identities, and a single private
S3-compatible `uploads` bucket stores originals and exports. Processing is
synchronous and upload size defaults to 3,000,000 bytes.

## Install and configure

Use Python 3.11 or 3.12 with Tk for desktop regression tests:

```sh
python -m venv .venv
.venv/bin/python -m pip install -e '.[dev,backend,backend-test]'
npm ci
```

Windows uses `.venv\Scripts\python` and the corresponding Scripts executables.
The npm package now builds the employee frontend and checks Neon infrastructure.
See [frontend setup](../frontend/setup.md) for its two public build variables,
local dev server and browser tests.
Supply variables through the shell or Vercel secret settings. No environment file
is loaded or created by the application or migration scripts. Never commit or
print credentials. The retained `.env.example` describes the legacy Supabase
adapter, not the default Neon configuration.

| Variable | Purpose |
| --- | --- |
| `BACKEND_PROVIDER` | `neon` (default); `supabase` explicitly opts into the retained legacy adapter. |
| `DATABASE_URL` | Selected development branch application connection, normally pooled. Server only. |
| `DATABASE_URL_UNPOOLED` | Direct connection for migrations; not required by API requests. |
| `NEON_AUTH_BASE_URL` | Branch Managed Better Auth URL, including its database/auth path. |
| `NEON_AUTH_JWKS_URL` | The same branch's JWKS URL; normally AUTH_BASE_URL + `/.well-known/jwks.json`. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Server-only Neon Storage credentials. |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Branch Storage endpoint and its signing region. The client uses path-style addressing. |
| `CORS_ORIGINS` | Comma-separated exact frontend origins; no wildcard. |
| `INVITE_REDIRECT_URL` | Trusted frontend signup/sign-in and invitation acceptance URL. |
| `CALENDAR_TIMEZONE` | Source wall-time timezone; defaults to `America/Denver`. |
| `MAX_UPLOAD_BYTES` | Defaults to `3000000`; do not raise without testing hosting limits. |
| `NEON_PROJECT_ID`, `NEON_BRANCH_ID`, `NEON_API_KEY` | Migration/provisioning environment only. Project ID must be `restless-grass-51807778`; branch ID must identify non-default, unprotected `development`. Never send the management key to a browser. |

Do not mix a production Auth URL, database connection or Storage credentials into
a development deployment. Use HTTPS except for localhost tests. The database
login must be trusted server-only and able to `SET ROLE ems_runtime`. The adapter
sets that restricted role and verified identity **inside every transaction**;
never expose these database credentials or SQL functions directly to clients.
Prefer a dedicated login with membership in `ems_runtime`, no table ownership,
no role administration and no bypass-RLS privilege for deployed API requests.

```sh
.venv/bin/python -m uvicorn ems_backend.app:app --host 127.0.0.1 --port 8100
```

`/health` reports configuration presence, not service connectivity. `/docs`,
`/redoc` and `/openapi.json` describe the contract. Missing configuration returns
503 for authenticated data requests. Error responses never relay SQL or secrets.

## Development infrastructure and migrations

The sole authorized hosted target is project `restless-grass-51807778`, branch
`development`. Its ID, default/protected flags, region, Auth and Storage capability
must be verified before any hosted mutation. Credentials were unavailable during
this implementation; **no hosted resources or branches have been changed**.

`neon.ts` declares Managed Better Auth and exactly one private `uploads` bucket.
Do not run the default `neon deploy` in this workflow: current CLI documentation
says it automatically writes an environment file, which this task forbids.
Provision Auth/Storage through the Neon Console or an explicitly reviewed API
operation scoped to the verified development branch, then place credentials
privately in the process/Vercel environment. Do not use an implicit/default branch.
If installing the CLI is necessary, use `npm i -g neon@latest` and fall back to
`npx neon@latest`. Read-only CLI output must not expose credentials.

Enable Managed Better Auth before applying the application schema. With the
verified direct connection and migration environment set privately:

```sh
.venv/bin/python -m scripts.migrate_neon
```

The runner verifies the hosted branch through read-only Neon API calls, checks
that the direct database hostname belongs to that branch, refuses default or
protected branches, and serializes checksummed migrations in one transaction.
Re-running unchanged migrations is safe. A checksum mismatch fails closed.
Initial schema creation fails on existing application tables; it does not replace
or truncate them. Disposable localhost databases do not need a Neon management key.

Migrations:

1. `migrations/neon/001_backend.sql`: profiles/identity mapping, invitations,
   import lifecycle, source events, planning fields, import links, duplicate-review
   audit (including skips), resource history, issues, calendar and export metadata;
   restricted runtime role, RLS, and transactional business functions.
2. `migrations/shared/002_event_planning_status.sql`: four prototype statuses;
   old values are retained in `legacy_planning_status` and flagged as
   `Needs discussion`, never silently treated as confirmed.
3. `migrations/shared/003_issue_polling.sql`: issue update timestamps and trigger.

This initializes a **new application schema on development**. It is not an
in-place Supabase data copy. If a populated Supabase deployment exists, first
inventory and back up its rows and objects, then review a cutover mapping that
preserves internal UUIDs, foreign keys, timestamps, notes, decisions and source
hashes. Explicitly map verified Managed Better Auth subjects to retained profile
UUIDs; email equality alone never relinks an existing profile. Copy object bytes
privately to canonical keys and reconcile metadata/hashes before switching APIs.
No such existing-data cutover was performed or authorized against shared data.

## Bootstrap and invitations

A database owner privately inserts the first pending admin invitation once:

```sql
insert into public.invitations(email, role) values ('YOUR_ADMIN_EMAIL', 'admin');
```

That user signs up/signs in with the branch's Managed Better Auth and verifies
email, then calls `POST /auth/accept-invitation` with the signed access JWT.
The backend checks the actual `neon_auth."user"` row as well as the JWT before
creating/activating an EMS profile. Public signup alone grants no EMS membership.
Subsequent admin invitations create a pending role-bound membership and return
`delivery: "admin_link"` and the configured `accept_url`. The administrator shares
that link using their approved channel. **The API does not send invitation email.**
Managed Auth still handles account email verification/password reset itself;
configure its sender, trusted origins and redirect URLs on the development branch.
An expired/revoked invitation cannot activate membership. Account deactivation or
managed-user banning/unverification is enforced on the next database operation.
No custom password store or public admin bootstrap endpoint exists.

## Local checks

Set `EMS_TEST_DATABASE_URL` privately to a disposable local PostgreSQL 17 server
with permission to create scratch databases. Tests only allow localhost/127.0.0.1
(or the CI service hostname `postgres`), create uniquely named databases, and drop
only those scratch databases. Never use a shared or production database.

```sh
DISPLAY=:103 .venv/bin/pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/mypy
npm run check:neon
.venv/bin/python -m scripts.check_frontend_reference
.venv/bin/python -m scripts.smoke_neon_local
.venv/bin/python -m scripts.smoke_backend_local
```

On Linux use a running X display (or `xvfb-run -a`) for Tk tests. If the test DB
variable is absent, PostgreSQL cases skip explicitly. The Neon HTTP smoke uses
real API/JWKS/S3 HTTP and PostgreSQL, with a local signed identity issuer and Moto
S3 emulator. It proves local adapter behavior, not hosted Managed Better Auth,
Neon Storage or Vercel. See [verification](verification.md) for actual results.

## Legacy adapter

`src/ems_backend/gateway.py`, `supabase/`, the legacy fixture and HTTP smoke are
retained for historical regression and an explicit Supabase compatibility mode.
That mode needs `BACKEND_PROVIDER=supabase`, `SUPABASE_URL`,
`SUPABASE_ANON_KEY` and a server-only `SUPABASE_SERVICE_ROLE_KEY` for invitations.
The historical Supabase base migration uses older event statuses; apply the two
shared upgrades before using this version of the API with an existing legacy DB.
It retains the old private bucket and Auth mechanics rather than pretending those
provider resources are interchangeable with Neon. No automatic fallback occurs.
