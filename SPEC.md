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
- Student privileges require proof of ownership of a valid @tu-sofia.bg university email. Account sign-in may use an existing Gmail/Google or local account; public event discovery remains available without sign-in.
- Event capacity is strictly enforced; overbooking is prohibited by transactional concurrency checks.

## The model feature
- Model: Google Gemini API (via `@google/genai`)
- Choice and reason: Gemini's Node.js SDK fits the existing application stack. Text recommendations suit the available event descriptions and explicit interests, without requiring image input. The model supplies candidate selections and short match reasons; application code retains authority over eligibility and event facts through validation and a deterministic fallback.
- Input (current slice): Up to six user-entered interests, the current date, and up to 30 real upcoming campus events with free places. Account details, emails and registration history are not sent to the provider. With useHistory enabled, a separate local step uses topics from the session/token owner's latest 20 valid past registrations after the provider/fallback completes. Explicit interests retain priority, then local topic overlap, then provider rank/date/ID. Club-membership matching remains a follow-up. Registration does not establish physical attendance.
- Local personalization is opt-in. Without it, the existing recommendation shape/order stays unchanged. When enabled, the response includes an honest history status and labels local history/interest choices separately from AI choices. History lookup failure preserves ordinary suggestions without exposing database errors.
- Output: JSON event IDs and short match reasons. IDs are checked against the supplied candidate set and freshly read events; displayed titles, dates, locations and free places always come from SQLite. At most three cards are shown; cancelled, started/past and full events are excluded.
- When it fails: If the model provider times out (>3 seconds), returns a rate-limit error (429), or fails due to network issues, the system catches the exception, logs a warning, falls back to the earliest upcoming events with free places (optionally reranked locally from registration history), and displays a friendly banner: "AI recommendations currently unavailable; showing upcoming events instead."

