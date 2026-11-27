# Event creation slice — 27 November 2026

## Behavior

Signed-in users can open **Create an event** above the Campus Events list and supply title, optional description, local date/time, location and maximum attendees. The creator's authenticated account is saved as organizer. The new card appears immediately and displays **Organized by you** for its creator; event registration keeps working normally.

For this slice any authenticated account may organize its own new event. A separate global organizer/admin role is not introduced. Edit, cancellation, attendee management and club administration remain subsequent work.

## Validation and architecture

- Service function `createEvent(userId, input)` verifies that the actor is a real existing account, independently of HTTP middleware.
- Title: trimmed 3–120 characters; description: optional, up to 2000 characters; location: trimmed 1–160 characters.
- Capacity: integer from 1 to 100000. Malformed types and missing fields return JSON HTTP 400.
- Date: valid calendar date/time with an explicit timezone, in the future. The browser converts its local date/time to UTC for the request. Events are stored as ISO UTC and shown in the browser's local timezone.
- Organizer IDs and user IDs supplied in the body cannot override the session actor.
- The route delegates rules to the service; SQL INSERT is in `src/db/eventRepository.js`.
- The form has explicit labels, required/type/length constraints, busy/disabled controls, success/error feedback and keyboard focus handling. Output text is escaped before display.

## Changed files

`src/db/eventRepository.js`, `src/services/eventService.js`, `src/routes/events.js`, `src/public/index.html`, `src/public/app.js`, `src/services/eventService.test.js`, `src/routes/events.test.js`, `SPEC.md`, and this document.

No existing database rows or migrations are modified; the existing events schema already supports creation. No dependencies, credentials, lockfile or CI rules are changed.

## Actual verification

- `npm test`: **25 passed, 0 failed** in Node.js 24.22.3. Run it again in the Codespace's Node.js 22.23.4 after applying.
- Existing 20 tests retained, plus creation service/API checks covering success, list/detail visibility, registration into a new event, validation without partial writes, timezone conversion, missing/unknown actors and spoofed organizer IDs.
- Headless Chromium: form hidden while signed out; visible after login; creation succeeds and the card persists after reload; organizer badge and escaped description text are correct; past dates and aborted requests show feedback; controls disable and recover correctly.
- Creation form fits at 380, 768 and 1280 px with no horizontal overflow.
- Previous login, logout, registered-state, per-user state, keyboard/error feedback and model-key-free AI fallback checks still pass. No browser JavaScript errors.
- Real Google OAuth and the entire production deployment remain outside this verification. The project-wide coverage gate has not been certified by this slice.

## Apply and manually verify

Upload `fip-event-create-update.py` to the project root. In a new Bash terminal:

```bash
cd /workspaces/fip-club-events
python3 fip-event-create-update.py && npm test
```

The installer backs up affected source files under `/workspaces/fip-event-create-backups/` and checks that they still match the previous registration update. Unexpected local changes stop the installation before any file is overwritten. It does not touch the database or `.env`.

After passing tests, restart the port-3001 server and keep its terminal open:

```bash
lsof -tiTCP:3001 -sTCP:LISTEN | xargs -r kill
PORT=3001 GOOGLE_CLIENT_ID=local-test-client GOOGLE_CLIENT_SECRET=local-test-secret npm start
```

Refresh the application, sign in, expand Create an event, and create an event with a future date and positive capacity. It should appear in Campus Events with zero registrations and Organized by you. Refresh to verify persistence. Fake OAuth values are for local password testing only.
