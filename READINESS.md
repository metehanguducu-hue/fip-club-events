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
