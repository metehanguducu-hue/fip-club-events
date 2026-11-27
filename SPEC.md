# Club Events – University Event Management System

## Project option
Club events

## Goals
- Allow students to discover and register for university club events with instant capacity tracking and confirmation.
- Allow club organizers to create, manage, and broadcast events to student members with attendance tracking.

## Non-goals
- Payment processing or ticket fee collection (all university club events are free).
- Real-time chat or direct messaging between event attendees.
- External public ticketing outside the university domain.

## Constraints
- All users must authenticate with a valid university email address.
- Event capacity is strictly enforced; overbooking is prohibited by transactional concurrency checks.

## The model feature
- Model: Google Gemini API (via `@google/genai`)
- Input: Student's past registered event categories, club memberships, and current date.
- Output: A JSON-formatted list of personalized event recommendations with short rationale text.
- When it fails: If the model provider times out (>3 seconds), returns a rate-limit error (429), or fails due to network issues, the system catches the exception, logs a warning, falls back to trending/upcoming events, and displays a friendly banner: "AI recommendations currently unavailable; showing popular events instead."

## Auth
- Event creation: Any authenticated user may create an event and becomes its organizer. There is no separate global organizer role in this slice; edit/cancel permissions are enforced in the service using the stored organizer ID.
- Local: Email and password authentication with bcrypt (10 rounds). New passwords require at least 8 characters and at most 72 UTF-8 bytes. Input types and lengths are checked in the auth service.
- Provider: Google OAuth (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`).
- Linking: Only a verified Google email may select an existing account. Local and Google emails use the same trim/lowercase normalization; existing user IDs and password hashes are preserved. Re-registering an existing Google account cannot add a password. Ambiguous legacy email matches are rejected.
- Session: Both methods use the same Passport session. Passport 0.7 regenerates the session during login; logout invalidates it. Client-supplied demo email/ID headers are not credentials.
- Current scope: Valid email syntax is checked. A university-domain allowlist has not been configured yet; the university-email constraint remains a project follow-up.

## MCP tools
| Tool | What it does | Who may call it |
| --- | --- | --- |
| `list_club_events` | Returns a list of all upcoming university club events with current registration counts. | Any authenticated user or student |
| `register_event` | Registers the calling user for a specified event ID, checking capacity constraints. | Any student member |
| `recommend_events` | Generates AI-powered event recommendations based on user interests and attendance history. | Any authenticated student |

## UI
- Stack: Node.js, Express, SQLite, and vanilla HTML/CSS/JavaScript with responsive layout and clear states.
- Screens:
  1. **Events Dashboard:** Browse, search, and filter upcoming club events.
  2. **Event Details & Registration Screen:** View full event description, location, organizer, capacity status, and register/cancel attendance.
  3. **Organizer Management Console:** Create events from the signed-in dashboard (implemented). Editing and cancellation are available to the event owner. Attendee lists remain a subsequent slice.
  4. **Authentication Screen:** Sign in / sign up via local credentials or Google OAuth.

## Architecture
- Requests arrive via HTTP route handlers (or MCP tools) → Service Layer (contains all business rules, auth, capacity checks, and AI fallback logic) → Data Access Layer (SQL queries) → SQLite Database.
- Layering exception: MCP tools talk directly to the shared service layer, never to the database or SQL layer.
- **Request Trace (Event Registration):** 
  1. An HTTP POST request arrives at the route handler (`src/routes/events.js`).
  2. The route handler authenticates the user and extracts `userId` and `eventId`.
  3. The route handler calls the service layer function `registerUserForEvent(userId, eventId)` in `src/services/eventService.js`.
  4. The service layer initiates an atomic database transaction (`BEGIN TRANSACTION`), checks event existence, checks for duplicate registrations (`AC-9`), verifies capacity against current registration count (`AC-2`), and executes the database insert (`AC-1`).
  5. Upon success, the transaction is committed (`COMMIT`) and a success response status (201) is returned to the client by the route handler.

## Acceptance criteria
- [AC-1] A student who registers for an event with available free places sees a success message and a new registration row appears in the database.
- [AC-2] A student who attempts to register for an event with no free places sees "This event is full", and no new registration row appears in `registrations`.
- [AC-3] A signed-in user can organize a new event with title, description, future date/time, location and maximum capacity; it immediately appears on the events list. In this slice, the creator is the organizer of their event.
- [AC-4] A student can sign up using email and password with secure password hashing.
- [AC-5] A student can sign in using Google OAuth, and if an account with the same email already exists locally, the accounts are successfully linked.
- [AC-6] An attendee can cancel their registration for an event up to 24 hours before the event start time, freeing up a spot in capacity.
- [AC-7] The AI event recommendation feature accepts student attendance history and interests, and outputs personalized event recommendations.
- [AC-8] When the AI model provider is slow (>3s), rate-limited, or down, the system catches the error, falls back to top upcoming events, and displays a non-blocking UI notification.
- [AC-10] Local login with valid email and password succeeds and establishes a session.
- [AC-11] Local login with invalid email or password fails with 401 Unauthorized.
- [AC-12] Registration normalization ensures email addresses are stored in lowercase.
- [AC-13] Registration fails if the email already exists, preventing duplicate accounts.
- [AC-14] Logout terminates the session and returns success.
- [AC-15] Malformed or non-text credentials and invalid registration names/password lengths return HTTP 400 with a readable JSON error.
- [AC-16] Only verified Google emails can select/link existing accounts; re-registration cannot add a password to a Google-only account.
- [AC-17] Event registration requires a real authenticated session. Demo email/ID headers and body fields cannot impersonate a user.
- [AC-18] Email registration, login and logout forms support labels, keyboard focus, loading/error/success states, and fit at 380, 768 and 1280 pixels.

### Slice 1: sign-in and events dashboard

- [AC-19] Event cards show a disabled "Registered" button for the signed-in user's existing registrations, including full events and after reload/re-login. Other users' registration identities are never exposed.

- [AC-20] Invalid event fields return HTTP 400 and no event is saved. Dates require an explicit timezone and must be in the future; capacity must be a positive integer.
- [AC-21] Event creation requires an authenticated account. The session user becomes organizer, regardless of supplied organizer IDs. This check is also enforced in the service for non-HTTP callers.

- [AC-22] Only the organizer can update a future, active event; its ID, owner and existing registrations are preserved.
- [AC-23] Another user's edit or cancel attempt returns 403. Anonymous callers return 401; ownership is also checked in services for non-HTTP callers.
- [AC-24] An edit cannot reduce capacity below the existing registration count; invalid edits leave the stored event unchanged.
- [AC-25] The organizer can cancel a future event after UI confirmation. Existing rows/registrations remain, new registration and editing close, and cancellation remains visible after reload. Repeating cancellation is idempotent.
- [AC-26] Numbered migrations apply once and preserve existing users, password hashes, event IDs and registrations when upgrading the legacy schema.

## Traceability
| Criterion | Test |
| --- | --- |
| AC-1 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-2 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-3 | `src/services/eventService.test.js`, `src/routes/events.test.js`; browser checks in `EVENT-CREATION-UPDATE.md` |
| AC-4 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-5 | `src/routes/auth.test.js` |
| AC-6 |  |
| AC-7 |  |
| AC-8 |  |
| AC-9 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-10 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-11 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-12 | `src/services/authService.test.js` |
| AC-13 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-14 | `src/routes/auth.test.js` |
| AC-15 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-16 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-17 | `src/routes/events.test.js` |
| AC-18 | Browser verification recorded in `AUTH-UPDATE.md` |
| AC-19 | `src/services/eventService.test.js`, `src/routes/events.test.js`; browser verification in `REGISTRATION-UPDATE.md` |
| AC-20 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-21 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-22 | `src/services/eventService.test.js`, `src/routes/events.test.js`; browser checks in `EVENT-MANAGEMENT-UPDATE.md` |
| AC-23 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-24 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-25 | `src/services/eventService.test.js`, `src/routes/events.test.js`; browser checks in `EVENT-MANAGEMENT-UPDATE.md` |
| AC-26 | `src/db/db.test.js` |

## Spec vs result
- Local authentication: implemented with input validation, bcrypt, shared Passport sessions and verified-email Google linking. SQL for user lookup/creation is in `src/db/userRepository.js`.
- The event HTTP registration tests now use real login cookies instead of demo user identities.
- Local forms and loading/error/success states are implemented. See `AUTH-UPDATE.md` for actual verification and remaining project work.
- Coverage has not been certified by this auth update; the existing thresholds and unrelated AI/MCP work are unchanged.

### Slice 3: Event registration with capacity control

**Feature:** Student registration for university club events.

**Goal:** Allow authenticated students to register for available club events while preventing duplicate registrations and overbooking.

**Acceptance criteria:**

- [AC-1] An authenticated student can register for an event with available capacity. The registration is saved in the database and a success message is displayed.
- [AC-2] A student cannot register for an event that has reached its maximum capacity. The system returns HTTP 409 and displays "This event is full."
- [AC-9] A student cannot register for the same event more than once. The system returns HTTP 409 without creating a duplicate registration.

**Implementation requirements:**
- Store event registrations in SQLite using a database migration.
- Implement registration and capacity checks in the service layer.
- Provide an API endpoint for event registration.
- Require authentication before allowing registration.
- Display registration results and errors in the user interface.
- Add automated tests for successful registration, full events, and duplicate registrations.

**Traceability:**

| Criterion | Test |
| --- | --- |
| AC-1 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-2 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-9 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
