# Defence preparation — Club Events

Metehan Güdücü — 273223008. Prepared from the current source and observed checks on 28 November 2026. These are study notes to practise and revise in my own words, not proof that every explanation has already been rehearsed.

## What it does

Club Events is a campus event application for participants and event organizers. A user can sign in, create/manage their own event, register without exceeding capacity, cancel an eligible registration, and get AI-assisted suggestions drawn from real event data.

## Demo plan (about 5–7 minutes)

1. Show the dashboard and sign in with a local account. Show Google sign-in separately; do not display credentials or .env.
2. Create a demonstration event at least three days in the future with capacity 2. This keeps the 24-hour cancellation rule easy to demonstrate. Use explicit names such as Demo AI Workshop so it is distinct from other data.
3. Register, show Registered and the increased count, reload and show the state persists. The UI disables repeat registration; automated API tests demonstrate the server also refuses duplicates/full events.
4. Cancel my registration, show confirmation, the reduced count and the ability to register again. Explain that exactly 24 hours remaining is allowed, while less than 24 hours is refused.
5. Show organizer edit controls on my event. Explain that another account cannot edit it; HTTP/service tests cover the denied operation. Organizer cancellation preserves registrations and closes registration/editing.
6. Enter Web Development, AI and request recommendations. Explain the difference between the database event facts and the AI-written match reason. If fallback appears, explain it honestly rather than calling it an AI success. A live request is unnecessary when no eligible events exist.
7. Create an MCP token and show only its expiry, then revoke it. Do not expose or paste the token. Open the project-tool dispatcher and explain how actor identity is obtained.
8. Show the test/coverage result and /health. Mention the successful Docker build/startup check and the limits in READINESS.md.

Do not use the old November sample events to demonstrate an open cancellation deadline. Do not change the system clock or alter database rows to fake a result. The exact deadline and timezone boundaries have automated tests.

## The three files I will open

1. src/services/eventService.js: participant cancellation cutoff, owner-only management and transactional registration rules.
2. src/services/projectToolService.js: MCP identity is resolved from a credential, optional userId cannot select an actor, and calls reuse shared services. Follow a call to src/db/eventRepository.js if asked about SQL.
3. src/services/recommendation.js: bounded real candidates, JSON IDs/reasons, three-second deadline, fresh data validation and deterministic fallback.

## Decisions I can defend

### Stack

The application extends the Node/Express laboratory project. SQLite keeps a small course application easy to run without an external database server. Vanilla JavaScript handles the dashboard without a framework build. This is a single-instance design; multiple replicas or heavier simultaneous writes would require revisiting storage and session architecture.

### Where the rules live

A route reads the request and translates errors into HTTP responses. The service checks business rules. A repository executes parameterized SQL. HTTP and MCP must reach the same service checks; a disabled button alone is never authorization.

### Authentication and authorization

Authentication answers who is signed in. Authorization decides whether that account may edit/cancel a particular event or remove a particular registration. Local passwords are bcrypt hashes, not plaintext or reversible encryption. Verified Google emails use the same normalized account lookup; an unverified email cannot link an account. The creator becomes an event's organizer; there is no separate administrator/organizer role system.

HTTP actor identity comes from the Passport session. MCP tools use a random 15-minute token issued to that session. Only a SHA-256 token hash is stored. A caller's chosen userId cannot grant authority; mismatches are rejected. Logout/revoke/replacement invalidate that session's token. Another web session remains independent. Closing a tab alone does not revoke the token.

### Registration and the database

A registration links user_id and event_id. UNIQUE(user_id,event_id) prevents duplicate rows. A BEGIN IMMEDIATE transaction groups the existence, cancellation, duplicate and capacity checks with the insertion. SQLite serializes writers, so two competing writes cannot both pass the last-place check within this transaction. On an error, changes roll back. The service layer expresses the rule; transaction/SQL operations are implemented in the data layer.

