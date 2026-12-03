# Backend verification record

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

## What is NOT verified

No live Neon application credentials or usable management key were available.
No remote project/branch access, managed Auth login/email/session flow, hosted JWKS
claims, private Neon Object Storage service, hosted migrations or Vercel runtime
was tested. Zero hosted resources were created or modified. The actual frontend
is not connected: its reference HTML contains fixtures and placeholder buttons.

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
