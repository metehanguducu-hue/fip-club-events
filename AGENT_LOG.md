# Agent log

One entry per agent session, newest at the bottom. Be honest: what went wrong is the useful part.

## 2026-10-27 · Exercise 2 Spec and Setup
- Goal: Define the project specification for Club Events, update AGENTS.md, and pass Exercise 2 structural checks.
- Delegated: None (handled directly via collaborative discussion and surgical file writes).
- Checkpoints: Reviewed project requirements, defined goals, non-goals, 8 acceptance criteria with IDs, auth, and model feature in SPEC.md, and documented commands and layers in AGENTS.md.
- Went wrong: Initial MCP tool check failed due to client structuredContent expectations, which we resolved by adding proper structuredContent responses while maintaining 12/12 check compliance.
- Changes by hand: None.


## 2026-10-28 - Exercise 3 Planning and Autonomy

- Goal: Implement event registration with capacity control for the Club Events project.
- Feature: Allow authenticated students to register for university club events without exceeding event capacity or creating duplicate registrations.

### Autonomy level
- The agent may inspect existing files and suggest implementation steps.
- The agent may write code and tests for an approved step.
- The agent must stop and ask for approval before installing dependencies, modifying authentication rules, changing the database schema, or deleting files.
- The agent must not commit or push changes without my approval.

### Checkpoints
1. Review the implementation plan before writing code.
2. Review database migration and service-layer changes.
3. Run automated tests after each implementation step.
4. Review Git changes before every commit.
5. Verify API responses and GitHub Actions results.

### Delegation
- Planned delegation: Database migration, API route implementation, service-layer code, and initial automated tests.
- My responsibilities: Review the plan, approve important changes, verify acceptance criteria, and decide when to commit.

### Current progress
- Added Slice 3 to SPEC.md with acceptance criteria AC-1, AC-2, and AC-9.
- Selected event registration with capacity control as the feature.
- Implementation has not started yet.

## 2026-11-28 - Project review, MCP authorization and coverage

- Goal: review the supplied Club Events source and correct the approved MCP identity and coverage gaps.
- Delegation: none in this review/update session.
- Evidence: the uploaded source included working password/Google authentication, event creation/edit/cancellation, participant cancellation with an inclusive 24-hour cutoff, and grounded Gemini recommendations with deterministic fallback.
- Plan reviewed: identify the caller independently of tool arguments; issue short-lived tokens from an authenticated web session; route MCP operations through shared services; add authorization tests; enforce the existing coverage thresholds.
- User approval: MCP authentication/authorization and CI coverage corrections were explicitly approved before the update was delivered.
- Changes: migration 003 adds token hashes and session/expiry metadata; authenticated endpoints and the account panel issue/revoke tokens; MCP rejects unauthenticated, expired/revoked and mismatched-owner requests. Logout/replacement revoke the corresponding session token. Existing tool names and earlier migrations are retained.
- Coverage: separate service and overall gates are exposed through npm run coverage and used by CI. No threshold was reduced and no existing test was weakened. Health endpoint and real HTTP/MCP subprocess tests were added.
- Verification: the user ran the installer, npm test and npm run coverage in Codespaces. The supplied terminal screenshot shows 76 tests passed, zero failed, service coverage 100%, and overall lines 87.37%, branches 85.06%, functions 93.66%.
- Manual checkpoint: the user signed in, created an MCP token and revoked it. Screenshots show an expiry time followed by MCP access revoked. No token value was requested or recorded.
- What went wrong: the old MCP tool trusted a supplied userId even though the legacy 12 protocol checks passed; explicit authorization tests were needed. The old coverage job repeated service-only coverage. In the local review environment Chromium had no usable browser binary, so browser verification was completed through the user's Codespace screenshots rather than claimed locally.
- Runtime/documentation follow-up: the uploaded Dockerfile used npm start, whose mandatory --env-file=.env conflicts with the existing .dockerignore excluding .env. The Docker command now starts node server.js directly with injected environment settings; SQLite is placed under /data for a named volume. The example variables now describe DB_PATH and session-issued MCP credentials. The real .env is not changed.
- Limits: Docker image build/run, remote GitHub CI/history and public deployment have not been verified in the local review environment. This entry does not claim the whole FIP hand-in is complete. Original FIP requirements and remaining readiness/defence evidence still need review.
- Earlier entries above are historical; their old progress statements are not the current project state. Missing intermediate session details and usage figures have not been invented.

## 2026-11-28 - Runtime checkpoint and documentation handover

- User evidence after the runtime update: Docker built fip-club-events successfully; fip-container-check started with an injected .env configuration, port 3002 and a named volume at /data; curl /health returned status ok. Stopping the test container was requested; the supplied last screenshot shows the command submitted, not its final exit status.
- Documentation work: replaced the inherited template README and empty DEFENSE notes with application-specific run/API/demo explanations; added READINESS to retain observed requirement and delivery gaps; updated docs/UI to remove outdated claims about no form fields and the former AI text output.
- No code, auth rules, secrets, database, dependencies, coverage thresholds or CI were changed by this documentation update. There was no commit, push, external deployment or invented peer review.
- Checks: documentation paths/endpoints were compared to the current source; guarded installer preflight, backups and repeat-run behavior were checked. The existing 76-test/coverage output remains the last behavior evidence; no unnecessary behavior rerun is claimed for text-only changes.
- Pending: institutional-email/history scope, past-event registration, current full browser checks, remote Git/CI, publication if required and personal defence rehearsal. See READINESS.md.

