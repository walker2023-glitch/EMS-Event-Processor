# Manual Neon development setup from GitHub's website

No local or Cloud terminal is required. Enter the management key only in a
GitHub Actions **secret field**, never in a file, issue, pull request, workflow
input, command, or chat message.

The workflow is `.github/workflows/neon-development-setup.yml`, named **Neon
development setup (manual)**. It provisions Managed Better Auth and the private
`uploads` bucket described in `neon.ts`, applies the existing migrations, then
checks hosted Neon services. It never deploys Vercel or changes a Neon branch's
name/default/protection settings.

## 1. Make the manual button available

GitHub requires a workflow_dispatch workflow to exist on the repository's
**default Git branch** before its Run workflow button appears. This does not mean
it may target Neon's default branch.

Review and merge the separate [workflow-registration-only PR #5](https://github.com/walker2023-glitch/EMS-Event-Processor/pull/5).
It adds only the manual workflow file to `main`; it does not merge
PR #4 or any application/backend/frontend changes. The workflow has no push or
pull_request trigger, so merging its registration cannot provision Neon.
No PR is merged automatically by this work.

The actual setup code stays on `codex/ems-neon-migration`. When running, choose
that Git branch. Selecting `main`, another branch, another repository, or another
event fails the initial guard **before the secret-bearing step**.

## 2. Add the encrypted secret

1. Open [the repository](https://github.com/walker2023-glitch/EMS-Event-Processor).
2. Select **Settings → Environments → New environment**.
3. Name it exactly `neon-development`.
4. Under deployment branches/tags, choose **Selected branches and tags** and
   allow the branch `codex/ems-neon-migration`. Add a required reviewer if your
   repository plan offers that protection.
5. Under **Environment secrets**, select **Add secret**.
6. Set **Name** to `NEON_API_KEY`. Paste a fresh project-scoped Neon API key for
   `restless-grass-51807778` into the **Value** field and save.

Repository administrators can alternatively use **Settings → Secrets and
variables → Actions → New repository secret**, with the same name. Prefer the
protected environment scope. Do not maintain different values in both places.
If a real key was previously committed, revoke it and use a replacement.

GitHub encrypts the secret and does not show its saved value. The workflow binds
it only to the single setup step. It is not passed in a command argument, saved
to an environment file, returned as an Actions output, or included in an artifact.
Keep Actions step/runner debug logging disabled; the script refuses debug mode.

## 3. Run setup manually

1. Open **Actions** in the repository.
2. Select **Neon development setup (manual)**.
3. Select **Run workflow**.
4. In **Use workflow from / Branch**, select `codex/ems-neon-migration`.
5. In the confirmation field, type exactly `development` (never a secret).
6. Select **Run workflow** and approve the environment review if configured.
7. Open the run and its **Summary**.

Only this target is allowed:

- Neon project: `restless-grass-51807778`
- Existing Neon branch name: `development`
- Database: `neondb`
- Bucket: `uploads`, access level `private`

The runner resolves the branch ID, checks the returned project ID, and requires
explicit boolean `default=false` and `protected=false`; missing flags fail closed.
It also rejects the legacy primary flag. It rereads branch details before
management mutations, migrations and smoke writes. Database connection hosts must
match that branch's read-write endpoint. It never creates a substitute branch or
falls back to production/default. Do not rename/promote/protect the branch while
the run is active.

An existing public uploads bucket is refused, never replaced or deleted. Existing
incompatible application tables or migration checksum changes stop migrations
without a reset. Hosted APIs, project permissions and region must support Managed
Better Auth and Object Storage; unsupported service responses stop the run.

## 4. Supply verified development smoke accounts

A management key can provision services but cannot prove an employee sign-in or
email verification. Full smoke needs two **existing, email-verified development
Auth accounts**, with different emails and usable passwords.

If Auth has not been enabled yet, the first run may provision/migrate successfully
and then finish **FAILED / INCOMPLETE** with
`missing-verified-smoke-account-secrets`. The summary separates passed setup and
readiness stages from the uncompleted account/workbook smoke. This is expected,
not a claim that the full workflow passed.

After Auth exists, create/sign in and verify two dedicated test accounts through
your development Auth application or its interactive API reference (the branch's
public Auth base URL plus `/reference`). Configure a development email sender if
needed. Do not disable email verification or directly mark an Auth row verified.

Add these four **Actions secrets** in the same environment:

| Secret name | Private value |
| --- | --- |
| `NEON_SMOKE_ADMIN_EMAIL` | Verified development test-account email for EMS administrator smoke. |
| `NEON_SMOKE_ADMIN_PASSWORD` | That account's password. |
| `NEON_SMOKE_VIEWER_EMAIL` | A different verified development account for viewer smoke. |
| `NEON_SMOKE_VIEWER_PASSWORD` | That account's password. |

Run the workflow again. It may create pending EMS invitations for those verified
accounts and activate their requested admin/viewer memberships. Existing
conflicting profiles, deactivated memberships or invitations require owner review;
the workflow never silently changes their role, identity mapping or active flag.
Use dedicated testing accounts, not staff accounts.

## 5. Understand the smoke result

The workflow uses actual hosted Managed Better Auth sign-in/session JWTs, actual
Neon PostgreSQL and private Object Storage. It runs the existing FastAPI app on
the GitHub runner and verifies:

- Published JWKS and authenticated bucket access.
- Signature-verified sign-in for two employees and role-bound membership.
- A uniquely identified fictional EMS workbook upload, unchanged stored source
  bytes and denied viewer/anonymous access to the original object.
- Three-event preview and source issues; approval and saved events.
- Status/note persistence read by the other account, with denied viewer edits.
- Idempotent re-upload and a second conflicting-identity workbook requiring
  explicit duplicate matches to only this run's own fictional events.
- Planning-note preservation through duplicate approval.
- Both generated workbook formats/sheets; authenticated downloads and anonymous
  API denial; unchanged fixture source hash and modification time.

Running authorizes creating fictional `EMS CI ...` application records and
private workbook objects on development. Sources/history are retained; the
workflow does not delete them afterward or edit unrelated employee data.

All phases must pass for exit code 0. Failures return exit code 1 and fixed,
non-sensitive diagnostic codes, never raw HTTP/SQL errors. Existing successful
setup steps remain after a later failure; reruns check existing resources and
migration checksums instead of resetting them.

Storage smoke uses a new branch-scoped credential that expires in one hour. The
runner revokes only that temporary credential on success or failure, while the
branch still passes its safety guard. Cleanup failure makes the job fail; expiry
limits its lifetime if a runner is killed or protection changes. The management
key, DB URLs, passwords, access JWTs and storage keys stay in memory, never logs,
files, caches, artifacts or job outputs. The job summary contains only fixed
phase results and target identifiers. Secrets are installed only after checkout
and dependency installation have finished; checkout does not persist Git credentials.

This is **not a Vercel deployment or browser acceptance test**. It does not export
runtime credentials for Vercel, test hosted frontend cookie/origin behavior, send
EMS invitation emails, or implement atomic planning edit conflicts. Those remain
separate deployment/acceptance steps. Never treat a local/mock test of this
workflow as evidence that the hosted run succeeded.

## Local validation and references

The workflow/runner have tests for unsafe/unknown targets, manual/ref guards,
public-bucket refusal, secret-safe output, endpoint binding and a full runner
smoke using explicitly local Auth/S3 substitutes and disposable PostgreSQL.
Run with the existing development test dependencies:

```sh
pytest -q tests/backend/test_neon_actions_setup.py
ruff check .
ruff format --check .
mypy
```

Set EMS_TEST_DATABASE_URL to the disposable local service to include the complete
local smoke scenario; otherwise that scenario explicitly skips. These commands
are for maintainers/CI; users can run hosted setup entirely through GitHub's UI.

- [GitHub manual workflow requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
- [Neon Managed Better Auth API](https://neon.com/docs/auth/guides/manage-auth-api)
- [Neon Object Storage setup](https://neon.com/docs/storage/get-started)
- [Neon API OpenAPI](https://neon.com/api_spec/release/v2.json)
