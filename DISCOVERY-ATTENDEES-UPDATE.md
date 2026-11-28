# Event discovery and organizer registration lists — 28 November 2026

## Behavior

- Literal Unicode-normalized, case-insensitive title/description/location search with all/upcoming/available/full/past/cancelled status and session-owned registered/organized filters. Composed on the server, deterministic existing order, public discovery preserved. Unknown/malformed filters fail readably.
- Existing registration counts/deadlines and default all-event dashboard stay intact. The existing MCP list still uses the same service and upcoming behavior; no new tool/schema is introduced. Recommendations retain their model-input privacy boundary. View event clears dashboard filters that obscure its card.
- GET /api/events/:id/attendees?offset=0 uses the stored organizer and a real signed-in actor. A caller-supplied user ID never authorizes access. Pages contain up to 50 names/UTC registration times plus total/offset/limit/hasMore. Passwords, user IDs, email fields and university proof are never returned; blank/email-like legacy display names become Student. This is a registration list, not physical attendance or check-in.
- Empty/loading/error/retry, safe text nodes, pagination, Close/Refresh and focus behavior are implemented. Close, account changes and refreshed event results clear private rows; delayed responses cannot restore an obsolete search or private list. Past/cancelled events remain inspectable by their organizer.
- Read-only slice: no dependency, migration, runtime-secret, CI/threshold, MCP tool, account merge, registration rewrite or provider-input change. Membership/broadcasts and confirmed attendance are still open.

## Evidence

116/116 tests; services 100% lines/branches/functions; overall 92.86% lines, 91.82% branches, 96.08% functions; MCP 12/12; SPEC structure 32/32.

Existing tests are retained. New tests cover actual SQL/service/HTTP flows, two authenticated sessions, forged owner IDs, anonymous/wrong-owner denial, malformed queries, literal SQL-like search, exact-start/invalid-date status, minimal projections, 53-row pagination, current counts after cancellation, generic database errors, and actual dashboard-module search/pagination/HTML text/late-response/logout behavior. No real email or provider call is made.

The exact preceding source was compared to GitHub commit acc5a1d340e6a383fdf67df60bb4a9a745457ecc (85 source files matched their Git blob hashes). That history commit passed remote CI; this new patch has not yet been applied or pushed by this package. The local environment has no working browser binary, so no rendered desktop/mobile, contrast or actual screen-reader result is claimed. DOM tests are not rendered-browser evidence.

## Apply in Codespaces

Stop the app with Ctrl+C. Put fip-discovery-update.py in /workspaces/fip-club-events and run:

```bash
cd /workspaces/fip-club-events
python3 fip-discovery-update.py && npm test && npm run coverage
```

The installer checks every before/after source hash before writing, refuses local conflicts, backs up source outside the repository, and supports repeat runs. It does not read/change .env or the database and never commits or pushes. If it refuses a conflict, retain the error and review that file rather than force-overwriting it. No install command is needed because dependencies are unchanged.

Restart using saved private runtime values:

```bash
env -u SESSION_SECRET \
-u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET \
-u PUBLIC_BASE_URL -u GEMINI_API_KEY \
-u SMTP_USER -u SMTP_APP_PASSWORD \
PORT=3001 npm start
```

## User browser checks

1. Refresh, search AI or Lab 302, choose Upcoming/Places available and Find events. Clear filters restores the dashboard. A no-match search has a readable empty state. My registrations and Organized by me use the current account.
2. With the real Google account, choose Organized by me and View registrations on the future AI/Web Development event. An empty list is valid when nobody registered; inspect other current rows only if they exist. Do not manufacture real-user attendance or merge old test history for the demonstration.
3. Close/Refresh, and inspect list pagination only where actual participants exist. A separate non-owner account must not see the control or access the owner endpoint. Avoid sharing participants' personal details in screenshots.
4. Sign out while the list is open: it clears. Sign in again: the existing university proof remains; personal filters reset. Test recommendation View event after applying unrelated filters.
5. Check 380/768/1280 CSS widths and keyboard focus. After source review and explicit user commit/push, verify the new exact remote CI run. Broader remaining gaps stay in READINESS.md.
