# Instructions for the agent

Read this file at the start of every session. Keep it short and correct; update it when the project changes.

## Project
<!-- One or two sentences: what the app does and for whom. Link SPEC.md. -->
Club Events is a university event management system for students and club organizers to discover, create, and register for campus events. See `SPEC.md`.

## Commands
<!-- How to install, run, test. Keep these exact and working. -->
- Install: npm install
- Run: npm start
- Test: npm test
- Coverage: npm run coverage
- MCP server: npm run mcp

## Conventions
<!-- Folder layout, naming, where business rules live, how errors are returned to the client. -->
- Folder layout: `src/routes/` for HTTP handlers, `src/services/` for business logic, `src/db/` for SQLite queries and migrations, `mcp-server/` for MCP server.
- Naming: camelCase for variables/functions, PascalCase for classes/components, kebab-case for filenames.
- Business rules live exclusively in `src/services/`.
- Participant cancellation uses `cancelEventRegistration` in the event service: own registration only, inclusive 24-hour cutoff, transactional deletion and capacity release. SQL stays in `registrationRepository.js`.
- Errors are returned as JSON objects with `{ error: "message" }` and appropriate HTTP status codes (400, 401, 403, 404, 409, 500).

## Layers
<!-- Fill in the file or folder for each layer. -->
Requests arrive two ways and both end in the same place:

- HTTP route handler (`src/routes/`) → service (`src/services/`) → data access (`src/db/`) → database (SQLite)
- MCP tool (`mcp-server/server.cjs`) → **the same service** (`src/services/`) → data access (`src/db/`) → database (SQLite)

A route handler reads the request and turns a result into a status code. A service holds the
rules and knows nothing about HTTP or about MCP. Only the data layer writes SQL. An MCP tool
that talks to the database directly is a second, unguarded way into your data: never add one.

## The model feature
<!-- Provider, env var, and the call site. -->
- The provider is named in exactly one file: `src/services/recommendation.js` using `@google/genai`.
- The key comes from an environment variable (`GEMINI_API_KEY`) and is never committed or logged.
- Every call has a timeout (3s) and a deterministic fallback, so the app still works when the provider is down or rate-limited.
- The model's output is re-checked against real data before anything is saved or shown.
- Tests never call the provider: they pass in a fake client. Recommendation checks are included in `npm test`.
- Gemini receives explicit interests and public event details only. Optional past-registration personalization runs locally AFTER the provider/fallback returns; history cannot affect the provider payload or candidate order. Membership matching remains future work.
- The trusted HTTP session or MCP token supplies the history actor; request-body account IDs/history arrays never select or construct a profile. Use only the latest 20 valid, non-cancelled past registrations for that actor. This is registration history, not checked-in attendance.
- AI IDs are checked against the candidate list and freshly read eligible events; raw provider output is never shown.

## The MCP server
<!-- Where it lives and how it authenticates. -->
- Lives in `mcp-server/`, grew out of Exercise 1.
- Every tool calls a service function; none touches the data layer or the database directly.
- Project calls require a 15-minute user-bound token issued at `/auth/mcp-token`; userId arguments cannot authorize a call. Only token hashes are stored. Logout/revoke/replacement invalidate the session token.
- `projectToolService.js` dispatches to shared services; `toolAuthService.js` validates credentials. Startup runs migrations, including new 003; earlier migrations are unchanged.
- Adding a tool means adding a row to the table in `SPEC.md` too.

## Tests and coverage
- Every acceptance criterion in `SPEC.md` has an id like `AC-3`, and a test whose title contains that id.
- The coverage gate runs in CI: 100% of the service layer, 80% overall.
- A test is evidence. Changing a test so the code passes destroys the evidence.

## Always ask before
- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- pushing, tagging or changing CI
- anything that touches secrets or `.env`
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model

