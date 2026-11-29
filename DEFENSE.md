# Defence preparation — Club Events

Metehan Güdücü — 273223008. Updated 29 November 2026. Practise these explanations in my own words. Assistant help and automated tests do not establish my personal understanding.

## What the application does

Students sign in with a local password or Google. A separate university inbox challenge unlocks student privileges. They discover/register for events with capacity protection, cancel eligible registrations, create/manage their own events, join clubs and read in-app event announcements. Organizers can inspect registrations and explicitly record check-ins at/after the event start. AI suggestions refer to real upcoming available events; optional registration-history matching stays local.

## Demo plan

1. Sign in with my real Google account and show retained university proof, without revealing private settings/codes. The separate local test account is a different identity; do not merge or transfer proof for a demonstration.
2. Show literal search/status filters and a future owned event. Explain creation/edit ownership and why capacity cannot fall below registrations. Demo registrations/cancellations on explicitly labelled demonstration data, with at least three days before start for the 24-hour rule.
3. Show my club, membership count, linked event and member announcement feed. Joining a club is separate from event registration. Publication means the in-app feed, not email or receipt.
4. Open View registrations, then Manage attendance. If the event is future, explain the read-only start-time message. Mark only a person who actually attended a real started event. If none exists, demonstrate mark/undo using offline tests, not a changed clock or fabricated real history. Not recorded does not mean absent. An organizer assertion is not independent proof of physical presence.
5. Request AI suggestions; distinguish SQLite facts from generated reasons. Show optional local history and the honest empty-history message on my real account. Explain a visible fallback honestly if it occurs.
6. Show MCP token expiry/revoke without displaying the credential. Explain the shared service path. Show actual test/CI results and /health, and state deployment/storage/UI limitations honestly.

## Architecture

HTTP handlers obtain the Passport actor and translate errors to statuses. MCP tools validate a 15-minute user-bound token. Both call shared services. Services enforce actor/ownership/eligibility/time/capacity rules. Repositories contain parameterized SQL and transaction helpers. SQLite stores data; disabled buttons alone never enforce permission.

Useful files to open: src/services/eventService.js, src/services/attendanceService.js, src/services/recommendation.js and src/services/projectToolService.js. Follow their imports to the corresponding repositories when asked about SQL.

## Authentication and eligibility

Local passwords are bcrypt hashes, not plaintext or reversible encryption. Verified Google emails use normalized linking; unverified Google claims cannot select an existing account. Passport regenerates login sessions. HTTP body/header IDs are never credentials. MCP uses random tokens whose SHA-256 hashes are stored; expiry, replacement, logout/revoke invalidate the appropriate session token.

University eligibility is a separate proof of a real @tu-sofia.bg inbox. Eight-digit random codes are account-bound HMAC hashes, expire after ten minutes, lock after five wrong attempts, are replaced by newer requests and have persistent rate limits. Delivery must succeed before confirmation. A university address may belong to only one account. Existing cancellation remains available under the old ownership/time rules.

## Registration, capacity and time

UNIQUE(user_id,event_id) prevents duplicate registrations. BEGIN IMMEDIATE groups current event/duplicate/capacity checks and insertion; SQLite serializes writers so competing requests cannot both consume the last free place. Rollback leaves no partial success. New registrations close at the exact start time. Participant cancellation is allowed at least 24 hours before start, including equality, and removes only their own registration. Organizer cancellation marks cancelled_at and preserves registrations.

The event form converts local time to UTC; new/edited times require explicit timezones. Services compare absolute timestamps against the server clock and fail closed on invalid values. The old seeded dates are legacy examples, not open-deadline demo data.

## Confirmed attendance

Attendance is a separate event_attendance row keyed to a real registration. Only the stored event owner reads private 50-row pages. Only a verified owner writes, and only for a valid active started event. The service validates the registration belongs to the requested event inside the same transaction; forged body actor/time fields cannot override the session or server clock. No self/QR/bulk check-in is exposed.

