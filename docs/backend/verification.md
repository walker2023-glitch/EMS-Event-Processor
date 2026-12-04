# Backend verification record

## Employee frontend integration — December 3, 2026

The approved frontend is now the build template for the connected employee app.
Its source HTML and entire original stylesheet remain unchanged. The live modules
replace fictional data/local edits and placeholder upload/export actions with
signed-session API calls. Layout, colors, dark mode, filters, summaries, technical
information, the event drawer and planning-note/status controls are retained.

Local commands/results on `codex/ems-neon-migration`:

| Command | Result |
| --- | --- |
| `npm ci` | Clean dependency installation passed. |
| `npm run build` | Passed; output `dist/frontend`. |
| `npm run check:frontend` | ESLint and Prettier passed. |
| `npm run test:frontend:unit` | 3 passed: data/UUID/unknown-quantity mapping, approved stylesheet preservation, public configuration allowlist. |
| `npm run test:frontend` | 7 browser scenarios passed against the real local API/PostgreSQL/JWKS and explicit Auth/S3 fixtures. |
| `npm run check:neon` | Passed. |
| `DISPLAY=:104 .venv/bin/pytest -q` | 184 passed, no skips, with disposable EMS_TEST_DATABASE_URL configured. |
| `.venv/bin/ruff check .` | Passed. |
| `.venv/bin/ruff format --check .` | Passed. |
| `.venv/bin/mypy` | Passed, 20 source files. |
| `.venv/bin/python -m scripts.check_frontend_reference` | Passed. |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities reported for runtime dependencies. |

The browser command used EMS_CHROMIUM_PATH=/usr/bin/chromium and a private
EMS_TEST_DATABASE_URL for the disposable localhost PostgreSQL server. It starts
its own test services and built preview; no hosted credentials or reusable user
JWT files are required. Browser traces are disabled. Fictional screenshots are
written to ignored work/frontend-review and uploaded by the frontend CI step.

Browser acceptance covers successful/failed/unverified sign-in, session survival
across reload, explicit employee invitation acceptance, .xls/.xlsx upload,
source hash/mtime preservation, real preview/issues, duplicate decisions and
stale-preview recovery, approval, event display, persisted notes/statuses,
independent-user polling, viewer read-only controls, filter retention and summary
metrics, dark/mobile views, authenticated workbook downloads and anonymous API
rejection, draft retention after failed saves/refresh, revoked-access cleanup,
and account switching without retaining administrator-only preview data.

Neon SDK 0.8.2 is pinned. Its fetch dependency is overridden to the compatible
1.3.3 patch to satisfy the resolved Better Auth plugin peer requirement; npm ls
reports a valid dependency tree. The build emits harmless upstream Zod/Rollup
comment-annotation warnings. The existing Starlette/httpx deprecation warning
remains in Python tests. No failing check was suppressed.

**Hosted Neon and Vercel verification remain incomplete.** Browser Auth is an
explicit local HTTP cookie/JWT fixture, not real Managed Better Auth. S3 is Moto.
The actual SDK, API, PostgreSQL persistence and permission checks are exercised,
but hosted signup/email verification/reset, callbacks/cookie restrictions,
Neon Storage and Vercel build/routing/runtime still need development credentials
and a Preview acceptance run. No remote Neon resources, default/production
branch, production deployment, source parser or desktop code was changed. No
PR was merged. See [frontend setup](../frontend/setup.md) and
[Vercel instructions](deployment.md).

The following is the earlier backend migration verification record; the static
frontend limitation in that historical stage is superseded by the local frontend
integration above.

## Neon migration — December 3, 2026

Verified locally on `codex/ems-neon-migration`, Python 3.12, PostgreSQL 17.
The original `src/ems_event_processor` tree, workbook formats, desktop UI and
Windows packaging are unchanged. The frontend prototype's Git blob matches
`896d4df90bc289e326558be17cff15f837165535` from the newer backend branch.

Commands (the local disposable test DSN was supplied in the environment; it is
intentionally not reproduced here):

| Command | Result |
| --- | --- |
| `DISPLAY=:103 .venv/bin/pytest -q` | 184 passed, no skips; 106 original and 78 backend cases. |
| `.venv/bin/ruff check .` | Passed. |
| `.venv/bin/ruff format --check .` | Passed. |
| `.venv/bin/mypy` | Passed, 20 source files with strict settings. |
| `npm run check:neon` | Passed; infrastructure configuration only. |
| `.venv/bin/python -m scripts.check_frontend_reference` | Passed JS syntax and four status values; no frontend build script exists. |
| `.venv/bin/python -m scripts.smoke_neon_local` | Passed real localhost API, JWKS and S3 HTTP with real PostgreSQL; identity/S3 are explicitly local emulators. |
| `.venv/bin/python -m scripts.smoke_backend_local` | Passed retained legacy adapter regression over HTTP/PostgreSQL; simulated Auth/Storage. |
| `.venv/bin/python -m scripts.export_openapi` | Regenerated the typed public API contract without loading credentials. |
| `git diff --check` | Passed. |