## 2026-11-28 - Remote CI checkpoint and registration start cutoff

- Verified the user's push of 244da62 to the separate FIP repository. Its CI completed successfully: test, coverage, MCP and spec jobs; logs confirm 76 tests, coverage gates and 12/12 MCP conformance. The lab main remained at 6ca5207.
- Next defect: new registration could still be created for an already-started event. Added failing exact-start/past/invalid-date/timezone service and actual HTTP tests first; the pre-fix AC-36 run failed as expected.
- Fix: shared registration service checks start time inside its transaction; MCP dispatch forwards its service clock; HTTP still takes time from the server. The dashboard disables closed event registration while preserving existing Registered state.
- Fixture corrections: duplicate/capacity success cases now use future dates. Cancellation tests construct attendance before start and then move the event into its started/invalid legacy state; their cancellation assertions are retained. No test was removed or weakened and no threshold was lowered.
- Local verification: 80 tests pass; service lines/branches/functions 100%; overall src lines 87.51%, branches 85.90%, functions 93.66%; legacy protocol checker 12/12. No live provider call, real database/secret edit, migration, dependency, auth change, CI edit, commit or push is part of this patch.
- Pending: user applies the guarded package, browser check and next CI run; university-domain/history decisions remain open.

## 2026-11-28 — university mailbox proof

User approved keeping Gmail sign-in while verifying @tu-sofia.bg eligibility and separately approved adding Nodemailer. Added migration 004, hashed account-bound expiring codes, persistent request/attempt limits, private SMTP integration, JSON-only session endpoints and a dashboard verification panel. Student create/edit/register and MCP access use shared verification checks. Legacy cancellations/data are preserved. No existing migration was rewritten; no real private .env or database was read/changed here, no real mail sent, no push made. New tests cover verification success/failures, service/API gates, fake Gmail transport and actual dashboard module. Real Codespaces SMTP delivery, browser confirmation and remote CI for this patch remain pending.

University patch local evidence: 92/92 tests; services 100/100/100; overall 90.05/88.92/94.58; protocol 12/12. Actual SMTP/inbox and remote CI still pending.

## 2026-11-28 — private local past-registration personalization

User resumed the agreed history-recommendation task. Verified remote FIP main remained 97f2211 before preparing this patch. Added an opt-in checkbox and shared service post-processing, authenticated actor selection from HTTP/MCP only, bounded own-history SQL, lexical topic matching, fresh original-candidate checks and honest local/AI/fallback labels. A fake-provider test asserts identical Gemini payload strings with history enabled/disabled; records never enter provider input. Added service/API/actual-dashboard/real-MCP tests. No actual attendance inference, source-user merge, dependency/migration/private setting change or remote push was performed. Updated readiness to record the previously observed university-inbox/re-login success and 97f2211 CI, while retaining remaining delivery/feature limits.

A meaningful occupied-port regression failed before the startup fix (actual exit 0, expected 1), confirming the earlier false-success message. The Express listen callback now handles its error before logging success. Historical local evidence is in review-audit/startup-before-fix.log; no fake test/fix commits or peer review are claimed.

History update local evidence: 106/106 tests, services 100/100/100, overall 90.76/90.90/95.21, MCP 12/12, SPEC 32/32. Codespaces/browser and remote CI for this patch remain pending; actual rendered-browser checks are blocked locally by the missing browser binary.

## 2026-11-28 — discovery and organizer-only registrations

User requested continuation after acc5a1d passed all four remote CI jobs. User screenshots verified history opt-in and an honest no-history message. Prepared literal public title/description/location search, status and own-registration/organization filters; existing unfiltered dashboard/MCP behavior stays compatible. Added an organizer-owned read-only paginated registration list with names/times, excluding emails/credentials/account IDs and suppressing legacy email-as-name values. No account merge or check-in attendance claim. UI adds safe rendered names, pagination, close/refresh/error/empty/loading and response-version protection across search/close/logout; recommendation links can clear obstructing filters. Shared services enforce identities and ownership; SQL stays in repositories. No dependency, migration, new MCP tool, model input, real secret/database edit, CI/threshold change or remote push. Tests use temporary DBs/fake DOM and no real mail/provider calls. User-side UI/remote verification remains pending.

Discovery slice local verification: 116/116 tests; services 100% lines/branches/functions; overall 92.86% lines, 91.82% branches, 96.08% functions; MCP 12/12; SPEC structure 32/32. Temporary DBs/fake delivery/provider only. Actual Codespaces/rendered UI and a new remote run remain pending.

## 2026-11-28 — clubs, membership and in-app event announcements

