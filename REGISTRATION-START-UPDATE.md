# Registration start cutoff — 28 November 2026

## Problem and behavior

The old shared registration service rejected cancelled/full/duplicate events but did not reject an event whose start time had passed. Both HTTP and MCP could therefore create a new registration after the event started.

New registration now requires a parseable date strictly later than the service clock. Equality is closed. Invalid dates and invalid injected clocks fail closed. The check is in the same database transaction as the existing eligibility/capacity checks; no attendance row is removed. Current HTTP and MCP entry points use the server clock, not supplied body/tool clock fields. The optional injected service clock exists for deterministic testing; MCP dispatch uses its existing authenticated-call clock.

The dashboard disables registration for past/exact-start/invalid dates and shows Registration closed. Existing attendance still shows Registered. A stale page cannot bypass the backend; its registration handler reloads cards after success or failure. Old sample events and registration rows are preserved.

## Verification

New AC-36 tests failed before the service fix. Post-fix npm test passes 80 tests; npm run coverage passes the unchanged 100% service and 80% overall gates. Local measured overall coverage is 87.51% lines, 85.90% branches and 93.66% functions; service lines/branches/functions are 100%. Legacy MCP checker passes 12/12. The real MCP subprocess test also tries a past event and confirms no registration was inserted.

Cancellation fixtures now create historical attendance before advancing/malforming the date, retaining the existing cancellation/row-preservation assertions. Positive duplicate/capacity fixtures use future dates. These fixture changes are required by the new registration invariant; they do not relax assertions or coverage thresholds.

The new UI is verified in the module's DOM harness. A rendered browser check is still required in the user's Codespace. Remote CI for the preceding 244da62 commit was green; CI for this newer fix must be checked after delivery/push. No actual Google/Gemini calls were made by the local tests.

## Apply and check

Stop the development server, put fip-registration-start-update.py in the project root and run:

    python3 fip-registration-start-update.py && npm test && npm run coverage

Restart using the existing Codespaces command. Refresh the dashboard: old unregistered sample events should show Registration closed, old registrations should remain Registered, and a new future event should still allow registration. Do not click Register on live data just for a screenshot unless you intend to register.

The installer checks source hashes, backs up changed files and restores attempted writes on failure. It edits code/tests/docs only; it does not run migrations or edit .env or the existing database. A changed source version is refused before any write. No commit/push, dependency install or CI edit is performed.