The test database URL must be supplied through `EMS_TEST_DATABASE_URL` for these
results; without it, PostgreSQL scenarios explicitly skip. Linux Tk tests used a
running Xvfb display. No Windows executable was built on this Linux host. Existing
Windows CI packaging checks remain configured; current-run Windows results are
not claimed. The new workflow also runs the Neon HTTP smoke and static checks.

One upstream Starlette TestClient/httpx deprecation warning remains. Both HTTP
smokes pass independently of the in-process client; this is not a test failure.

## What is exercised

- Shipped Neon schema and checksummed transactional migrations on fresh scratch
  databases; unchanged reruns; checksum rejection; refusal of hosted default,
  protected/non-development branches and mismatched direct endpoint hosts.
- Cryptographically signed Ed25519 JWTs, real JWKS HTTP retrieval, signature,
  issuer/audience/expiry/issued-at/required-claim validation; managed-user-table
  checks for verified email/banning; pending membership/invitation activation.
- Transaction-local restricted runtime role, actual PostgreSQL RLS, direct table
  write denial even for admins, viewer/editor/admin boundaries, inactive users
  and final-admin protection.
- Original import matching, idempotent uploads/approval, duplicate review and skip
  audit, concurrent approvals, rollback on late failure, stale preview rejection,
  resource history, planning-note/calendar preservation and event-time changes.
- Source `.xls` and `.xlsx` hashes and nanosecond modification times unchanged;
  privately stored source bytes equal the uploaded bytes. Both output workbooks
  retain original sheets, issue rows and equipment totals 4, 5 and 12.
- Canonical uploads bucket keys, immutable conditional writes, retry after a
  partial export failure without replacing prior objects, rejection of different
  export content, preapproval permissions, authenticated and denied downloads.
- Persisted event/planning records, timestamps/polling pages, configured-origin
  CORS, malformed and oversized uploads, bounded expansion and safe errors.
- Preservation of legacy Complete in `legacy_planning_status` while requiring
  explicit discussion rather than falsely treating it as event confirmation.

## Manual Actions setup validation

The manual development setup workflow and its safety guards are documented in
[the browser-only setup guide](github-actions-neon-setup.md). Local verification
after adding this workflow:

- `DISPLAY=:105 EMS_TEST_DATABASE_URL=<disposable-local-database> .venv/bin/pytest -q`:
  **215 passed**, including 31 new workflow/runner tests and the local end-to-end
  runner smoke; one upstream Starlette/httpx deprecation warning.
- `.venv/bin/ruff check .`: passed.
- `.venv/bin/ruff format --check .`: passed (64 files).
- `.venv/bin/mypy`: passed (20 source files).
- `npm run check:neon`: passed.
- `work/actionlint/actionlint -shellcheck= .github/workflows/neon-development-setup.yml`:
  passed using checksum-verified actionlint v1.7.7; shellcheck integration disabled.
- `git diff --check`: passed.

The disposable PostgreSQL server and local Auth/S3 substitutes are explicitly
test infrastructure. No Actions run was dispatched, hosted service was changed,
secret installed, PR merged or Vercel deployment performed. Hosted verification
remains incomplete until the owner supplies Actions secrets and manually runs
the workflow; its summary reports actual hosted results independently.
The approved HTML, frontend implementation, desktop, backend application,
parser and export code were unchanged by this workflow addition.

## What is NOT verified

No live Neon application credentials or usable management key were available.
No remote project/branch access, managed Auth login/email/session flow, hosted JWKS
claims, private Neon Object Storage service, hosted migrations or Vercel runtime
was tested. Zero hosted resources were created or modified. At this earlier stage the frontend was not yet connected. The employee frontend
is now integrated and verified locally as recorded above; the reference HTML
stays unchanged as its build template.

The local HTTP smoke uses a fictional signed JWT issuer and minimal
`neon_auth."user"` table substitute. Moto serves a private S3-compatible HTTP
endpoint; anonymous object reads return 403. MinIO image pulls were unavailable
in this environment. These facts establish local adapter behavior, **not hosted
Neon authentication or Storage compatibility**. Actual frontend login, trusted
origins, invitation sharing, verification email delivery, refresh/logout,
representative Vercel limits and backup/restore remain deployment gates.

## Remaining Supabase references

The explicit legacy adapter in `gateway.py`, compatibility settings and selection
in `config.py`/`app.py`, `supabase/` migrations/config/seed, legacy fixtures/tests,
`scripts/smoke_backend_local.py`, and the historical `.env.example` remain. The
Neon migration script/module and documentation mention Supabase to describe
migration boundaries/history. None is used as a fallback for missing Neon
configuration. The primary setup/API/deployment instructions now describe Neon.
The complete local tree can be audited with:

```sh
rg -n -i supabase src/ems_backend scripts tests/backend docs/backend supabase README.md .env.example
```

No existing Supabase data was copied or reset; a populated deployment needs a
reviewed identity mapping, byte-preserving object copy and cutover plan. See
[setup](setup.md), [migration record](neon-migration.md) and the exact
[Vercel Preview steps](deployment.md).
