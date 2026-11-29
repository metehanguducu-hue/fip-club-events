# Club Events Management System

FIP project — Metehan Güdücü, Faculty No. 273223008, Technical University of Sofia.

Club Events lets users discover campus events, sign in, create and manage their own events, register with capacity protection, cancel eligible registrations, and request grounded AI recommendations. It extends the earlier web development laboratory template. This README describes the implemented application; unresolved requirements are recorded in READINESS.md instead of claimed complete.

Repository: https://github.com/metehanguducu-hue/fip-club-events

Live application: https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

Deployment and operations: [AZURE-DEPLOYMENT.md](AZURE-DEPLOYMENT.md). Verified on 29 November 2026 through user terminal output and Safari screenshots.

## Implemented features

- Email/password registration and login, bcrypt password hashes, Google OAuth and shared Passport sessions.
- Separate university mailbox proof, public event search/status filters, private organizer registration lists, clubs/membership and member-only in-app announcements.
- Organizer-only manual attendance recording/correction from event start; unmarked registrations are not assumed absent.
- Event creation with future dates, organizer-only editing/cancellation, capacity validation and preserved registrations when an organizer cancels an event.
- Registration only before event start, with duplicate and capacity checks in a transaction; own registration cancellation at least 24 hours before the start, including the exact boundary.
- Gemini selects from real upcoming active events with places available. Interests are editable; IDs are validated against candidates and refreshed database data. Errors/timeouts use deterministic fallback events.
- Three authenticated MCP project tools use the same services as HTTP. Session-issued tokens last 15 minutes; replacement, revoke and logout invalidate them.
- A responsive dashboard with labeled forms and loading, error, empty and success feedback. Updated browser layout/accessibility checks remain listed in docs/UI.md.
- SQLite migrations, automated tests, coverage gates and a Docker runtime with a named-volume option.

## Requirements and local start

Use Node.js 22.13 or newer in the Node 22 line (Node 24 also used for the local review), npm and a configured Google OAuth Web application client. The runtime uses node:sqlite. Do not replace the supplied lockfile just to install dependencies.

    npm ci
    cp -n .env.example .env

Edit only your private .env with SESSION_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and PUBLIC_BASE_URL. GEMINI_API_KEY is optional. DB_PATH selects the SQLite file; DATABASE_URL is not used. Never commit real credentials. The server currently requires Google credentials even when using local login.

Run from the repository root:

    npm start

npm start loads .env. Existing process environment variables take precedence. For the user's current Codespace, keep the forwarded 3001 URL in PUBLIC_BASE_URL and use:

    env -u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET -u PUBLIC_BASE_URL -u GEMINI_API_KEY PORT=3001 npm start

This command removes inherited overrides for that child process so Node loads the saved .env values; it does not edit the file. Register exactly PUBLIC_BASE_URL + /auth/google/callback in the OAuth client's authorized redirect URIs. PUBLIC_BASE_URL contains only the origin, without a callback path or duplicated variable assignment.

Migrations run at startup. Development seeds legacy demo events only when the event table is empty. Their November 2026 dates may already be past: create a new future event for a demonstration. Production does not seed demo accounts/events.

## Verification

    npm test
    npm run coverage
    node mcp-server/check.mjs -- node mcp-server/server.cjs

Latest delivered application commit: `615956891bdce80e02310be0bc309c32153ca962`. All four jobs (test, coverage, MCP and spec), including the Docker build, passed: https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845 . Logs confirm 136/136 tests; service lines/branches/functions 100%; overall lines 96.84%, branches 92.20%, functions 97.32%. Provider/mail tests use fakes and DB tests use temporary data. Minimal-DOM dashboard tests do not establish real-browser rendering or accessibility.

The user demonstrated the future organizer attendance panel in Codespaces, with zero registrations/check-ins and read-only timing. No real attendee was fabricated. Azure browser and reboot evidence is recorded separately below and in READINESS.md.

## Docker

See CONTAINER-RUN.md for development container commands and AZURE-DEPLOYMENT.md for the actual cloud runtime. The image starts `node server.js` with injected settings; private `.env` and databases are excluded from the clean build context.

Azure runs image `fip-club-events:6159568` built from `615956891bdce80e02310be0bc309c32153ca962`. SQLite is bind-mounted from the private VM directory at `/home/azureuser/fip-club-events-runtime/data` to `/data`; it is not stored in the disposable container layer. Caddy exposes HTTPS on 443 and redirects HTTP on 80; the app's port 3000 is not published. Both services use `restart: unless-stopped`, and Caddy certificate data has persistent named volumes.