## Auth
- Event creation: Any authenticated user may create an event and becomes its organizer. There is no separate global organizer role in this slice; edit/cancel permissions are enforced in the service using the stored organizer ID.
- Local: Email and password authentication with bcrypt (10 rounds). New passwords require at least 8 characters and at most 72 UTF-8 bytes. Input types and lengths are checked in the auth service.
- Provider: Google OAuth (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`).
- Linking: Only a verified Google email may select an existing account. Local and Google emails use the same trim/lowercase normalization; existing user IDs and password hashes are preserved. Re-registering an existing Google account cannot add a password. Ambiguous legacy email matches are rejected.
- Session: Both methods use the same Passport session. Passport 0.7 regenerates the session during login; logout invalidates it. Client-supplied demo email/ID headers are not credentials.
- University eligibility: the account must verify its own exact @tu-sofia.bg address using an emailed eight-digit code before event creation, editing, registration or project MCP access. Existing organizer/participant cancellations remain available subject to ownership and time rules. Google sign-in alone, a claimed university address or client-supplied verification flags do not grant eligibility.
- The verification challenge code expires after 10 minutes, locks after five wrong attempts, and is replaced by a newer request. Confirmed university proof is stored separately and survives re-login/restart. Database-enforced one-minute/per-hour request limits apply. Only HMAC code hashes are stored; a university address can belong to one account. SMTP delivery errors never return provider details or usable codes.

- Club permissions: a club creator is its organizer and first member. Only a verified organizer can affiliate an owned event and publish an in-app announcement. Current members can read that club’s retained feed; membership removal closes access. Public discovery exposes counts/caller flags, not a member directory. No new sign-in method, global role or MCP tool is added.

## MCP tools
| Tool | What it does | Who may call it |
| --- | --- | --- |
| `list_club_events` | Returns a list of all upcoming university club events with current registration counts. | A user with a valid MCP access token |
| `register_event` | Registers the calling user for a specified event ID, checking capacity constraints. | The token owner; arbitrary user IDs cannot grant authority |
| `recommend_events` | Selects real upcoming campus events using explicit interests and validated model output; optional useHistory matches the token owner's past registrations locally. | A user with a valid MCP access token |

## UI
- Stack: Node.js, Express, SQLite, and vanilla HTML/CSS/JavaScript with responsive layout and clear states.
- Screens:
  1. **Events Dashboard:** Browse, search, and filter upcoming club events.
  2. **Event Details & Registration Screen:** View full event description, location, organizer, capacity status, and register/cancel attendance.
  3. **Organizer Management Console:** Create events from the signed-in dashboard (implemented). Editing and cancellation are available to the event owner. Organizers can inspect paginated registrations (names and registration times) for their own events, including past/cancelled events; a separate organizer-only check-in panel records confirmed attendance.
  4. **Campus Clubs & Announcements:** Public club directory; verified-student club creation/joining, own-membership leave, member-only event feed and organizer publication. Broadcast means an in-app club feed, not an email or receipt service.
  5. **Authentication Screen:** Sign in / sign up via local credentials or Google OAuth.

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
- [AC-7] The AI event recommendation feature accepts student attendance history and interests, and outputs personalized event recommendations. Implementation boundary: the current data source is past event registrations; these do not prove physical attendance. Those records contribute through local topic matching after AI selection, without being sent to the provider.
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

- [AC-38] A signed-in user may opt in to local personalization from their own latest 20 valid past event registrations. Body IDs/history cannot impersonate another account. Disabled history is not read. Provider input remains identical to the interest-only request. Final choices remain fresh, available events from the original 30-candidate pool, with at most three cards and honest empty/unavailable/source labels. The same service behavior applies to HTTP and MCP.
- [AC-39] If the configured application port is occupied, startup exits unsuccessfully and reports the listen error without printing a successful-start message or secrets.

### Slice 10: Event discovery and organizer registrations

- [AC-40] Public event discovery supports a literal case-insensitive, Unicode-normalized search across title/description/location and status filters all/upcoming/available/full/past/cancelled. Upcoming/available/full exclude cancelled and unparseable-date events; past includes the exact start. Personal registered/organized views require the session actor; request IDs cannot select another account. Filters compose, preserve existing order, return a useful empty state, and reset safely on logout. A recommendation link can reveal an event hidden by dashboard filters.
- [AC-41] Only the stored event organizer can read registrations through GET /api/events/:id/attendees. Service checks apply to direct callers too. Return pages of 50 names/UTC registration times, a count and navigation metadata; never return email fields, user IDs, credentials or university proof. Empty/email-like legacy display names become Student. Anonymous/other-owner requests receive 401/403; malformed IDs/pages receive 400 and unknown events 404. Read-only inspection works for past/cancelled events. Reload reflects cancellation. The dashboard clears private rows on close, reload and logout; delayed responses cannot restore a closed/previous-account list. A registration is not evidence of physical attendance.

### Slice 11: Clubs, membership and event announcements

- [AC-42] A verified signed-in student can create a named club and becomes its organizer/first member atomically. Public club discovery shows name/description/count and only the current account's membership/ownership flags. Equivalent normalized names cannot create duplicate clubs. Verified students can join once; a member may leave their own club even after proof removal, while the organizer cannot leave. Membership and event registration are separate; leaving never removes event registrations or changes accounts/proofs. Actor IDs come from the session; supplied IDs cannot select another membership.
- [AC-43] An organizer may optionally link their own event to a club they organize when creating/editing. Existing events remain unassigned after upgrade. Only the stored club owner may choose that affiliation; owning a different club or joining this one is insufficient. Edits preserve the stored affiliation when the field is omitted, and null explicitly removes it. Existing event ownership/time/capacity and registration rules remain in force.
- [AC-44] A verified club organizer can publish a 1-1000-character in-app announcement about their own real, active, upcoming event linked to that club. Other accounts, forged owner IDs, invalid input, unrelated/missing/closed/cancelled events cannot publish. Only current club members can read its retained, newest-first feed in pages of 20. New members can read earlier posts; leaving revokes access. Feed output includes public current event details/message/time, not member/author emails, credentials or university proof. UI uses escaped/text nodes, loading/error/empty/retry/navigation and clears private feed/drafts on logout; late responses cannot restore old account state. No email, push delivery or read receipt is claimed, and club membership/messages are never sent to Gemini.
- [AC-45] New migration 005 adds clubs/memberships/announcements and nullable event affiliation once; migrations 001-004 are unchanged. Existing users/password hashes, university proof, event IDs/cancellation state and registration rows are preserved. Upgrade creates no fabricated clubs/members/announcements. Installer refuses changed source, takes private backups and does not run migrations; normal server/MCP startup applies the additive migration.

### Slice 12: Organizer check-in attendance

- [AC-46] Only the stored event owner may read GET /api/events/:id/attendance, enforced in the shared service before querying private rows. Return 50 registrations per page with a registration ID, safe display name, registration time and optional check-in time, plus total/checked-in counts and canMark/reason. Never expose account IDs, emails, credential fields or marking actor IDs. Read-only access works before start, for cancelled events and after proof removal. Invalid actor/owner/ID/page and unknown events receive 401/403/400/404. Public event and legacy roster outputs remain unchanged. Private UI clears on close, event reload and logout; late requests and stale row actions cannot restore it.
- [AC-47] Only a verified stored event owner may PUT /api/events/:id/attendance/:registrationId with strict boolean attended. The server clock must be valid and at/after the valid event start; cancelled/future events reject both marking and correction with 409. The registration must belong to that event. Actor/timestamp/body identity claims cannot override these checks. Marking is explicit and idempotent; repeated true preserves the first timestamp. False removes the mark and is safe to repeat. Never create a registration, mark unregistered students, alter capacity or infer absence. Checks/write are one transaction and failures roll back. The dashboard shows Not recorded / Checked in, Mark attended / Undo check-in, current counts, read-only reasons and loading/error/reload states. Ambiguous write failure requires a fresh read before retrying. Confirmed attendance is an organizer assertion, not independently verified physical presence; no QR, self-check-in or bulk attendance is claimed.
- [AC-48] Additive migration 006 creates event_attendance keyed to registrations with a recorded owner and server UTC time. Migrations 001-005 stay unchanged. Upgrade/repeat startup preserve existing users/hashes, proof, clubs/memberships, announcements, events and registrations, and fabricate zero check-ins. A fresh database connection reads an explicit persisted mark. Deleting a registration cascades only its associated mark. The guarded installer takes private consistent DB/source backups without running migrations or editing private settings; ordinary startup applies 006 once.

## Traceability
| Criterion | Test |
| AC-46 | `src/services/attendanceService.test.js`, `src/routes/attendance.test.js`, `src/public/app.test.js` |
| AC-47 | `src/services/attendanceService.test.js`, `src/routes/attendance.test.js`, `src/public/app.test.js` |
| AC-48 | `src/db/db.test.js`; installer preservation checks |
| AC-42 | `src/services/clubService.test.js`, `src/routes/clubs.test.js`, `src/public/app.test.js` |
| AC-43 | `src/services/clubService.test.js`, `src/routes/clubs.test.js`, `src/public/app.test.js` |
| AC-44 | `src/services/clubService.test.js`, `src/routes/clubs.test.js`, `src/public/app.test.js` |
| AC-45 | `src/db/db.test.js`; guarded-installer/backup checks |
| AC-40 | `src/services/eventDiscovery.test.js`, `src/routes/eventDiscovery.test.js`, `src/public/app.test.js` |
| AC-41 | `src/services/eventDiscovery.test.js`, `src/routes/eventDiscovery.test.js`, `src/public/app.test.js` |
| --- | --- |
| AC-38 | `src/services/registrationHistory.test.js`, `src/routes/registrationHistory.test.js`, `src/public/app.test.js`, `mcp-server/project.test.js` |
| AC-39 | `src/test/server-startup.test.js` |
| AC-1 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-2 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-3 | `src/services/eventService.test.js`, `src/routes/events.test.js`; browser checks in `EVENT-CREATION-UPDATE.md` |
| AC-4 | `src/services/authService.test.js`, `src/routes/auth.test.js` |
| AC-5 | `src/routes/auth.test.js` |
| AC-6 | `src/services/registrationCancellation.test.js`, `src/routes/registrationCancellation.test.js`; browser checks in `REGISTRATION-CANCELLATION-UPDATE.md` |
| AC-7 | `src/services/recommendation.test.js`, `src/routes/recommendations.test.js`; browser checks in `AI-RECOMMENDATIONS-UPDATE.md`. Past-registration topic matching is implemented as a local opt-in step in `src/services/registrationHistory.test.js`, `src/routes/registrationHistory.test.js` and actual MCP/dashboard tests. Explicit organizer check-ins are recorded separately under AC-46/47; recommendation history still uses registrations, not these marks. |
| AC-8 | `src/services/recommendation.test.js`, `src/routes/recommendations.test.js`; browser checks in `AI-RECOMMENDATIONS-UPDATE.md` |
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
- Later verification on 28 November 2026: 76 tests pass; service lines/branches/functions are 100%; overall src is 87.37/85.06/93.66. CI is configured to enforce the existing thresholds; the actual remote run is not yet reviewed. Current scope gaps are tracked in READINESS.md. This does not remove or waive any acceptance criterion.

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
| AC-38 | `src/services/registrationHistory.test.js`, `src/routes/registrationHistory.test.js`, `src/public/app.test.js`, `mcp-server/project.test.js` |
| AC-39 | `src/test/server-startup.test.js` |
| AC-1 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-2 | `src/services/eventService.test.js`, `src/routes/events.test.js` |
| AC-9 | `src/services/eventService.test.js`, `src/routes/events.test.js` |

### Slice 5: Grounded AI recommendations

- [AC-27] AI selections can reference only real, upcoming, non-cancelled events with free places. Database details are re-read after generation, and unknown/duplicate IDs cannot appear.
- [AC-28] The UI accepts up to six interests and shows compact recommendation cards with dates, locations, available places, short reasons and a link to the campus event. Model text is never interpreted as HTML.
- [AC-29] The provider is not called when there are no eligible events. The UI shows a useful empty state rather than inventing events.
- [AC-30] Invalid model output, errors and deadlines use a deterministic upcoming-event fallback; account/topic/event changes clear stale recommendations.

| Criterion | Test/evidence |
| --- | --- |
| AC-27 | `src/services/recommendation.test.js`, `src/routes/recommendations.test.js` |
| AC-28 | Browser verification recorded in `AI-RECOMMENDATIONS-UPDATE.md` |
| AC-29 | `src/services/recommendation.test.js`, `src/routes/recommendations.test.js`; browser verification |
| AC-30 | `src/services/recommendation.test.js`; browser verification |

### Slice 6: Student registration cancellation

- [AC-6] Implemented through `DELETE /api/events/:id/registration`. An authenticated participant may cancel only their own registration when at least 24 hours remain before start; the exact 24-hour boundary is included. The single registration row is removed in the same transaction as the checks, immediately freeing capacity. The event and all other registrations are preserved.
- [AC-31] The session user determines which registration is removed; supplied body/header user identities are ignored. Services require a real actor and never remove another participant's row. Anonymous requests return 401; malformed IDs return 400, missing event/own registration returns 404, and a closed deadline or cancelled event returns 409.
- [AC-32] Event-list responses include the current user's `can_cancel_registration` flag and cancellation deadline. Cards provide confirmation, Keep my place, loading/error/success states and a deadline explanation. Eligibility is checked again on the server; cancellation survives reload/re-login, and the released place can be registered again.

| Criterion | Test/evidence |
| --- | --- |
| AC-31 | `src/services/registrationCancellation.test.js`, `src/routes/registrationCancellation.test.js` |
| AC-32 | `src/services/registrationCancellation.test.js`, `src/routes/registrationCancellation.test.js`; browser checks in `REGISTRATION-CANCELLATION-UPDATE.md` |

Participant cancellation is closed on organizer-cancelled events so the attendance-preservation behavior of AC-25 remains intact. No new MCP tool, migration, dependency, authentication method or environment setting is introduced. Existing registration creation behavior is unchanged.

### Slice 7: MCP identity and coverage

- [AC-33] A real signed-in web session can create a 15-minute MCP token. Only a SHA-256 hash is stored. Replacement, explicit revocation and web logout invalidate the corresponding session's tokens. Expired/unknown tokens fail closed.
- [AC-34] The three existing project tools derive the actor from the token and reject a mismatching optional userId. All use the shared services; clean MCP startup runs migrations. The two original lecture tools remain available without project credentials.
- [AC-35] GET /health returns a minimal 200 JSON readiness response after normal server startup.

| Criterion | Evidence |
| --- | --- |
| AC-33 | `src/services/mcpAuthService.test.js`, `src/routes/mcpToken.test.js`, `src/public/app.test.js` |
| AC-34 | `src/services/mcpAuthService.test.js`, `mcp-server/project.test.js` |
| AC-35 | `src/routes/mcpToken.test.js` |

`npm run coverage` enforces 100% service lines/functions/branches plus at least 80% lines/functions/branches across src JavaScript, including the actual dashboard module exercised in a minimal DOM test harness. Test files and test bootstrap are excluded. Real browser rendering remains a separate verification. No threshold is lowered. CI uses this command without production credentials.


### Slice 8: Registration start cutoff

- [AC-36] New registration is allowed only before a parseable event start timestamp. At the exact start, after start, or with an invalid stored date/clock, the shared service returns HTTP-equivalent 409 and inserts nothing. HTTP uses its server clock; body fields cannot move the cutoff. MCP uses the same service rule. Closed cards disable registration and retain the Registered label for existing attendance; existing attendance rows are never removed by this check.

| Criterion | Evidence |
| --- | --- |
| AC-36 | src/services/eventService.test.js, src/routes/events.test.js, mcp-server/project.test.js, src/public/app.test.js |

Local post-fix verification: 80 tests pass, service lines/branches/functions remain 100%, overall src is 87.51/85.90/93.66. Prior remote CI for 244da62 passed; this subsequent patch awaits Codespaces/browser and a new remote run. No university-domain rule, third-party data input, authentication method, migration or existing coverage threshold is changed.

## University eligibility update — 28 November 2026

- [AC-37] Existing Gmail/local sign-in and IDs are preserved. A signed-in account proves ownership of its exact @tu-sofia.bg address through a delivered, expiring, account-bound code. Anonymous/forged identities, wrong domains, malformed/expired/replaced/locked codes and failed delivery cannot verify an account. A university address cannot verify two accounts. Shared services enforce eligibility for create/edit/register and both new/existing MCP access; existing cancellations preserve their ownership/cutoff rules.
- Migration 004 adds separate proof/challenge tables; 001–003 remain unchanged. Existing accounts are not silently marked verified. Existing events/attendance are retained.
- Nodemailer 10.6.1 sends plain-text verification mail through Gmail TLS SMTP using private runtime-only SMTP_USER and SMTP_APP_PASSWORD. No Google OAuth scope changes are made. Tests use fake mail and never contact Gmail.
- Real Gmail-to-university inbox delivery, confirmation, re-login and the user-requested proof correction to the real Google account were subsequently verified in Codespaces. Commit 97f2211 passed all four remote CI jobs. The later history commit acc5a1d also passed all four remote CI jobs; user screenshots verified both normal and empty-history recommendation states.

## History scope and privacy — 28 November 2026

History comes from existing registrations joined to public event details for the authenticated account. Future, cancelled and invalid-date records are excluded. Text matching is a deterministic lexical baseline, not semantic analysis or an inference that a registered student actually attended. Local history runs after AI output; it never influences which candidates/order/topics Gemini receives. A simulated-provider test compares both payload strings exactly. Unknown event IDs never supply history choices, and new events created after the request cannot be introduced by personalization.

The provider-down banner remains visible even when local history finds matches. Empty/no-match/unavailable history states retain ordinary suggestions. Selecting history does not attach a caller-supplied history array or account ID to the request. Logout/login resets the opt-in checkbox and clears prior results; changing interests/history selection invalidates in-flight responses.