A participant cancellation deletes only the caller's registration and immediately frees a place. Organizer event cancellation instead marks cancelled_at and keeps the attendance rows. Those are different operations and deliberately have different data effects. Numbered migrations apply once and preserve existing IDs, hashes and registrations; migration 003 adds the token table.

### Time handling

The event form converts local date/time to an explicit UTC timestamp. Server validation requires an explicit timezone for new/edited events. Cancellation compares absolute timestamps against event start minus 24 hours and includes equality. Malformed dates fail closed. The old seeded dates are legacy data and are not suitable for a future-event demo.

### The model and its limits

Gemini is called through @google/genai in one service file. The current model identifier is selected in code; MODEL_NAME is not read. Interests and a bounded list of public event details are sent, without account emails or attendance identities. The model may choose IDs and short reasons, but displayed title/date/location/capacity come from SQLite. IDs must belong to the original candidate set and still be eligible after the response arrives.

No eligible events means no provider call. Missing key, timeout, errors and unusable output fall back to earliest eligible events. The fallback is labeled. This guards the application against fabricated event IDs; it does not prove that every reason is a perfect interpretation of the user's interests. Attendance history is not yet used.

### MCP exposure

The project exposes list_club_events, register_event and recommend_events using shared services. The two original lecture tools remain for laboratory compatibility. No project tool writes SQL directly. The current server is a stdio JSON-RPC process. Protocol conformance alone does not prove authorization: the old 12 checks passed even when userId was trusted, which is why real authorization subprocess tests were added.

## How I know it works

The user ran 76 tests with zero failures and both coverage gates in Codespaces. Service lines, branches and functions are 100%; overall src results are 87.37%, 85.06% and 93.66%, respectively. Actual front-end JavaScript is covered through a minimal DOM harness; browser layout and keyboard behavior require separate checks. Provider tests use fakes/mocked fetch rather than real network requests.

The user's screenshots verify Google sign-in, a real AI matching card, registration/cancellation UI, token issue/expiry and revocation. They also verify Docker build, container startup and /health returning status ok. These observations do not prove an externally hosted deployment, remote CI success, every current mobile layout, or volume persistence across replacement.

The subsequent start-time fix adds service boundary/timezone tests, actual HTTP/MCP rejection checks and dashboard-state coverage. Local results are now 80 tests passing; services 100% lines/branches/functions; overall 87.51/85.90/93.66. The browser closes past/invalid cards on render and the server enforces the rule again on submission. Existing registrations and 24-hour cancellation semantics are preserved.

Remote CI for 244da62 was checked directly: all four jobs passed. The start-time fix is newer and has not been pushed or verified remotely by this update.

## What is wrong with it

See READINESS.md. University-email verification has passed real inbox/re-login checks and remote CI. Local past-registration personalization is implemented in the subsequent history update; the user verified its empty-history UI and acc5a1d passed remote CI. Actual attendance is not recorded. New registration is now refused at and after the start time, or when the stored date is invalid; old attendance remains visible. There is no confirmed final public deployment URL, remote CI for f310e54 passed all four jobs; the university patch also passed remote CI as 97f2211; the history patch passed remote CI as acc5a1d, and the latest full keyboard/mobile check remains open. Search/filtering and read-only organizer registration lists are implemented in the subsequent discovery slice; the user verified search/empty-roster UI and 1add015 passed remote CI. The subsequent club slice adds membership/in-app event announcements; its delivery checks are open. Confirmed check-in attendance, membership-based recommendation ranking and external notification delivery remain future work.

## The thing in this repository I did not write and cannot explain

I used assistant help to implement and review parts of this project. This review has not assessed my personal understanding. Before the defence I need to explain BEGIN IMMEDIATE, the bcrypt-versus-token-hash distinction, Passport sessions, time boundaries and the model response validation without reading this paragraph. Any point I cannot explain should be practised or stated honestly; an automatically generated claim of mastery would be misleading.

### University identity and personal Gmail

