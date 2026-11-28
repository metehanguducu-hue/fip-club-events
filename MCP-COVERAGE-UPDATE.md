# MCP authentication and coverage update — 28 November 2026

## Approved scope

The user approved the MCP identity/authorization corrections and CI coverage work. Five existing tool names remain unchanged. No dependency was installed or removed, no real secret/.env was edited, no existing migration was rewritten, no threshold was lowered and nothing was pushed remotely.

The former register_event trusted a caller-supplied userId and accepted a request without a token. The existing 12 protocol checks did not detect it. The project tools now require a real, random, short-lived credential tied to a web-session user. A mismatching optional userId returns a tool error; it never selects the actor.

## Account behavior

Normal password and Google login are retained. The signed-in page adds a collapsed MCP access panel to create, copy or revoke access. Tokens last 15 minutes, are only held in page memory and are not printed into the page or stored in localStorage. The copied token is a credential and must be kept private. Replacement and logout invalidate that web session's token; another session is independent. Closing the page alone does not revoke a token: it expires after 15 minutes.

Migration 003 creates mcp_tokens with a SHA-256 token hash, owner, session and expiry/revocation metadata. Migration tests still verify preserved user IDs/password hashes/events/registrations and one-time execution; their expected migration count is updated from two to three. Token issuance uses a transaction to replace the session credential. Old migrations are unchanged.

Shared services validate token expiry and user existence. SQL stays in the repository layer. MCP starts migrations and loads optional .env configuration without logging values or replacing process environment settings. Known application errors are returned as tool errors; internal startup errors are generic. The server still writes only protocol JSON to stdout.

A minimal /health endpoint is included. This alone does not verify a deployment or persistent production storage.

## Tests and measured coverage

Local Node 24.22.3 verification:

- 76 tests pass, including all prior behavior tests plus token service/API, real MCP subprocess and dashboard module tests.
- Service-layer lines, functions and branches: **100% each**, enforced by coverage:services.
- Overall src JavaScript: **87.37% lines, 85.06% branches, 93.66% functions**, enforced at 80% each by coverage:overall.
- The overall measure now includes src/public/app.js running its actual code in a minimal DOM harness. Test files/bootstrap are excluded. No production file is excluded to lift a score.
- The original MCP checker passes 12/12 on a clean temporary database.
- Tests never call live Google/Gemini. The SDK construction edge test mocks fetch before generation.
- Previously uncovered cases now have tests: Google profile name defaults/racing insertion, guarded cancellation which cannot delete a row, same-date recommendation sorting/missing descriptions, real SDK construction without live networking.
- A small try/catch/finally cleanup refactor keeps a single error fallback return after timer cleanup; it does not disable or ignore coverage.

CI retains Node 22 and now calls the coverage scripts instead of repeating the same service command. Local Node 22 and remote GitHub CI have not been run here; the user should run the supplied commands in Codespaces and then verify real CI when ready to publish commits. The remote repository/history was not present in the ZIP.

The existing structural ex3 check now only flags the unavailable Git history/AGENT_LOG material in this review copy; MCP layering and AC-18 test traceability pass. No structural checker was weakened.

## UI verification boundary

The dashboard module tests verify labeled forms, sign-in, registration, interest submission, safe recommendation text, token creation/copy/revoke and logout. The new MCP panel has not been rechecked in a live local browser: the environment's Chromium launcher exists but its browser binary is missing. Existing earlier browser verification remains recorded separately. Check the new panel in the user's Codespace after applying the update; normal sign-in and token revocation have real HTTP tests.

## Apply

Stop the server. Put fip-mcp-coverage-update.py in /workspaces/fip-club-events and run:

    python3 fip-mcp-coverage-update.py && npm test && npm run coverage

Then restart normally:

    env -u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET -u PUBLIC_BASE_URL -u GEMINI_API_KEY PORT=3001 npm start

On startup, new migration 003 is applied once. Sign in and check the MCP access panel. Copy a token privately; never send it in chat. Sign out to revoke it. The original 12 protocol checks can be run separately.

The installer checks source hashes, backs up changed sources and restores them if a write fails. It does not itself run migrations or alter .env, keys, users, events or registration rows. Existing unmatched source edits cause a preflight refusal rather than an overwrite.

## Remaining review items

This update completes the authorized MCP/coverage slice, not the whole hand-in. The original FIP rubric, deployment decision, Dockerfile/.env.example/AGENT_LOG omitted from the review archive, current UI evidence, defence/readiness notes and actual Git/CI history still need checking. The peer-review requirement belongs to the Web Development template and must not be claimed complete without real partner evidence or imposed on FIP without its instructions. Registration creation for past events and the declared university-domain restriction/attendance-history scope remain separate findings from the audit.