True inserts the first server timestamp once; repeat true preserves it. False clears only the mark, and repeating false is harmless. Neither action changes registration/capacity. Not recorded means unknown, not absent. Cancelled events and owners without proof retain read-only access. The DB FK cascades a mark if its registration is removed, preventing orphans. There is no immutable attendance-audit or independent physical-presence claim.

The UI clears private rows on close, event reload and logout, and versions requests so delayed reads/writes cannot reopen an old panel. Failed saves may have reached the server before the response was lost, so the UI requires refresh before another write; it never optimistically declares attendance saved. Concurrent tabs use explicit state-setting rather than toggling unknown server state; refresh retrieves the latest state.

## Clubs and announcements

A verified creator becomes club owner/first member in one transaction. Normalized unique names prevent equivalent duplicates; a unique club/user key prevents duplicate membership. A non-owner can leave their own membership without removing registrations, even after proof removal. Club owners cannot leave. Only the stored club owner can link their own event and publish an announcement for an active upcoming linked event. Current members can read retained posts, including earlier posts when newly joined; leaving revokes access. Public directory output has counts/caller flags, no member directory. No announcement/member data enters Gemini.

## AI and local history

The provider is named in one service using @google/genai. It receives at most six explicit interests and 30 real public candidate events, no private account/history/check-in/member records. It may return IDs/reasons; IDs must be in the original candidates and still eligible when refreshed from SQLite. At most three cards appear. No candidates means no provider call. Missing key/error/invalid output/three-second abort yields an honestly labelled deterministic fallback.

Opt-in personalization uses at most the session/token owner's 20 valid non-cancelled past registrations after the provider/fallback returns. Explicit interests take priority, then local topic overlap and stable ordering. Tests assert the provider payload is identical with history on/off. This lexical baseline can miss synonyms; registrations do not prove attendance. New check-ins are stored separately and are not used in recommendation ranking.

## Evidence and limitations

Latest delivered application `615956891bdce80e02310be0bc309c32153ca962` passed https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845: 136/136 tests; service lines/branches/functions 100%; overall 96.84% / 92.20% / 97.32%; MCP, SPEC and Docker jobs passed. The user demonstrated the future read-only attendance panel. Check-in write/undo remains automated evidence unless a real started event/person is available.

Azure live URL: https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

User Safari evidence shows sign-in, retained university proof, owned club/event, announcement feed and a grounded recommendation on that hostname. Private import validated all table digests/counts. After a real VM reboot, all 11 table snapshots matched, both services had automatically started, and HTTPS health passed. A separate earlier Codespaces check demonstrated container restart/replacement persistence.

Fresh Azure SMTP delivery, a production MCP client call and full mobile/keyboard/accessibility checks remain unverified. No adoption figures or peer review are invented. Default MemoryStore sessions disappear at restart; SQLite accounts/proof/events remain. One VM is not high availability.

Before the defence I must explain BEGIN IMMEDIATE, authentication versus authorization, bcrypt versus token/code hashes, exact time boundaries, manual check-in semantics, safe provider output and fallback in my own words. Anything I cannot explain needs practice.

## Explain the deployment

"The application runs on an Ubuntu virtual machine in Azure. Docker packages the Node application. Caddy receives HTTPS requests and forwards them to the app on a private Docker network. SQLite is stored on the VM's persistent disk through a bind mount. The application container can stop without deleting that data directory. Both services are configured to restart automatically. I checked every table before and after a real VM reboot and confirmed that HTTPS became available again."

"Authentication sessions are in memory, so a reboot requires users to sign in again. Accounts, university proof and events are in SQLite and remain available. This design is suitable for a small single-instance course project; it does not provide high availability."

The running app image is pinned to `615956891bdce80e02310be0bc309c32153ca962`. A later documentation-only commit updates the recorded live URL/evidence without pretending the cloud image was rebuilt. Public health is `https://fip-club-events-273223008.austriaeast.cloudapp.azure.com/health`. No secret, verification code, private archive or live database is part of the source submission.
