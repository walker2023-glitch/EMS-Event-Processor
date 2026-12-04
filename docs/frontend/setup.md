# EMS Event Planner employee frontend

Neon development infrastructure can be set up without a terminal using the
[manual GitHub Actions workflow](../backend/github-actions-neon-setup.md).

The actual employee application is built from the approved
`docs/frontend/ems-event-planner-prototype.html`. That reference is unchanged.
`npm run build` generates the HTML shell from it, keeps its entire stylesheet,
layout, colors, dark mode, filters, summaries, technical section and event drawer,
and loads the connected application modules in `frontend/`. The generated
`frontend/index.html` and `dist/frontend/` are ignored build products.

## Run locally against a configured development backend

Use Node 22.12+ or a supported newer Node version:

```sh
npm ci
npm run dev
```

Supply these **public** variables in the process environment before dev/build:

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Exact API origin, optionally with an API deployment base path. Empty uses the website's origin and the existing root API routes. Use localhost HTTP only for development; otherwise HTTPS. |
| `VITE_NEON_AUTH_URL` | Managed Better Auth URL from Neon project restless-grass-51807778, branch development; include its database/auth path. Required. |

No `.env` file is needed, created or loaded by this build. Only those two values
are explicitly embedded in the client bundle. Do not put DATABASE_URL,
NEON_API_KEY, Storage credentials, passwords or user tokens in frontend build
variables. Never use a production/default branch for testing. The backend needs
its own private server configuration described in [backend setup](../backend/setup.md).

Dev serves `http://127.0.0.1:5173`; configure that exact origin in backend
CORS_ORIGINS and Managed Better Auth trusted origins. Set the invitation redirect
and Auth verification/reset callbacks to the actual frontend origin. The client
uses the pinned Neon vanilla SDK, credentials-included Auth cookies and its signed
session JWT in Authorization headers for API calls. Cookies are not API auth.
The client does not manually persist access tokens in local/session storage.

Cross-site Auth cookies may require Neon's supported custom-domain/shared-parent
or proxy configuration for browsers that restrict third-party cookies. That
requires a real hosted/browser check; localhost cookie tests do not prove it.

Without Auth configuration, the app displays a configuration message and keeps
private data empty. It never falls back to fictional events or a production Auth
project. User-facing states use the approved styles, without exposing SDK errors,
SQL, credentials or object URLs.

## Employee flow

- Sign in using the invited employee account. New invited employees can create an
  account, verify email through Managed Better Auth, sign in, then explicitly
  accept their pending employee invitation. Password reset and verification
  requests use the SDK. Auth alone never grants workspace membership.
- Viewer accounts read approved data and downloads. Editors can save statuses and
  notes. Admins can upload `.xls`/`.xlsx` files up to 3 MB, review classifications,
  source issues and duplicate candidates, then approve. The server enforces roles.
- Every possible duplicate requires create, skip or a specific permitted match.
  Stale previews require loading and reviewing a new preview. Recent imports
  allow review/download recovery after a refresh or an uncertain request result.
- The original planning-note control updates planning_notes only; existing
  recommendations are displayed separately and preserved. Values are saved only
  after successful API responses. Failed saves keep the draft. A changed saved
  field detected before save prompts review instead of silently replacing it.
  This is a client preflight, not an atomic backend edit-version lock: simultaneous
  writes can still use last-writer semantics.
- Lists poll every 10 seconds with backoff to 60 seconds after service errors,
  pause while hidden/offline, and refresh when focus/connectivity returns. A
  manual Refresh button is also available. Polling keeps drawer drafts and
  selected filters. Role/membership changes are rechecked; sign-out/revocation
  clears private DOM state and aborts in-flight API reads/downloads.
- Export Excel opens authenticated workbook choices by import. The generated
  cleaned/issue workbooks remain the original source snapshot, without website
  planning notes or later duplicate decisions. An issues workbook exists only
  when source issues were found. No public file URL or query-string token is used.

Source occurrence UUIDs stay opaque strings, including when event names repeat.
Unknown resource quantities remain unknown rather than becoming inferred zeros.
Server/workbook text is escaped or inserted with textContent throughout the UI.

## Reproducible checks without hosted credentials

Install Python dev/backend/backend-test extras as described in backend setup.
Supply EMS_TEST_DATABASE_URL to a disposable local PostgreSQL 17 instance that can
create scratch databases. The tests refuse non-local database hosts.

```sh
npm run build
npm run check:frontend
npm run test:frontend:unit
npm run check:neon
npx playwright install chromium
npm run test:frontend
```

`EMS_CHROMIUM_PATH` can select an existing Chromium executable instead of a
Playwright download (used here: `/usr/bin/chromium`). The browser suite starts its
own scratch PostgreSQL application DB, fictional cookie Auth/JWKS and private S3
emulator, real FastAPI application, and a built-site preview. Ports 18100 and 14173
must be free. It runs the actual pinned Neon SDK against the local Auth fixture,
not a production test-login switch. The fixture is a development script and is
not imported by the deployed application. It contains only fictional credentials.
Each test resets only its own uniquely created scratch application data.

The browser checks cover login, invited-member activation, both workbook formats,
preview/issues/duplicates, approval, persisted planning, independent-user polling,
role controls, authenticated downloads/anonymous denial, safe text, failed saves,
stale previews, and revoked-access cleanup. Unit checks preserve UUIDs/quantities
and compare the generated stylesheet with the entire approved stylesheet.

Hosted Managed Better Auth signup/email/reset/session flows, actual Neon Storage
and Vercel remain **unverified** without their development credentials. Local
fixtures cannot establish hosted-service readiness.

## Vercel Preview configuration

Use repository root, Node 22, `npm ci`, `npm run build`, output `dist/frontend`.
The root `vercel.json` serves the website and routes the existing root API paths to
`api/index.py`; requirements.txt provides Python backend dependencies. Add both
public build settings and the private backend settings to Preview-scoped
variables. The same-origin API needs no VITE_API_BASE_URL value; a separately
hosted API needs its explicit URL and exact CORS origin. Redeploy after changing
public variables because they are compiled at build time.

Before any release, test real development Auth/callbacks, a fictional invited
account, private upload/process/approval/download, cross-user persistence and
platform size/time limits. No deployment or merge was performed by this work.
