# Readiness — 29 November 2026

This ledger records observed evidence and remaining boundaries. It is not a final grading certificate.

## Delivered application and CI

FIP main `615956891bdce80e02310be0bc309c32153ca962`: https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46245853845

All four jobs passed (test, coverage, MCP, spec), including the Docker build. Logs show 136/136 tests, services 100% lines/branches/functions, overall 96.84% lines / 92.20% branches / 97.32% functions. No service/coverage gate was lowered. Tests use temporary databases and fake provider/mail transports.

The attendance patch was applied and pushed by the user. The real future owner panel showed 0 registrations / 0 check-ins with read-only timing; mark/undo and denial cases have automated evidence, not a fabricated real-attendee demonstration.

## Azure deployment evidence

Live URL: https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

Single Ubuntu 24.04 x64 VM in Austria East, Standard_B2ats_v2, 64 GiB Premium_LRS OS disk, Azure for Students. Docker image `fip-club-events:6159568` uses the application commit above. Caddy terminates public HTTPS; only 80/443 are published, and SSH is limited to the operator's source IP. Runtime settings/data are private and outside the source/build directory. SQLite is a local persistent-disk bind mount, not a network-share database. No secrets or real database are included in this documentation update.

Observed on 29 November 2026 through user terminal/Safari screenshots:

- Private import checked archive hashes, all 11 table row digests/counts, six migrations, SQLite integrity and foreign keys before startup.
- Initial copy: 5 users, 4 events, 2 registrations, 1 university proof, 1 club, 1 membership, 1 announcement and 0 check-ins. These are migration-test counts, not adoption/usage metrics. Existing challenge/token rows retained their original expiration, with no new credentials issued by the importer.
- HTTPS `/health` passed. Google sign-in retained the university proof, club ownership/membership, linked owned event and four event cards. The member announcement and a recommendation with an AI match reason displayed on the Azure hostname.
- An actual VM reboot was performed. A read-only check confirmed every row digest/count in all 11 tables matched a pre-reboot snapshot. `app` and `proxy` were already running without a manual start command; HTTPS health passed again.
- A separate earlier Codespaces test checked persistence across actual container restart/replacement. The Azure observation above proves VM-reboot survival; it does not claim that a container replacement was also performed on Azure.

The assistant's web-fetch tool could not open the hostname; public browser evidence comes from the user's Safari screenshots. No independent browser automation is claimed.

## Remaining checks and acknowledged scope

| Item | Current state / boundary |
| --- | --- |
| Fresh mail delivery on Azure | Retained proof works. A new SMTP challenge/inbox delivery has not been retested from this VM. Do not remove existing proof to simulate this. |
| MCP on Azure | CI/local protocol and authorization tests passed. Actual production stdio client call has not been demonstrated; no public HTTP MCP server is claimed. |
| Rendered UI/accessibility | Actual desktop Safari flows observed. Fresh 380/768/1280, keyboard, contrast and assistive-technology checks remain open. DOM tests are not rendering evidence. |
| Runtime limits | One SQLite instance on one VM; no high availability/multiple writers across replicas. Default MemoryStore sessions disappear at restart. Persisted proof and accounts survive. |
| Attendance | Owner assertion at/after start; no physical-presence guarantee, inferred absence, QR/self/bulk check-in. Real check-in demonstration remains unperformed. |
| Recommendations | Explicit interests plus opt-in local past-registration matching. Membership ranking remains future scope. Private history/check-ins/members/messages are not sent to Gemini. |
| Announcements | Retained member-only in-app feed; no email/push/read receipt. |
| Costs | Azure for Students credit subscription selected; actual free-usage meters/IP charges still need checking. No exact total or zero-cost guarantee is claimed. |
| Host maintenance | Full OS package upgrade/security-update audit was not evidenced by these screenshots. Docker installation is not a claim that every host package is updated. |
| Final hand-in | Reconcile original course instructions, commit/push this documentation/metadata update and check its CI, prepare the required submission and practise defence. No invented REVIEW.md, usage metrics or personal mastery. |

## Next sequence

1. Apply the guarded documentation update in the separate FIP Codespace and commit only its listed files. The running application image need not be replaced for text/metadata changes.
2. Complete remaining required runtime/UI/cost checks and compare the exact original hand-in instructions.
3. Rehearse DEFENSE.md and the Turkish/English quick guide in the student's own words.

