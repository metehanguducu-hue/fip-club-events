# University mailbox verification update — 28 November 2026

## Changes

Preserves existing personal Gmail/Google and local sign-in accounts, IDs, events and attendance. Adds exact @tu-sofia.bg mailbox proof with an emailed eight-digit code, HMAC-only challenge storage, ten-minute expiry, five wrong-attempt limit, one-minute resend cooldown, per-user five/hour and per-address ten/hour request caps. Failed/pending/superseded delivery cannot unlock an account; one school address can verify only one account.

Shared services require proof for new event creation, editing, registration and MCP issue/use. Existing participant and organizer cancellations remain available under existing ownership/time rules. Public discovery and interest recommendations remain available. No Google OAuth scope change, live SMTP call, automatic push, existing migration edit or threshold change is included.

Migration 004 adds two tables on the next app/MCP startup; it does not mark old users verified or delete old rows. New dependency: Nodemailer 10.6.1, explicitly approved by the user. Other locked dependency entries are unchanged.

## Local evidence

- 92 tests pass, zero failures, including real HTTP sessions, shared service gates, a real MCP child process, the actual dashboard module and a fake SMTP adapter.
- Service lines/branches/functions: 100/100/100. Overall src lines/branches/functions: 90.05/88.92/94.58. Coverage thresholds and source inclusions are unchanged.
- Legacy MCP conformance: 12/12. Real mail credentials and inbox delivery are not part of offline tests.
- Upgrading legacy database retains IDs, password hashes, events and registrations; no user is silently verified.
- Prior pushed FIP f310e54 CI passed four jobs. This new patch's remote CI and live Gmail/university-inbox check are pending.

## Apply in the separate FIP repository

Download fip-university-email-update.py into /workspaces/fip-club-events. Stop its running application server using Ctrl+C in that server's terminal before applying. Leave the laboratory repository unchanged.

```sh
cd /workspaces/fip-club-events
python3 fip-university-email-update.py
npm ci
npm test && npm run coverage
python3 fip-university-email-update.py --configure-mail
```

The normal installer verifies every source hash before writing, backs up changed sources outside the repository, is idempotent and refuses unexpected edits. It does not read/change private .env or databases. The separate --configure-mail step is an explicit local private configuration action: requires an existing Git-ignored/untracked .env, prompts for your own personal Gmail address and hidden 16-letter app password, preserves all other settings, and writes .env with owner-only permissions. It never prints the secret, sends it to chat, or commits it. Do not share that terminal's secret input or a .env screenshot. This setup step does not send email.

Restart using the same command that currently works in your Codespace. If cloud environment variables override the local .env settings, unset only the conflicting variables in the launch command; never print credential values.

## User verification

1. Open the app and sign in with the existing Google/Gmail account.
2. The University email verification panel should appear. Enter your own @tu-sofia.bg address and choose Send verification code.
3. Check that university inbox, including spam, and enter the eight-digit emailed code. This is separate from either account's two-factor/Authenticator code.
4. Confirm the panel says Verified university address, then register for a future event; verify existing attendance is retained.
5. Sign out/in and confirm proof remains. A second unverified account must receive 403 if it bypasses the UI and posts a student operation.
6. If sending fails, preserve privacy: report only the generic error, not .env or any app password. Actual delivery must be demonstrated before marking RD-1 closed.

Inspect source diff before choosing a commit. Do not use git add . for temporary installer/archive files; never stage .env or SQLite files. Final deployment, attendance-history scope and fresh rendered-browser checks remain separate open items in READINESS.md.
