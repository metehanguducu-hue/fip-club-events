# Organizer check-in attendance — 29 November 2026

## Behavior

An event owner can open a separate private attendance page of 50 registrations, with safe names, registration IDs/times, explicit check-in times and current counts. The existing public event and old organizer roster shapes are unchanged. Other accounts cannot read/write another owner's attendance through a forged body/header/query ID. No account IDs, emails or marking actor IDs are returned.

A verified owner may Mark attended from the exact event start time, or Undo check-in for correction, only for real registrations in that active event. Both operations are blocked for future/cancelled/invalid-time events. Checks and write run in one transaction. Repeated true retains the first server timestamp; repeated false is harmless. No registration, place/capacity or attendance is inferred or fabricated. Not recorded is unknown, not absent. Manual organizer confirmation does not independently prove physical presence. There is no QR/self/bulk check-in or immutable correction audit.

Migration 006 adds event_attendance with a registration FK, recorded owner and server UTC timestamp. Existing 001-005 migration bytes and old users/hashes/proofs/clubs/members/announcements/events/registrations stay unchanged. Upgrade creates zero check-ins. A deleted registration removes only its associated mark. New connections read persisted marks.

The UI has safe text nodes/accessibly labelled actions, page/loading/read-only/error states, mark/undo, one write at a time, and clearing/version checks for close/event reload/logout/late responses/stale row clicks. An uncertain write clears rows and requires a refreshed server read before retrying. Current server permission/state/time are always checked again.

Provider payload, opt-in registration-history matching, club feed, sign-in, MCP tool names/schemas, dependencies, private settings, CI and coverage thresholds remain unchanged. Check-ins do not enter recommendation ranking or Gemini input.

## Local verification

136/136 tests; services 100% lines/branches/functions; overall 96.84% lines, 92.20% branches, 97.32% functions; MCP protocol 12/12; SPEC structure 32/32.

The 128 baseline tests remain; eight new DB/service/HTTP/actual-dashboard tests cover owner/session forgery, strict input, exact start/future/cancelled/invalid time, missing/unrelated registrations, proof removal, private pagination/names, mark/undo/idempotence, rollback, upgrade/connection persistence/FK cascade, errors and UI races. Only temporary databases and fake credentials/provider/mail are used. The actual user database is never loaded here.

Base source matched all 109 Git blobs of daae24efa0ddd4775b87f3e14205001d5e224481. That delivered club baseline passed https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46187743691 and user screenshots showed club/affiliation/publication/feed. This newer attendance slice awaits Codespaces, actual rendered UI and its own commit/CI. Local Playwright could not launch because its browser executable is missing; a Chromium launcher also points to an absent executable. DOM tests are not rendered mobile/keyboard/contrast or screen-reader evidence.

## Apply

Stop the current 3001 server in its own terminal with Ctrl+C. Put fip-attendance-update.py from the ZIP into /workspaces/fip-club-events. Run:

```bash
cd /workspaces/fip-club-events
python3 fip-attendance-update.py && npm test && npm run coverage
```

The guarded installer refuses unexpected touched-source edits/symlinks before any write, takes a consistent private SQLite backup using the existing DB_PATH configuration, and saves old source outside Git. Directory/file backup permissions are private. It does not print credentials, write .env, change live database contents, run migrations, commit or push. A failed source write rolls source back; applying the same completed update again does nothing. Backup paths are printed locally and must not be uploaded or committed.

Start the server; normal startup applies 006 once:

```bash
env -u SESSION_SECRET \
-u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET \
-u PUBLIC_BASE_URL -u GEMINI_API_KEY \
-u SMTP_USER -u SMTP_APP_PASSWORD \
PORT=3001 npm start
```

Keep this terminal running; use a second terminal for Git later.

## Honest real browser check

1. Refresh and sign in with the real Google account; verify the existing university proof and club/feed remain. Do not rerun the old school-proof transfer.
2. On your future AI and Web Development Workshop choose Manage attendance. It should show the empty registration state and that attendance opens at the start; no fake mark is added. Other organizers' events have no button, and the server independently rejects their private routes.
3. If you own a genuinely started active event with real registrations, mark only a person whose presence you confirmed, refresh and verify retention, then use Undo only for a real correction. Otherwise use the offline exact-start/mark/undo tests as demonstration; do not move an event into the past or change a clock to fabricate attendance. Future events can be newly created with accurate real times and checked when they start.
4. Verify Close/Refresh/pagination, logout clears private rows, and re-login retains current data. Test the latest screen at 380/768/1280 CSS widths and with keyboard focus. These remain user-side steps, not claimed passed by this local patch.
5. Review exact source and stage only intended files; exclude .env, SQLite, backups, installers and archives. After an authorized push verify that new commit's CI. Public deployment/container-volume replacement and defence practice remain separate work.

## Subsequent delivered evidence — 29 November 2026

The user applied and pushed `615956891bdce80e02310be0bc309c32153ca962`; https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845 passed all four jobs including Docker, 136 tests and both coverage gates. The future owner panel was shown read-only with zero registrations/check-ins. Azure import/reboot preserved the empty attendance table along with all other stored rows. Mark/undo remains automated-test evidence, not a claim of real attended students. See READINESS.md for the current delivery ledger; earlier pending statements above describe the patch at preparation time.