User requested continuation after discovery commit 1add015 passed all four remote CI jobs. Verified source main before preparing a guarded patch. New additive migration 005 introduces clubs, unique memberships, retained announcements and nullable event affiliation; old migrations stay unchanged. Club service owns verified creation/join, self leave, organizer ownership, optional event affiliation, publication validation and member feed checks. Routes use session identity only; repositories contain SQL. Public club output exposes counts/caller flags, no member directory. Publication is local in-app feed availability, no outbound mail or read receipt. UI supports create/join/leave confirmation, select owned club on event edit, publish from linked card, safe paginated member feed and account/response-version clearing. No real proof transfer, fake membership/attendance, dependency, external model input, MCP tool, CI/threshold edit or remote push. Added tests for actual SQL/HTTP/DOM identity boundaries, event linkage, feed pagination, migration preservation and rollback. Delivery installer backs up the configured real DB privately only when the user runs it, before source writes; local tests use temporary files. User-side new UI/remote checks remain pending.

Club slice local evidence: 128/128 tests; services 100% lines/branches/functions; overall 96.53% lines, 91.48% branches, 97.08% functions; MCP 12/12; SPEC structure 32/32. Fake provider/delivery and temporary databases only; actual new UI and remote CI remain pending.

## 29 November 2026 — attendance slice
User authorized manual attendance after the delivered club slice. Base matched all 109 Git blobs of daae24efa0ddd4775b87f3e14205001d5e224481, whose CI passed https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46187743691. User screenshots separately show successful club creation, event affiliation, announcement and member feed. New migration 006/services/repository/private HTTP/UI implement owner-only explicit check-in/undo with start/cancellation/proof checks, no inferred attendance and no provider/MCP/dependency/private setting/CI/threshold changes. Existing migrations remain byte-identical. Local evidence: 136/136 tests; services 100% lines/branches/functions; overall 96.84% lines, 92.20% branches, 97.32% functions. Temporary DB/fake provider/mail only; actual application/new UI/remote CI remain pending. No remote push or real database modification was performed here.

## 29 November 2026 — delivered attendance and Azure deployment

- Confirmed FIP main `615956891bdce80e02310be0bc309c32153ca962` and https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845: 136/136 tests; service 100% lines/branches/functions; overall 96.84% / 92.20% / 97.32%; test/coverage/MCP/spec and Docker build passed. User showed the future read-only owner panel, with no fabricated attendance.
- User created Azure for Students resources in Austria East after the subscription policy allowed austriaeast/belgiumcentral/denmarkeast/francecentral/spaincentral. Earlier unsupported-region attempts caused avoidable delay; the allowed-region policy was then inspected before creation. VM: Ubuntu 24.04 x64, B2ats_v2, 64 GiB Premium_LRS, restricted SSH plus public HTTP/HTTPS. No PAYG upgrade or paid external hosting was performed.
- User installed distro Docker/Compose, built `fip-club-events:6159568` from the exact clean source commit, configured the Azure hostname and added its exact HTTPS Google callback. Private migration data/settings were generated, downloaded and copied only in the user's environments; the assistant did not receive actual secrets/database content. User initially pasted a Mac SCP command into Codespaces; its missing Downloads path stopped the command, and transfer was completed from the local Mac tab.
- Export/import helpers use private files outside Git, consistent read-only-source SQLite backup, bounded fixed archive members, integrity/foreign-key/migration and per-table digest/count checks, preserved literal env values and overwrite guards. Offline fake-data tests passed tamper/path/symlink/duplicate guards and live-data overwrite protection. No local Docker daemon was available; actual runtime execution evidence came from the user's VM output.
- Deployed private Compose runtime runs the non-root app with persistent local-disk SQLite; Caddy terminates HTTPS and persists certificates. Only Caddy publishes 80/443, app has a healthcheck, and both services restart unless stopped. Import preserved 5 users, 4 events, 2 registrations, 1 proof, 1 club/member/announcement and 0 check-ins; counts are not adoption metrics.
- User VM output confirms HTTPS health. Safari screenshots confirm signed-in identity, retained proof/club/event ownership, four events, the announcement feed and an AI-match recommendation. The assistant web-fetch tool could not open the hostname; no independent web automation or provider usage totals are claimed.
- User performed a real VM reboot. A separate read-only checker matched every row count/hash across all 11 tables to a pre-reboot snapshot, observed app/proxy already running without starting them, and verified HTTPS health. All passed. Earlier Codespaces container restart/replacement persistence was also demonstrated separately.
- This follow-up changes documentation and course.json liveUrl only; runtime source/auth/migrations/dependencies/CI/coverage and real private settings/data are unchanged. The cloud image remains pinned to the application commit above. The guarded docs delivery does not commit/push; user application/new CI for these text changes remains pending until observed.
- Fresh Azure SMTP inbox delivery, production MCP-client use, broad rendered UI/accessibility QA, actual cost meters, host-update audit and the original final submission/defence requirements remain tracked honestly in READINESS.md. No peer review, usage figures or real attendance has been invented.