On 29 November 2026 the imported copy passed integrity, foreign-key, migration, per-table row-count and SHA-256 checks. After an actual VM reboot, all 11 table digests/counts matched the pre-reboot snapshot; both services started automatically without a manual start command, and HTTPS `/health` returned status ok. The user also previously verified container restart/replacement persistence in a separate Codespaces check.

## API and architecture

HTTP handlers in src/routes and the MCP entry point call src/services. Data access and SQL live in src/db. The dashboard is src/public/index.html and src/public/app.js. See SPEC.md for acceptance criteria and test mappings; see DEFENSE.md for an explanation and demo plan.

| Endpoint | Behavior |
| --- | --- |
| GET /health | Minimal readiness JSON |
| POST /auth/register, POST /auth/login | Local account/session |
| GET /auth/google, GET /auth/google/callback | Google OAuth |
| POST /auth/logout | Logout and corresponding MCP revocation |
| POST /auth/mcp-token | Issue a token to the signed-in session |
| POST /auth/mcp-token/revoke | Revoke that session's MCP access |
| GET /api/events, GET /api/events/:id | Event data; list includes current-user registration flags; optional q/status/view filters |
| GET /api/events/:id/attendees?offset=0 | Stored organizer only; 50 name/time rows per page, private no-store |
| POST /api/events | Create an event as the current user |
| PATCH /api/events/:id | Owner updates an active future event |
| POST /api/events/:id/cancel | Owner cancels an active future event |
| POST /api/events/:id/register | Register the signed-in user |
| DELETE /api/events/:id/registration | Cancel the user's registration before the cutoff |
| POST /api/recommendations | Interests-based recommendations or fallback |
| GET /api/clubs | Public names/descriptions/counts and session-owned flags |
| POST /api/clubs | Verified creator becomes organizer/first member |
| POST /api/clubs/:id/membership | Verified caller joins this club idempotently |
| DELETE /api/clubs/:id/membership | Caller leaves; organizer cannot leave; event registrations stay |
| GET /api/clubs/:id/announcements?offset=0 | Current members read 20 retained posts per page |
| POST /api/clubs/:id/announcements | Verified organizer publishes their own upcoming linked event |

For MCP setup and the token argument, see mcp-server/README.md. The website and MCP must point to the same DB_PATH. Tool tokens are private credentials, not user IDs. The current stdio server expects a token argument on each project call; it is not a remote HTTP OAuth MCP server.

## Current delivery state

The application is publicly deployed at https://fip-club-events-273223008.austriaeast.cloudapp.azure.com; `course.json.liveUrl` now records it. Google OAuth has the exact HTTPS `/auth/google/callback` redirect. User Safari screenshots show signed-in identity, retained university proof, four events, an owned linked event, one club/member, the retained announcement and a recommendation card with a generated match reason. Reboot persistence and automatic startup passed separately.

A fresh SMTP inbox challenge and an actual project MCP client call have not been retested against Azure. Existing university proof is intentionally retained; it was not reissued or moved for this deployment. Full mobile/keyboard/assistive-technology QA and original final hand-in/defence requirements remain separate checks. MemoryStore sessions are lost at restart; persistent accounts/proof/events are not. Membership-based recommendation ranking remains future scope. See READINESS.md for the exact evidence boundary.

## University email verification

Continue signing in with your existing Google/Gmail or local account. In the university verification panel, request an eight-digit code at your own @tu-sofia.bg address, then enter the code from that inbox. This is separate from Google Authenticator. Confirmation unlocks event creation/editing, registration and MCP project tools. Already existing cancellations remain available under the existing rules. The proof survives sign-out and server restart in SQLite.

For Gmail sending, enable two-step verification and create a separate app password named FIP Club Events. Keep SMTP_USER and SMTP_APP_PASSWORD only in private runtime settings (see .env.example). Do not put them in a command argument, Git, a screenshot or a chat. Existing Google OAuth settings/scopes are unchanged. Gmail delivery may fail due to account policy or outbound connection restrictions; the UI reports a generic failure and never pretends that delivery or verification succeeded. Check the university spam folder. Real inbox delivery and confirmation were verified on the user's Codespace; the message arrived in the spam folder.

## Use your past registrations privately

After signing in, select **Use my past event registrations** in AI Event Recommendations, then request suggestions. Only the session account's latest 20 valid past registrations are used; a different test/Google account has a different history. New accounts see an honest no-history message. These records stay within Club Events and are not sent to Gemini. The model still receives only the same explicit interests and bounded public upcoming-event list as before.