The login account identifies the person; a separate university-mailbox challenge establishes student eligibility. A verified Gmail address is not evidence of university membership. The eight-digit code is random, account-bound, expires in ten minutes, locks after five wrong guesses, and is stored only as an HMAC hash. A newer request invalidates the old code. Delivery must complete before a code can be used. Rate limits live in SQLite, not only in a browser/session. The unique university-address constraint prevents two accounts from claiming the same address. Eligibility is queried in shared services, so a forged body flag or direct MCP call cannot bypass it. Existing cancellations remain available rather than trapping legacy registrations while the owner verifies.

I should demonstrate an actual received verification email, an unverified account receiving 403 on a new registration, and the same account succeeding after code confirmation. Offline test success does not establish real SMTP delivery.

### Personalization without sending registration history to the model

With the opt-in off, the old interest-only behavior is preserved and history is never read. With it on, the HTTP session or validated MCP token supplies the account ID; JSON IDs/history arrays cannot choose another person's records. Preparation checks identity, then Gemini receives the same public candidates/interests as before. After the response/fallback, SQL loads at most 20 past, active-event registrations for that caller and local code matches meaningful title/description words. Explicit interests retain priority. Final results come from the original 30 eligible candidates and fresh DB details, with at most three choices and clear local/AI labels.

This is an interpretable lexical baseline. It can miss synonyms and does not prove attendance. No registration record or learned-history topic is included in provider input; an automated test asserts exact equality of provider payloads with the opt-in on/off. Empty/unavailable history preserves ordinary results and honest status text. Model timeouts still abort and expose the fallback banner. I should demonstrate the no-history state on a new Google account and a seeded-history case in offline tests, without modifying a real user's history to fake attendance.

A startup regression test also recreates an occupied port: before the fix Express's callback incorrectly logged success and exited with code 0. The error branch now reports EADDRINUSE and exits with code 1. No user secret is printed.

### Discovery and who may see registrations

HTTP extracts q/status/view and sends them to getEventsForUser and filterEvents. Search is literal and Unicode-normalized across public title/description/location; it does not construct SQL or call the model. Status predicates use the server clock and capacity. Personal views use Passport's actor and persisted registrations/ownership. The existing MCP list still calls the same event service with its original upcoming default and tool schema.

The attendee route passes only the session actor, event ID and validated page offset. getEventAttendees reuses ownedEvent before any roster query. The repository joins registrations to users with fixed LIMIT/OFFSET parameters; the service projects minimal names/times and suppresses email-like legacy display names. A user-ID query/header cannot impersonate the owner. Past/cancelled rows are readable without changing them. Counts are registrations, not proof of physical attendance. There is no new global organizer role or account merge. Pagination is offset-based; concurrent changes can shift a later page, so Refresh retrieves current state. Tests cover access denial, minimal fields, 53-row pagination, cancellation freshness and private-row clearing during UI races.

### Clubs, membership and in-app event broadcast

A verified account may create a club, becoming both owner and first member in one transaction. A club’s unique normalized key prevents duplicate names. Other verified accounts join through a unique club/user key. Membership is separate from event registrations: leaving removes only that caller’s membership, and the organizer cannot leave. UI confirmation explains the effect. Public club discovery returns counts and caller-only flags, never the member directory.

An event’s club affiliation is optional and restricted to clubs the event organizer owns. Existing events remain null after migration 005; omitting clubId preserves affiliation on edit. The server rechecks both club owner and event owner/club/date/cancellation before publishing a message. Current members alone can read the retained club feed, 20 rows at a time. It contains current public event details, message and publication time, not author/member identities. New members see earlier posts; leaving revokes feed access. Publication means “available in the in-app feed”, not sent email or confirmed receipt. Physical attendance still is not established by a registration. No new club/member/message data is sent to Gemini.

Migration tests recreate the pre-club 001-004 schema, seed a fake legacy user/proof/event/registration, apply startup twice and compare every pre-existing row. The real user’s private data is not imported into tests. Service/API/actual-dashboard tests cover identity forgery, owner/member permissions, rollback, boundaries, pagination and clearing late private responses. Actual mobile/keyboard/contrast rendering still needs the user-side pass.
