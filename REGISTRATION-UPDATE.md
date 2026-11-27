# Registration state in event cards — 27 November 2026

## Behavior

- Event cards show a disabled **Registered** button when the current account already has a registration. This includes events that have become full.
- Other users see **Register** when a place remains, or **Event Full** when capacity is reached.
- Reloading, signing out and signing back in preserve the underlying registration. No cancellation is performed by logout.
- The list endpoint computes the boolean `is_registered` flag from the authenticated Passport user, ignoring caller-provided user IDs. It exposes no registrant identities and returns `Cache-Control: private, no-store`.
- Existing duplicate-registration and capacity checks remain unchanged on the server. The UI prevents accidental duplicate submissions when it already knows the registration state.

## Changed code

- `src/db/registrationRepository.js`: parameterized lookup of the current user's registered event IDs.
- `src/services/eventService.js`: combines event data with the current user's registration flags.
- `src/routes/events.js`: passes the actual session user to the service and prevents caching personal state.
- `src/public/app.js`: chooses Registered before Event Full, disables registered buttons, and ignores disabled clicks.
- `src/public/index.html`: a versioned script URL refreshes the updated client code.
- `src/services/eventService.test.js`, `src/routes/events.test.js`: AC-19 checks added while retaining existing assertions.
- `SPEC.md`: AC-19 and test traceability.

No migrations, saved users, passwords, registrations, event capacities, dependencies, secrets or CI rules are changed.

## Verification

- `npm test`: **20 passed, 0 failed**.
- API tests verify flags before/after registration, another account, anonymous requests, spoofed user IDs, logout, and re-login. They check the private/no-store response header and unchanged counts.
- Chromium browser checks passed for Registered after booking, at full capacity, after reload and after re-login. A separate browser context/account sees Register/Event Full instead of somebody else's Registered state.
- Existing login/error/loading/keyboard checks and AI fallback still pass; no browser JavaScript errors.
- No horizontal overflow at 380, 768 or 1280 px.

## Apply in Codespaces

Upload `fip-registration-update.py` to `/workspaces/fip-club-events`, then run in a new Bash terminal:

```bash
cd /workspaces/fip-club-events
python3 fip-registration-update.py && npm test
```

The installer verifies that affected files still match the first auth update. It backs them up outside the project under `/workspaces/fip-registration-backups/` before applying changes. If it finds unexpected local edits, it stops without overwriting them.

After tests pass, stop the existing server with Ctrl+C in the terminal where it is running, then restart using the existing configuration. With the current local test configuration:

```bash
PORT=3001 GOOGLE_CLIENT_ID=local-test-client GOOGLE_CLIENT_SECRET=local-test-secret npm start
```

Keep that terminal open. Reload the port-3001 page (append `?v=registered1` if a stale page is shown). Sign in: both of Metehan's already registered demo events should now show Registered. The second event may simultaneously show its 1/1 FULL capacity badge.

This patch fixes registration-state presentation. The broader project features listed as pending in AUTH-UPDATE.md remain pending.
