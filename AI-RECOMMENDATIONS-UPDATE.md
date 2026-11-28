# AI recommendations update

## Behavior

The old implementation asked Gemini for open-ended event advice without sending the campus event list, ignored its selections, returned the first two database events, and displayed raw model text. The new implementation sends up to six interests and up to 30 real upcoming events with free places. Gemini returns a small JSON list of event IDs and short match reasons. The service validates those IDs, re-reads current database records after the response, and returns at most three cards with real titles, dates, locations and available places.

Cancelled, started/past, invalid-date and full events are excluded. If there are no eligible events, the app shows an empty state and does not contact Gemini. Missing keys, provider errors, invalid JSON and the three-second deadline return the earliest available upcoming events, with a fallback banner. Unknown/duplicate IDs cannot create extra recommendations. Provider error details and raw output are not returned or logged.

The interests field is editable. Cards link to the real campus event. Account changes, interest changes and event-list refreshes discard stale results. Event fields and AI reasons are rendered as text, never executable HTML.

The verified existing model (`gemini-3.5-flash-lite`) is preserved. The deadline now matches the three-second project specification. A slow successful provider may therefore still produce fallback results.

## Scope and data

This slice uses explicit interests and public event fields, not account emails, names, IDs, attendance identities or club memberships. History/membership-based personalization is still a follow-up for the full AC-7 goal. Authentication/authorization, MCP tools, migrations, environment files and dependencies are unchanged. The HTTP recommendation endpoint keeps its existing access policy.

Only real database fields are shown as event facts. Match reasons are generated suggestions; they are bounded to 240 characters and are not verified factual descriptions. Fallback reasons are fixed application text.

## Automated verification

- `npm test`: 52 tests pass, including the existing 32 authentication, registration, migration and event-management tests and 20 recommendation service/API tests.
- Recommendation tests use injected providers and test-only data, with no `.env` load or live Gemini call.
- New cases verify structured selections, ranking, authoritative event details, privacy filtering, eligibility, invalid/duplicate IDs, fresh-data checks, provider initialization/network/rate-limit errors, invalid/oversized responses, timeout cancellation, timer cleanup, empty lists and input validation.
- The old recommendation test was not included in `npm test` and attempted a live request with a fake key. It is replaced with deterministic tests for the same missing-key, invalid-key, success and timeout behaviors, plus the new validation cases.
- Native Node coverage for `recommendation.js`: 100% lines, 95.45% branches and 94.44% functions. This is not certification of the project's full service-layer coverage gate, and no coverage threshold was changed.

## Browser verification

Local Playwright checks used a temporary database, fake OAuth setup and no live model key. Real local HTTP responses verified missing-key fallback and the empty state. An intercepted response verified AI-card rendering. Checks passed for:

- 380, 768 and 1280 pixel widths without horizontal overflow;
- editable interests and the submitted request body;
- safe text rendering of HTML-like event names/reasons, ignoring raw model output;
- View event focus/navigation;
- loading controls, network-error feedback and restored controls;
- stale-response suppression after an interest change;
- input validation and clearing suggestions on logout;
- no browser JavaScript errors.

The new structured-output prompt has not been exercised against live Gemini in this workspace; confirm it in the user's Codespace after applying the update. Existing screenshots already confirm Google login and the previous open-ended Gemini request.

## Apply and verify in Codespaces

1. Stop the running server with Ctrl+C.
2. Put `fip-ai-update.py` in `/workspaces/fip-club-events`.
3. Run `python3 fip-ai-update.py` and then `npm test`.
4. Restart the server with the existing environment configuration. With this Codespace's setup: `env -u GOOGLE_CLIENT_ID -u GOOGLE_CLIENT_SECRET -u PUBLIC_BASE_URL -u GEMINI_API_KEY PORT=3001 npm start`.
5. Refresh the app. Create at least one future event with free places before testing recommendations. The current sample events from November 10/15 are in the past, and the December workshop was cancelled; an empty recommendation list for those records is expected.
6. Test Get AI Recommendations, change interests, and follow View event.

The installer checks the uploaded source hashes before writing, backs up changed source files, refuses unrelated modifications and can be run again safely. It does not modify `.env`, dependencies, secrets or existing database records. A failed partial write restores original source contents.

## Implementation references

Google GenAI SDK configuration for structured JSON output and AbortSignal:
https://googleapis.github.io/js-genai/release_docs/interfaces/types.GenerateContentConfig.html