## Never
- commit secrets, passwords, API keys or an OAuth client secret
- weaken or delete a test to make it pass
- lower a coverage threshold or switch off a CI job to make the build green
- add an MCP tool that reaches past the service layer
- log a prompt that contains somebody's personal data

## Approved update — 2026-11-28
The user approved MCP authentication/authorization and CI coverage corrections in this session. No dependency installation, secret edits, remote pushes or threshold reductions are part of this update.

## Approved university update — 2026-11-28
The user approved university-mailbox verification while preserving Gmail/local login and adding Nodemailer for Gmail SMTP. Eligibility is enforced in shared services; existing cancellations remain allowed. Migration 004 adds separate proof/challenge tables. Tests never use live mail credentials. Real sender configuration is entered by the user privately; no automatic remote push is authorized by this patch.

## Past-registration personalization — 2026-11-28
Continuation authorized by the user. Adds opt-in local topic matching after the model/fallback, preserving existing model input and privacy boundary. No dependency, migration, private configuration or coverage-threshold change. Startup now handles Express listen errors instead of reporting a successful start on an occupied port. No remote push is performed by the delivery script.

## Discovery and organizer roster — 2026-11-28
User authorized this next slice. Public search/status filters and session-owned personal views live in shared services; organizer rosters reuse stored event ownership, return 50 minimal name/time rows per page and never grant access through a supplied user ID. Email-like legacy display names are suppressed. No new dependency, migration, MCP tool, model input, private setting, CI/threshold change or remote push is part of the installer.

## Clubs and in-app announcements — 2026-11-28
User authorized the next membership/announcement slice. New migration 005 is additive; 001-004 remain unchanged. Club permissions/membership/affiliation/publication/feed live in clubService, SQL in clubRepository; HTTP passes only the session actor. Verified creators become organizer/first member; joins require proof, own leave remains allowed, and only verified owners announce their own active linked events. Feeds are current-member-only, paginated and local; no email/model disclosure or delivery/read-receipt claim. Existing standalone events/account IDs/proofs/registrations stay intact. No new dependency/MCP tool/private setting/CI/threshold change. The delivery installer backs up the configured SQLite database privately using existing runtime settings before source writes, prints no secrets, and never runs migrations or pushes; ordinary startup applies 005.

## Organizer check-in attendance — 2026-11-29
User explicitly authorized the next attendance slice. Migration 006 is additive; 001-005 remain unchanged. attendanceService checks stored event ownership, real session actor, verified owner for writes, server time at/after start and active event; SQL stays in attendanceRepository. Only persisted registrations in that event can be marked/unmarked. Unmarked does not mean absent; repeat marking preserves the original timestamp. Reads remain owner-only, including cancelled/future events and after proof removal. Existing registrations/capacity/history/provider input/MCP tools stay unchanged. Private pages expose registration IDs for check-in actions, never account IDs/emails/marking actor IDs. No new dependency/private setting/CI/threshold change. Installer privately backs up the configured database, guards source hashes and never runs migrations or pushes. Delivery subsequently verified as commit 615956891bdce80e02310be0bc309c32153ca962: 136 tests and all CI jobs passed; the future owner panel was shown read-only with zero check-ins. No real attendance was fabricated.

## Azure delivery checkpoint — 2026-11-29
User authorized deployment to Azure for Students. Application commit `615956891bdce80e02310be0bc309c32153ca962` runs at `https://fip-club-events-273223008.austriaeast.cloudapp.azure.com` with Caddy HTTPS, raw private runtime env and persistent local-disk SQLite outside Git. Actual VM reboot preserved all 11 table digests/counts and both services restarted automatically; HTTPS health passed. User Safari showed sign-in, retained university proof, club/event ownership, announcement and an AI recommendation. Do not read/commit private runtime env/database/archive or replace the app image for a documentation-only update. Fresh Azure SMTP/MCP and full browser/accessibility/cost/host-update checks remain tracked in READINESS.md. See AZURE-DEPLOYMENT.md; no auth/migration/dependency/CI changes are included in the documentation update.
