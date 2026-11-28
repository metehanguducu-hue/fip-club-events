# Clubs and member event announcements — 28 November 2026

## Implemented

- Public club directory with names/descriptions/counts and caller-only ownership/membership flags. No member directory or personal emails.
- Verified students create/join; the creator atomically becomes organizer/first member. Normalized club names are unique. Joining again is idempotent. Non-owner members can leave after UI confirmation, even if university proof has subsequently been removed. Leaving removes only their membership, never event registrations.
- Optional event affiliation: create/edit your own event and select a club you organize. Unassigned legacy events remain valid. Omitted clubId preserves the old association; null removes it. Existing ownership/time/capacity rules are retained.
- Verified club organizers announce only their own real active upcoming linked event, with a bounded plain-text message. Member feed is current-members-only, newest first, 20 rows per page. New members may read retained posts; leaving revokes access. Updated/cancelled/unlinked event state is shown honestly. This is an in-app broadcast, not email/push delivery or a read receipt.
- Safe escaped/text-node UI, loading/empty/error/retry, pagination, focus and late-response/account-change guards. Private feed/draft state clears on logout. Clubs/members/messages are never added to Gemini input. No new sign-in method/global role/MCP tool/dependency/CI/threshold setting.
- Additive migration 005 adds clubs/memberships/announcements and nullable events.club_id. Migrations 001-004 stay unchanged, and no fake real clubs/members are seeded. Legacy users/password hashes/proofs/event IDs/cancellation/registration rows survive upgrade and repeat startup in tests.

## Evidence

128/128 tests; services 100% lines/branches/functions; overall 96.53% lines, 91.48% branches, 97.08% functions; MCP 12/12; SPEC structure 32/32.

New service/API/actual-dashboard tests cover verified/session actors, forged IDs, owner/member separation, duplicate membership/name, rollback, invalid fields, event affiliation, publication cutoff/cancellation, private-feed denial, current event state, 23-post pagination, leaving without cancelling registrations, safe text and delayed private responses. Migration tests build exact pre-club 001-004 tables before upgrade and compare retained rows. No real provider/mail call or actual user database is used in tests.

Base source matched 89 Git blobs from 1add015d8a11972decbc90b87f7900cedd2ee7f9. Its remote CI passed at https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46184478274 . That is evidence for the preceding discovery slice; this new club patch still awaits Codespaces/UI and remote CI. A rendered mobile/keyboard/contrast pass is not claimed because local browser binaries are unavailable; DOM harness tests do not prove rendering.

## Apply

Stop the currently running 3001 server in its own terminal with Ctrl+C. Put fip-clubs-update.py in /workspaces/fip-club-events and run:

```bash
cd /workspaces/fip-club-events
python3 fip-clubs-update.py && npm test && npm run coverage
```

The installer preflights every source hash, refuses symlinks/unexpected edits, and uses the existing private runtime configuration to resolve DB_PATH in a child Node process. Before source writes it refuses an occupied 3001 port, takes a consistent read-only SQLite backup outside the repository with private directory/file permissions, and prints only its path. It does not print credentials, write .env, change the real database contents, run migrations, commit or push. It backs up source and rolls source back if writing fails. Repeating the completed installer does nothing. Old migration files are not rewritten. Private DB backups must not be uploaded, committed or shared.

Normal startup then applies 005 once:

```bash
env -u SESSION_SECRET \
-u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET \
-u PUBLIC_BASE_URL -u GEMINI_API_KEY \
-u SMTP_USER -u SMTP_APP_PASSWORD \
PORT=3001 npm start
```

## Real browser walkthrough

1. Refresh Club Events and sign in with the real Google account that already owns the university proof. Do not verify the separate test account with the same school address.
2. Campus clubs → Create a club. Example: FIP Coding Club with a short public description. You should appear as organizer and first member. Read announcements initially shows the empty feed.
3. Edit the future AI and Web Development Workshop event, select your club in Club (optional), then Save changes. Existing registrations/capacity are retained.
4. Click Announce to club on that card, enter your own message and Publish announcement. The in-app member feed should show the selected event/message; no email is sent. The initial audience is your own membership unless other eligible students have independently joined.
5. Check Close/Refresh, retained university proof after sign-out/re-login, safe member-feed clearing and event state updates. A second live member demo requires its own valid university proof; otherwise use the offline two-account tests as evidence rather than moving or forging proof.
6. Check 380/768/1280 CSS widths and keyboard focus. Review exact source, then commit/push only the intended files and verify the new CI run. Actual check-in attendance, membership-based recommendation ranking, external delivery, deployment/storage persistence and defence practice remain separate gaps.
