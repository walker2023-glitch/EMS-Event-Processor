# Backend deployment and operations

For a browser-only, manually triggered Neon setup, follow
[GitHub Actions development setup](github-actions-neon-setup.md).

The API targets Vercel with Neon development infrastructure. Local checks pass;
**no hosted Neon or Vercel deployment has been verified**. The employee frontend now builds from the unchanged approved HTML and connects
to these APIs. Local browser tests pass with explicitly fictional Auth/Storage
fixtures; hosted authentication and deployment remain unverified.

## Exact next steps for Vercel Preview

1. Privately revoke/replace any key previously committed on another branch. Verify
   Neon project `restless-grass-51807778`, branch `development`, its branch ID,
   non-default/unprotected flags and region. Do not target production/default.
2. Enable Managed Better Auth and one PRIVATE `uploads` bucket on that branch
   through Console or explicitly scoped API provisioning. `neon.ts` declares
   them; a type check does not provision them. Avoid CLI commands that write
   environment files under the current no-environment-files constraint.
3. Obtain the branch's pooled application DSN, direct migration DSN, Auth base/JWKS
   URLs and Neon AWS-compatible Storage credentials through private settings.
   Export the migration environment described in [setup](setup.md) without
   printing it. Run `python -m scripts.migrate_neon`. Bootstrap a fictional admin
   invitation and complete real Managed Better Auth email verification/login.
   Existing application tables require a reviewed data cutover rather than reset.
4. Import this repository/branch as a Vercel **Preview** project at repository root.
   Use Node 22, install command `npm ci`, build `npm run build`, output directory
   `dist/frontend`. The existing requirements.txt supplies Python dependencies for
   `api/index.py`. `vercel.json` serves the website and rewrites the existing root
   API paths to FastAPI. Its local build is verified; Vercel routing/build/runtime
   still requires a real Preview test. Use a supported Python runtime matching the
   tested Python 3.11/3.12 range if available in project settings.
5. In Preview-scoped Vercel environment settings add BACKEND_PROVIDER=neon,
   DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL, AWS_ACCESS_KEY_ID,
   AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION, CORS_ORIGINS,
   INVITE_REDIRECT_URL, CALENDAR_TIMEZONE and MAX_UPLOAD_BYTES. Keep direct-owner
   migration URLs and NEON_API_KEY in the private migration environment rather
   than the API function. Add VITE_NEON_AUTH_URL for the **development** branch.
   Leave VITE_API_BASE_URL empty for the combined same-origin site, or provide an
   explicit separately hosted API URL. These are the only public build settings;
   never prefix a server secret with VITE_. Redeploy after environment changes.
6. Set Managed Better Auth trusted origins and verification/reset callbacks to the
   actual Preview origin. Match backend CORS when using a separate API origin.
   The original frontend design is now connected; follow [frontend setup](../frontend/setup.md).
   Validate third-party cookie restrictions with Neon's supported domain/proxy
   setup if needed. Use the account/invitation, upload/review, planning and workbook
   download controls rather than bypassing their authorization checks.
7. Visit Preview /health and /openapi.json, then run the hosted smoke: real login
   and invitation acceptance, both workbook uploads, unchanged source hashes,
   preview/approval, persisted events/resources/calendar, editor planning edits,
   duplicate/idempotent import, authorized downloads and denied anonymous,
   inactive and insufficient-role access. Direct anonymous S3 access must fail.
   Verify uploads bucket privacy in actual branch settings.
8. Exercise representative file sizes, concurrency, response sizes and function
   duration on the chosen Vercel plan. Confirm callbacks and refresh in a real
   browser. Review logs for safe errors without tokens/workbook data. Preview
   success and a reviewed backup/restore/cutover plan are prerequisites to any
   separately authorized production release. Nothing in this task authorizes a
   default-branch database migration or production deployment.

## Runtime limits

The request completes parsing, export and storage synchronously. The default
3 MB upload limit, ZIP expansion limits and candidate limits remain enforced.
`maxDuration: 60` requests a hosting duration; it does not prove a plan grants it.
A small compressed upload can produce a large workbook/preview response. Check
Vercel body/response/memory/bundle limits and test representative reports before
raising bounds. Aggregate concurrent parser memory remains an operational limit.

All durable state belongs in PostgreSQL and private Storage. Temporary files use
the platform temporary directory. Desktop/Tk is not imported by the API entry.
Use pooled DATABASE_URL with transaction-local role/context and no prepared
statements; use a direct DSN only in the migration environment. Connection pooling
at the Neon endpoint replaces a function-global application connection pool.

## Recovery and retention

- Original sources use insert-only incoming/{id}/source.xls(x) keys. Export keys
  are exports/{id}/cleaned-events.xlsx and issues.xlsx; user-facing filenames and
  sheet formats remain unchanged. No public overwrite/delete endpoint exists.
- A failed attempt records failed; re-uploading identical bytes retries that
  import. Existing source bytes must match exactly. Existing export archives can
  be reused only when every ZIP entry matches except core generation timestamps;
  different cell/style/content bytes fail safely instead of overwriting work.
- An abruptly killed function can leave processing indefinitely. First establish
  the worker is dead; only then may an owner review/reset that import to failed.
  No public force-reset route races a live worker.
- PostgreSQL approval is atomic; Storage and PG do not share a transaction.
  Private staged/orphan objects may remain after failures. Operators must check
  references, state and retention before any cleanup. Cleanup is not automated.
- Export visibility expires after one year by default. Physical deletion is not
  automated; original sources remain retained. Resources retain prior versions,
  duplicate decisions are audited including skips, planning notes/manual calendar
  edits survive re-import, and missing source events are not silently deleted.

## Backups and existing data

Choose Neon backup/PITR and private object retention separately; PG backups do not
contain workbook bytes. Back up managed identities, stable profile UUID mappings,
all application tables and objects. Restore into an isolated development target,
verify hashes, references, RLS and employee roles before any cutover. Do not
rewrite source data or infer a provider subject from email alone. This work did
not migrate an existing hosted Supabase dataset or run a hosted restore drill.

Supabase source/migrations/tests remain for explicit compatibility/history. They
are not used when BACKEND_PROVIDER=neon. See the [migration record](neon-migration.md)
for incomplete hosted acceptance gates and [verification](verification.md) for
local evidence.
