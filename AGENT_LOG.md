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
