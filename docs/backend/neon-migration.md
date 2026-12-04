# Neon migration record

Application migration is implemented and tested locally on
`codex/ems-neon-migration`. **Hosted Neon and Vercel verification is incomplete.**
No remote resource, database branch or existing hosted data has been modified.
No environment file was created or edited during this implementation.

The selected project is `restless-grass-51807778` (`ems-event-planner-dev`), branch
`development`. Credentials are not available in the process environment; the
existing ignored local key entry was empty. Remote branch ID/default/protection,
Auth, Storage and region access could not be verified. Never fall back to the
production/default branch. A management key alone is not an application DSN,
Auth login or Storage credential.

## Inspection and replacement boundaries

- FastAPI: `src/ems_backend/app.py`; Vercel entry `api/index.py`.
- Supabase-specific REST/RPC/Auth/Storage: `gateway.py`, settings and
  `supabase/migrations/202611190001_ems_backend.sql` (auth.users, auth.uid,
  authenticated roles and storage.objects policies).
- Replacement: `neon_gateway.py` uses psycopg transactions, a restricted runtime
  role and adapted SQL RPCs/RLS. JWTs use Managed Better Auth's EdDSA JWKS with
  issuer/audience/expiry checks and authoritative managed-user verification in PG.
  Private S3 operations require an authorized database transaction first.
- Application env defaults to Neon. Supabase code remains only for explicit
  compatibility mode, regression tests and migration history; no automatic fallback.
- The original import approval/matching/history SQL is preserved, with managed
  identity mapping, canonical Storage keys and duplicate decision auditing added.
  Export retries reuse equivalent staged workbooks (only ZIP/core generation
  timestamps may differ); existing source and export bytes are never overwritten.
- Event statuses match the prototype: Not reviewed, Needs discussion,
  Ready to plan, Confirmed. Legacy values remain in a separate review column.
  Calendar task lifecycle statuses retain their independent existing meaning.
- Polling pages add fetched_at; mutable event/import/resource/profile/calendar/issue
  records expose updated_at. No realtime service is assumed.
- Parser/export/desktop code under `src/ems_event_processor`, packaging and source
  preservation are unchanged. Uploads remain bounded and processing synchronous.

## Frontend inspection

The newer backend branch contains a static reference at
`docs/frontend/ems-event-planner-prototype.html` (commit `e32aa2f`). It was copied
unchanged into this branch; its design was not edited. It uses sample arrays,
local JavaScript edits, numeric IDs, and placeholder upload/export toasts, with no
HTTP API, Auth client, environment wiring or build script. Its syntax and four
planning statuses have a reproducible static check. The employee application now
builds from this unchanged visual template; frontend modules connect its controls
to the API, with local browser verification. The reference itself stays unchanged.
See [frontend setup](../frontend/setup.md) and [API contract](api-contract.md).

## Infrastructure and deployment gates

`neon.ts` declares managed Auth and exactly one PRIVATE `uploads` bucket. It does
not deploy FastAPI, migrate PG, provision an email sender or prove service access.
`npm run check:neon` checks its configuration types only.

Current Neon documentation says `neon deploy` writes environment files. This run
therefore did not invoke it or `neon env pull`, respecting the user's environment
file restriction. Use branch-scoped Console/API provisioning after verifying the
non-default development branch. Pass all returned secrets privately to the
process/Vercel configuration. The checksummed migration runner independently
checks hosted project, branch flags and direct endpoint before applying SQL.

The new migration initializes a fresh application schema. Existing Supabase data
requires a reviewed copy/identity mapping, private object reconciliation and
rollback plan before cutover; no source tables are dropped or overwritten.
Invitations retain role-bound membership but use an administrator-shared signup
link rather than falsely claiming a managed invitation email was sent.

## Remaining acceptance gates

1. Obtain/revoke-and-replace any historically exposed credentials privately. A
   sibling branch has commits named Add NEON_API_KEY to .env file and Delete .env;
   values were not inspected or copied. Deletion does not remove Git history.
2. Verify project and non-default, unprotected development branch, region,
   branch Auth and private Storage capability with read-only authenticated calls.
3. Provision those development services, supply server env variables listed in
   [setup](setup.md), apply migrations and bootstrap a fictional invited account.
4. Test actual Managed Better Auth signup/email verification/login/refresh,
   branch JWT claims, private upload/read, both exports, denied unauthorized
   downloads and persisted planning/events against those hosted services.
5. Supply the connected frontend public build variables, then verify real hosted
   Auth origins/callbacks and the deployed flow. Local frontend integration is tested.
6. Deploy a Vercel Preview and run representative size/duration/download checks.
   A local pass does not establish Vercel readiness.

Official references checked during implementation:

- https://neon.com/docs/storage/get-started
- https://neon.com/docs/auth/authentication-flow
- https://neon.com/docs/auth/guides/plugins/jwt
