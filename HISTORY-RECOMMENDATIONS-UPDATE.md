# Local past-registration recommendations — 28 November 2026

## Changes

Adds an opt-in **Use my past event registrations** checkbox. The HTTP session or MCP token selects the actor, not request-body IDs or history arrays. Only that actor's latest 20 valid past registrations on non-cancelled events are used. The data is registration history, not proof of actual attendance.

The provider receives the identical explicit interests and bounded public event list/order as before. History is read only after the provider/fallback returns. Local lexical matching uses title/description topics to rerank fresh eligible events from the original 30 candidates. Priority is explicit-interest overlap, history-topic overlap, model rank, date and ID. At most three cards appear, with honest history/interest/AI/upcoming labels. If no historical match is selected, original AI/fallback order is preserved. Empty/unavailable history retains ordinary suggestions and shows a clear status. No raw historical event details, account addresses or history IDs appear in the response.

Logout/login clears the opt-in; changing interests/history clears current suggestions and invalidates stale in-flight results. MCP uses the same service and original tool names. The provider timeout/abort, grounded ID checks and fallback remain.

Also fixes an observed startup bug: an occupied port previously led Express's error callback to print a successful-start message and exit 0. The callback now reports the listen error and exits 1. A child-process regression failed before this fix and passes afterward.

## Verification

- 106/106 tests pass locally, zero failures. The 92 previous tests are retained, with additional shared-service, HTTP/session isolation, actual dashboard-module and occupied-port tests. Existing real MCP subprocess tests also cover private history and forged context identities.
- Services: 100% lines, branches and functions. Overall src: 90.76% lines, 90.90% branches, 95.21% functions. Existing thresholds/source-inclusion rules are unchanged.
- A fake-provider test compares the exact provider payload strings for history on/off; history does not enter Gemini input.
- MCP conformance: 12/12. SPEC structure: 32/32.
- No live model/mail credentials were used. The rendered-browser attempt was blocked because this runtime has a Chromium launcher but no browser binary. DOM behavior passed; rendered 380/768/1280/keyboard/contrast checks remain open.
- Remote FIP main was verified as 97f2211 before preparing the patch. The history patch's Codespaces/user-side checks and remote CI remain pending.

## Apply

1. Extract fip-history-update.zip and place fip-history-update.py in /workspaces/fip-club-events.
2. Stop the running FIP application server using Ctrl+C in its own terminal.
3. Run:

```sh
cd /workspaces/fip-club-events
python3 fip-history-update.py && npm test && npm run coverage
```

The installer checks every source hash before writing, refuses unexpected edits, backs up source files outside the repository, rolls back write failures and is idempotent. It does not read/change private .env, SQLite databases or the university proof correction. No new dependency, migration, real email/model call, remote commit/push or coverage-threshold change is needed.

Restart with the same working Codespaces command, including unsetting inherited credential variables without printing their values:

```sh
env -u SESSION_SECRET -u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET \
-u PUBLIC_BASE_URL -u GEMINI_API_KEY -u SMTP_USER -u SMTP_APP_PASSWORD \
PORT=3001 npm start
```

## Browser checks

- Refresh the app and sign in with the intended Google account. Student email proof should remain present.
- Under AI Event Recommendations the checkbox starts unchecked. Interest-only requests keep their previous behavior.
- Check Use my past event registrations and request suggestions. A new account with no past registrations should show an honest no-history status and ordinary suggestions; the separate test account's registrations are not silently copied to the Google account.
- On an account with existing past registrations, topic matches may change ordering and display Past registration match. The screenshot/label must not claim actual attendance. No historical records need to be created or edited just to make this appear.
- Toggle the checkbox or sign out while a request is pending: stale personalized results must not reappear. Logout disables/clears the checkbox.
- Provider failure still shows the AI-unavailable banner, even when local history can personalize.
- A second start on an occupied port should report EADDRINUSE and return failure rather than claiming a running server.

Record actual observations, then review/stage only the application/test/docs files. The installer/ZIP, private settings, SQLite files and one-time account-transfer utility should remain outside a source commit. Public deployment and remaining broader club/organizer features are separate open work.