Local matching runs after AI/fallback and prioritizes explicit interests, then overlap with prior registration topics. It may promote an eligible original candidate that the model did not select; that card is labeled as a past-registration or interest match rather than an AI match. Provider failure keeps a visible fallback banner. Historical registration is a preference signal and does not prove attendance. No new migration, dependency or private setting is required.

## Find events and inspect your registrations list

Use Search events for a literal title/topic/location search, choose an Event status and optionally My registrations or Organized by me, then press Find events (Enter also submits). Clear filters restores the full dashboard. Default All events preserves past/cancelled cards; Upcoming and Places available are explicit filters. Anonymous visitors can search/filter public events, while personal views require sign-in. Dashboard filters do not change Gemini input. View event on a recommendation clears obstructing filters before focusing its campus card.

On an event you organize, View registrations opens a private list with names and registration times, 50 per page. Past and cancelled events keep their list. Refresh after changes; Close list clears it. Addresses/credentials/user IDs are not returned, and email-like legacy display names become Student. The list counts registrations, not checked-in attendees. The subsequent club slice adds membership and in-app event announcements. CSV/email broadcasting remains outside this implementation. Use the separate attendance panel for explicit check-ins.

History delivery checkpoint: acc5a1d passed all four CI jobs, including 106 tests, both coverage gates and Docker. User screenshots verify the history checkbox and honest no-history state on the real Google account. CI: https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46179672800 . The subsequent discovery/roster commit 1add015 passed all four remote CI jobs and its search/empty-roster UI was verified by the user.

## Clubs and announcements

Verified students can create a club in Campus clubs. The creator becomes its organizer and first member. Other verified students can Join club; non-owner members can Leave club after confirmation. This does not register/cancel any event. Public club cards show a count and only your membership flags; there is no public member directory.

To announce an event, create/edit your own future event and choose a club you organize in the optional Club field. Save, then choose Announce to club on its card, write the message and Publish announcement. The message appears in the club’s in-app member feed. Members use Read announcements; 20 posts per page, newest first. New members can read retained posts, and leaving closes access. Event details are read fresh, so cancellation, date/title edits or removal of the affiliation are labeled rather than pretending the old event state remains valid. Publishing is not email delivery, push notification or a read receipt. Membership and announcement content stay within the app and do not enter Gemini prompts; membership-based recommendation ranking remains future work.

Migration 005 adds the three club tables and nullable event affiliation; old accounts/proofs/events/registrations are retained and no real clubs are seeded. Existing events start with no club. The supplied updater takes source and private SQLite backups using the configured DB_PATH before writing; it never changes .env or runs the migration. Normal application/MCP startup applies 005 once. No install command is needed because dependencies are unchanged.

Verified discovery delivery: FIP commit 1add015d8a11972decbc90b87f7900cedd2ee7f9 passed https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46184478274 : 116/116 tests, services 100/100/100, overall 92.86/91.82/96.08, MCP/spec and Docker build. User screenshots verify literal Workshop/AI searches and the organizer’s empty registration list. The initial zero AI result disappeared when the exact ASCII query was copied; its original characters were not captured, so the cause is not certified. The club patch subsequently passed Codespaces and remote CI as daae24e; the user demonstrated club creation, event affiliation, publication and the member feed.

## Record event attendance

On an event you organize, choose **Manage attendance**. The private page lists registrations, 50 per page, and a checked-in count. From the event start time, a verified owner can choose **Mark attended** after confirming a person's presence, or **Undo check-in** to correct it. Unmarked is **Not recorded**, never an automatic absence. Repeating a mark preserves its original server timestamp. Existing registrations/capacity do not change. This is manual organizer confirmation; it does not independently prove physical presence.

The panel is read-only before start, on cancelled events, or if the owner no longer has university proof. It remains readable by the stored owner. No self-check-in, QR code, bulk marking or email is introduced. Other accounts cannot read or edit it, even if they submit an owner ID. The private response includes the registration ID needed for an action, not an account ID or email. Public events and View registrations remain unchanged.

The server enforces permissions, event state and time again inside the write transaction. After a failed/uncertain save, refresh the attendance list before retrying. Refresh also retrieves another tab's latest changes. Close/logout/event reload clears the private rows. Migration 006 retains all old data and begins with no assumed check-ins; migrations 001-005 are unchanged. Neither attendance nor club records are added to Gemini input, and the existing registration-history option is unchanged.

Latest delivered application: `615956891bdce80e02310be0bc309c32153ca962`; 136/136 tests and all CI jobs passed. See ATTENDANCE-UPDATE.md and READINESS.md for the real future-panel observation and the boundary between offline check-in tests and real attendance.
