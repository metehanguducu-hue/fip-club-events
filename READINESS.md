# Readiness — 28 November 2026

This is the current evidence ledger. It is not a full hand-in certificate or an independent peer-review report. Earlier audit findings are historical; the implemented corrections and limits below supersede their status where explicitly noted.

## Verified

| Area | Evidence | Boundary |
| --- | --- | --- |
| Automated behavior | Latest pushed start-time fix: 80 tests pass in Codespaces and remote CI; university update tested locally separately | Provider tests are offline; personal understanding is separate |
| Coverage | Services 100% lines/branches/functions; pushed start-time fix overall 87.51/85.90/93.66 | Dashboard uses a DOM harness, not a rendered browser |
| MCP | Local legacy checker 12/12 plus real project subprocess tests; user token issue/revoke screenshots | Legacy checker alone is insufficient evidence of authorization |
| Google sign-in | User signed out and signed in successfully | Credentials remain private; production redirect URL still depends on deployment |
| Grounded AI | User screenshot of a real eligible campus-event match/reason | Attendance history is not implemented |
| Organizer/participant flows | Service/API tests; screenshots of event controls and cancellation deadline | Current full browser/keyboard pass is still open |
| Container | User Docker build succeeded; named-volume container returned status ok on port 3002 | Volume replacement/restart persistence and remote hosting not demonstrated |
| Configuration | Existing .dockerignore excludes .env, .env.* except example, *.sqlite and *.sqlite3; template/runtime corrected | Actual secret values were not read or included in review artifacts |

## Remaining gaps, ranked

| ID | Priority | Finding | Next action |
| --- | --- | --- | --- |
| RD-1 | Implemented locally; real delivery pending | User approved preserving Gmail sign-in and proving a @tu-sofia.bg address by emailed code. Shared services now gate student privileges; existing users/attendance are preserved | Apply the guarded patch, configure the private Gmail sender, receive/confirm a real code, and verify the new commit in CI before closing this item |
| RD-2 | High requirement gap | AC-7 mentions attendance history; recommendations currently use explicit interests only | Complete the history feature if retained as a requirement; first decide which history may be used and what can be sent to the provider. Do not send new personal data without approval |
| RD-3 | Verified | Registration rejects exact-start, past and unparseable dates in the shared service; old registrations remain | User browser screenshot and CI for f310e54 verified |
| RD-4 | Delivery check | course.json liveUrl is empty. FIP main reached f310e54 and all four CI jobs passed | Verify CI after the university patch and establish required deployment; record only a verified URL |
| RD-5 | UI verification | Latest auth/event/AI/MCP interface has not had a complete fresh 380/768/1280 and keyboard/contrast pass | Follow docs/UI.md; record actual observations and current screenshots |
| RD-6 | Feature scope | Search/filter controls, attendee list, membership and broadcast features are not implemented although some are mentioned in broad goals/screens | Separate required scope from future work without rewriting requirements just to hide omissions |
| RD-7 | Runtime limitation | Default express-session in-memory storage and one SQLite file are suitable for this single-instance demonstration; sessions are lost on restart | If persistent multi-instance production use is required, plan a session-store/storage change separately |
| RD-8 | Evidence completeness | User-specific defence practice, real usage figures and final commit/remote check history remain unverified | Rehearse explanations; retain actual records rather than inventing statistics, commits or peer review |

## Deployment boundary

The Codespaces 3001 page is a development preview. Successful Docker build and local /health do not prove a publicly reachable deployment. The named volume is configured but data survival across container replacement still needs its own check. The original laboratory template's paired-review checker must not be satisfied with a fabricated REVIEW.md. Applicability of laboratory-specific review requirements should follow the already-selected FIP scope, not an automatic claim that all template conditions have been met.

## Next verification sequence

1. Apply/test the university verification update; configure its sender privately and verify actual inbox delivery.
2. Inspect the exact source diff and run CI for the new commit.
3. Resolve RD-2 attendance-history scope without sending new personal data without approval.
4. Refresh the current UI evidence, verify required publication and practise the demo in DEFENSE.md.

Keep this ledger current when evidence arrives. Do not change an open item to done solely because a document exists.

## Evidence after the original handover

- GitHub main for the separate FIP repository reached 244da62; the laboratory repository remained at 6ca5207.
- CI https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46144498470 completed successfully: tests, coverage, MCP and spec. Logs show 76/76 tests, both coverage gates and 12/12 protocol checks.
- Subsequent local start-time patch: 80/80 tests; service coverage 100% lines/branches/functions; overall 87.51/85.90/93.66; legacy protocol 12/12. User application and browser behavior were subsequently verified; CI for f310e54 passed all four jobs.

- Verified remote start-time CI: https://github.com/metehanguducu-hue/fip-club-events/actions/runs/46145963363 . Lab repository remains separate.
- University verification patch: local service/API/DOM/SMTP-adapter tests use fake delivery, not real Gmail credentials; final real inbox and remote CI checks remain open.

University patch local evidence: 92/92 tests; services 100/100/100; overall 90.05/88.92/94.58; protocol 12/12. Actual SMTP/inbox and remote CI still pending.

Local extracted-source structural audit: Exercise 2 passed 32/32. The complete laboratory structural suite is not claimed passed: this extraction has no Git history; Exercise 4 still requires live-deployment/readiness/browser evidence, and Exercise 5 expects an actual partner review. Those records must not be fabricated.
