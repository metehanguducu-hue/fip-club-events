# Event editing and cancellation — 27 November 2026

## Behavior

The organizer of a future active event sees **Edit event** and **Cancel event** on its card.

- Edit opens the existing form with stored values. Save changes updates the event; Discard changes returns the form to creation mode. Local date/time is preserved through editing.
- Cancellation first opens an inline confirmation with **Confirm cancellation** and **Keep event**. Confirming records `cancelled_at`; the event and attendance rows are retained. The card remains visible as Cancelled, registration is disabled and management actions disappear.
- Only the stored organizer may manage an event. The service checks the actual actor, including callers outside HTTP. Anonymous API requests return 401, another user's requests return 403, and unknown IDs return 404.
- Capacity cannot be reduced below the existing registration count. Invalid edits, ended events and cancelled events cannot be changed. Cancellation can be repeated safely without changing the original cancellation timestamp.
- Concrete recommendation/fallback event rows exclude cancelled events. The broader model-output validation work remains pending.

## Database upgrade

- Existing migration `001-initial-migration.sql` is unchanged.
- New migration `002-event-cancellation.sql` adds a nullable `cancelled_at` field.
- `runMigrations()` now applies numbered SQL files once, tracks them in `schema_migrations`, and wraps each migration in a transaction. A legacy database first applies the unchanged CREATE IF NOT EXISTS statements from 001, preserving its existing rows, then applies 002.
- Event SQL is in `src/db/eventRepository.js`; event service rules no longer contain SQL. Capacity checks, registration, edits and cancellation use synchronous transactions.
- No dependency, credential or CI configuration is changed.

## Actual verification

- `npm test`: **32 passed, 0 failed** in the review environment (Node.js 24.22.3). Rerun in the Codespace (previously Node.js 22.23.4).
- Ownership checked in service and HTTP tests; owner ID remains unchanged when a different organizer ID is supplied in a request.
- Capacity validation leaves stored data untouched on failure; saved updates retain attendance and event ID.
- Cancellation tests retain the existing attendance rows, reject further registration/editing, return stable results for repeated cancellation and preserve state in public event lists.
- A legacy-schema test preserves user IDs, password hashes, event IDs and registrations; migrations run twice without applying 002 twice or resetting cancellation data.
- Headless Chromium checks passed for create, edit, discard, local date round-trip, attendance retained after edits/cancellation, both confirmation choices, cancellation after reload and absence of management actions for other accounts.
- Editor and page fit at 380, 768 and 1280 px. Prior authentication, per-user Registered state, errors/loading, keyboard handling and credential-free model fallback checks still pass. No browser JavaScript errors.
- Existing baseline assertions remain. The former top-level DB checks still execute before the new migration test. Project-wide coverage has not been certified by this slice.

## Apply in Codespaces

Upload `fip-event-manage-update.py` to the project root. In a new Bash terminal:

```bash
cd /workspaces/fip-club-events
python3 fip-event-manage-update.py && npm test
```

The installer verifies the last event-creation baseline and backs up affected source files outside the project under `/workspaces/fip-event-manage-backups/`. If the default `database.sqlite` exists, it also makes a consistent local SQLite backup before writing source files; it does not upload it. Unexpected source edits or a failed backup stop the update.

Restart the application to apply the numbered migration. With the current local test configuration:

```bash
lsof -tiTCP:3001 -sTCP:LISTEN | xargs -r kill
PORT=3001 GOOGLE_CLIENT_ID=local-test-client GOOGLE_CLIENT_SECRET=local-test-secret npm start
```

Keep the server terminal open. Refresh the application, sign in, and find FIP Coding Workshop. Edit its title/location/capacity and save; refresh to verify. Then use Cancel event, first Keep event, then confirm cancellation when ready to test cancellation. Do this on the test event. Its card should show Cancelled and retained attendance counts after reload.

Management of clubs/admin roles, attendee lists, attendee cancellation policy, complete AI/MCP requirements, real Google OAuth configuration and final production deployment remain separate project tasks.