# Exercise 4 readiness update — 19 December 2026

## Live URL and verification

https://fip-club-events-273223008.austriaeast.cloudapp.azure.com

The application is deployed on Microsoft Azure using HTTPS.

How I checked: The Exercise 4 checker received HTTP 200
from /health and confirmed that the homepage has a title.

## Environment variables

| Variable | Purpose |
|---|---|
| PORT | Application listening port |
| DB_PATH | SQLite database location |
| SESSION_SECRET | Session signing secret |
| PUBLIC_BASE_URL | Public application URL |
| GOOGLE_CLIENT_ID | Google OAuth client identifier |
| GOOGLE_CLIENT_SECRET | Google OAuth client secret |
| GEMINI_API_KEY | AI recommendation provider |
| SMTP_USER | Verification email sender |
| SMTP_APP_PASSWORD | SMTP authentication |

How I checked: Compared the configuration with .env.example.
Actual credentials are excluded from version control.

## What happens when services fail

- AI timeout triggers local event recommendations.
- Missing AI credentials activate the fallback.
- Google authentication failures display an error.
- Email and password authentication remains available.
- Failed event requests are handled by the frontend.

How I checked: Reviewed recommendation.js, app.js
and the automated service and route tests.

## Four states of the events screen

| State | Expected behaviour |
|---|---|
| Loading | Display progress while retrieving events |
| Empty | Inform the user that no events match |
| Error | Report the unsuccessful request |
| Success | Render matching event information |

How I checked: Inspected loadEvents in src/public/app.js.
Fresh browser evidence is recorded separately when available.

## Request waterfall

The initial application startup executes these operations
sequentially in src/public/app.js.

1. checkAuth() retrieves the authentication state.
2. loadClubs() retrieves club information.
3. loadEvents() retrieves event information.

This creates sequential network dependencies.
Independent requests could be evaluated for parallel execution.

How I checked: Inspected the application startup sequence.
Production network timings have not been measured in this pass.

## Security basics

- Authentication uses server-side session handling.
- University verification controls restricted operations.
- MCP requests authenticate the supplied token.
- Project tools reject attempts to impersonate another user.
- Sensitive configuration is excluded from Git.

How I checked: Reviewed authentication and project tool
services, automated tests and the clean repository checkout.

## Known gaps ranked by risk

| Risk | Remaining work |
|---|---|
| High | Recheck Google OAuth in the deployed environment |
| Medium | Complete current browser accessibility verification |
| Medium | Measure production request timings |
| Low | Refresh historical interface screenshots |

How I checked: Compared existing verification records,
the UI checklist and outstanding manual checks.

## Model feature in production

The recommendation service uses gemini-3.5-flash-lite.

The application sends user interests, the current date
and up to 30 candidate events to the provider.

Event data includes identifiers, titles, dates, locations
and descriptions limited to 600 characters.

Account credentials, session secrets and attendance
identities are excluded from the constructed model payload.
Free-text fields may still contain personal information.

The timeout is limited to 3000 milliseconds.
If the provider is down or unavailable, the service returns
local upcoming-event recommendations with fallback enabled.

Standard paid API pricing checked on 19 December 2026:

- Input: $0.30 per million tokens.
- Output: $2.50 per million tokens, including thinking tokens.
- Example input: 1,000 tokens.
- Example output: 200 tokens.
- Estimated cost: $0.0008 per request.

This is an illustrative estimate. Actual token usage varies.

Source: https://ai.google.dev/gemini-api/docs/pricing

How I checked: Inspected src/services/recommendation.js,
the automated recommendation tests and provider pricing.
No new paid model request was made during this review.

## MCP server in production

The project MCP server starts with npm run mcp.

Project tools include:

- list_club_events
- register_event
- recommend_events

Project tool requests require a valid user token.
The authenticated identity determines whose permissions apply.
A conflicting userId is rejected with HTTP status 403
by the service.

The tools delegate business operations to shared services.

How I checked: Reviewed mcp-server/server.cjs and
src/services/projectToolService.js.
The clean checkout passed all 18 Exercise 3 checks.
GitHub Actions also passed the MCP job.
A separate live production MCP session was not verified
during this review.
