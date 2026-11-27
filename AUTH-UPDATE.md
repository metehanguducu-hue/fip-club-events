# Local authentication update — 27 November 2026

## Implemented

- Email/password registration and login with bcrypt; at least 8 characters and at most 72 UTF-8 bytes for new passwords.
- Service-level validation of input types, email syntax/length, name length and password length.
- Consistent trim/lowercase email matching in local and verified-email Google login. Existing user IDs and password hashes are preserved.
- Duplicate registration protection, including simultaneous submissions and attempts to add a password to a Google-only account.
- User SQL moved into `src/db/userRepository.js`; authentication routes delegate business rules to the shared service.
- Shared Passport session for Google/local users; login rotates the session ID, saves the session, and exposes only id/email/name. Logout invalidates the session and clears the cookie.
- Event HTTP registration now takes its identity from the authenticated session. Demo email/ID headers and body fields cannot authenticate or impersonate users.
- Accessible local sign-in/sign-up forms, Google option, sign-out, password hints and loading/error/success feedback. Anonymous visitors can browse events and are guided to sign in before registration.
- `npm test` uses a dedicated test environment, no `.env` file or live credentials. Existing DB/event assertions remain and event API assertions now exercise actual sessions.

No existing migrations or database rows are rewritten. No dependency, lockfile or CI configuration is changed. No live model request or Google account was used for verification.

## Actual verification

- Runtime: Node.js 24.22.3 in the review environment. The Codespace previously reported Node 22.23.4; rerun `npm test` there after applying the update.
- `npm test`: **18 passed, 0 failed**, including existing database/event service tests and the strengthened auth/event API tests.
- Auth tests check hashes, email normalization, duplicate registration and concurrency, valid/invalid/unknown login, malformed input, safe responses, verified/unverified Google profiles, preservation of local passwords, legacy mixed-case addresses, same user after registration/login, session rotation and invalidation after logout.
- The actual configured Google strategy was invoked with fake profiles, and its authorization redirect was checked. Real consent/callback exchange needs valid project Google credentials and a browser check in the Codespace.
- Headless Chromium browser checks passed: register, reload and retain session, authenticated event registration, wrong password and retry, logout, duplicate account, disabled/loading controls, network-error recovery, labels and keyboard order, Google-failure notice, and existing AI fallback with an empty test model key.
- At **380, 768 and 1280 px**: no horizontal overflow; email/password fields fit the viewport.
- Browser JavaScript errors: **none**.
- Measured WCAG text contrast: primary/white 5.17:1; normal text/page 13.98:1; muted/white 7.58:1; muted/page 7.24:1; success 6.49:1; error 6.80:1.
- Optional Node coverage report for the exercised server files: 87.20% lines. `authService.js` and `userRepository.js` have 100% line coverage; auth-service branch coverage is 95.31%. This is **not certification of whole-project coverage or the 100% all-services CI gate**. Unrelated recommendation-service coverage remains incomplete; frontend code is checked separately in the browser.

## Apply and verify in Codespaces

1. Upload `fip-auth-update.py` into `/workspaces/fip-club-events`.
2. In a Bash terminal (not the Gemini message input), run:

   ```bash
   cd /workspaces/fip-club-events
   python3 fip-auth-update.py
   npm test
   ```

3. The installer checks the uploaded baseline before changing anything. If a target file has changed since that baseline, it stops. Existing versions of affected files are backed up outside the repository under `/workspaces/fip-auth-backups/`.
4. Restart the existing application server after tests pass. For local password-only testing with the current fake OAuth setup:

   ```bash
   PORT=3001 GOOGLE_CLIENT_ID=local-test-client GOOGLE_CLIENT_SECRET=local-test-secret npm start
   ```

   Stop the old port-3001 process in its own terminal first. Keep the application's existing SESSION_SECRET configuration. Fake Google values do not enable real Google sign-in.
5. Open the forwarded port-3001 page; create an account, refresh, register for an event, sign out, sign back in, and verify an incorrect password fails.

## Remaining project work

This update completes the local-authentication slice, not the full FIP project. Organizer CRUD, cancellation policy, clubs/admin management, university-domain policy, MCP user-session enforcement, AI output/timeout requirements, production session storage/deployment and complete coverage evidence still need review/implementation. Earlier acceptance-criteria stub tests are not proof of those features. Real Google sign-in still requires the configured OAuth credentials and redirect URL.
