# Participant registration cancellation

## Result

A registered student can use Cancel my registration on an event card. The card first asks for confirmation and offers Keep my place. Confirmation removes only the student's own registration, updates the attendance count and makes that place available again. The event and other students' registrations remain unchanged.

The event must be active and start at least 24 hours later. Exactly 24 hours before start is allowed; one millisecond after that deadline is refused. Cancelled events retain their existing attendance rows. Invalid dates fail closed. The server calculates and rechecks the deadline, so a stale page cannot bypass it.

Cards display the cancellation deadline, disable personal cancellation when it is closed, show loading/error/success states and refresh the event list after the request. Successful cancellation clears stale recommendation cards using the existing refresh behavior. Reloading or signing in again reflects the removed registration. A participant may register again if a place remains available.

## Implementation

- API: `DELETE /api/events/:id/registration`, using the existing session authentication middleware.
- The route always passes `req.user.id`, ignoring body/header identity claims.
- Service: `cancelEventRegistration` in `src/services/eventService.js`, with actor, event, own-registration and deadline checks inside the existing immediate transaction.
- SQL: guarded deletion by `(user_id, event_id)` in `src/db/registrationRepository.js`.
- Event-list responses add only the current user's cancellation eligibility and deadline; they do not expose registration identities.
- Repeated cancellation returns 404 once the caller no longer has a registration, without affecting other records.
- Organizer cancellation, OAuth, Gemini, existing registration creation, migrations and MCP tools keep their existing behavior. No dependencies or secrets/environment files were changed.

## Verification

`npm test`: 65 tests pass, including all previous 52 tests plus 13 service/API cancellation tests. Existing tests were not weakened or removed.

New automated checks cover:

- successful personal cancellation, full-event capacity release and re-registration;
- exact 24-hour boundary and one-millisecond cutoff, timezone offsets, already-started and malformed-date events;
- invalid actors/IDs, missing events/registration, another participant's registration and organizer-cancelled events;
- real HTTP sessions, forged user IDs/emails, logout/re-login persistence and repeated concurrent cancellation;
- user-specific eligibility/deadline fields and rechecking after an event's time changes.

Local browser checks used a temporary database, fake OAuth configuration and no live model key. They verified full-event cancellation, disabled within-24-hour controls, confirmation/Keep my place and keyboard focus, mutually exclusive organizer/personal confirmations, loading states, preserved other attendance, reload and re-registration, network errors, server deadline errors, logout and 380/768/1280 pixel layouts. No browser JavaScript errors occurred.

The existing screenshot evidence from the user's Codespace confirms Google login and live structured Gemini recommendations before this slice. Those integrations have not been reconfigured. This slice still needs the user's Codespace browser check after applying it. Full-project coverage thresholds were not changed or certified by this update.

## Apply

1. Put `fip-registration-cancel-update.py` in `/workspaces/fip-club-events`.
2. Stop the running server. Run `python3 fip-registration-cancel-update.py` and then `npm test`.
3. Restart the server from the same folder. In this Codespace use:

   `env -u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET -u PUBLIC_BASE_URL -u GEMINI_API_KEY PORT=3001 npm start`

4. Refresh the browser and use the future AI and Web Development Workshop. Register, choose Cancel my registration, confirm, then check that the registration count decreases and Register becomes available again.

The installer preflights every changed source hash, backs up changed source files, refuses conflicting versions before writing and restores original source contents if a write fails. It is safe to run again. It does not change `.env`, keys or database contents; applying the installer alone does not cancel any real registration.
