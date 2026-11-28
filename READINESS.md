# Readiness — 28 November 2026

This is the current evidence ledger. It is not a full hand-in certificate or an independent peer-review report. Earlier audit findings are historical; the implemented corrections and limits below supersede their status where explicitly noted.

## Verified

| Area | Evidence | Boundary |
| --- | --- | --- |
| Automated behavior | User's Codespaces output: 76 tests, 76 pass, zero fail | Provider tests are offline; personal understanding is separate |
| Coverage | Services 100% lines/branches/functions; overall 87.37/85.06/93.66 | Dashboard uses a DOM harness, not a rendered browser |
| MCP | Local legacy checker 12/12 plus real project subprocess tests; user token issue/revoke screenshots | Legacy checker alone is insufficient evidence of authorization |
| Google sign-in | User signed out and signed in successfully | Credentials remain private; production redirect URL still depends on deployment |
| Grounded AI | User screenshot of a real eligible campus-event match/reason | Attendance history is not implemented |
| Organizer/participant flows | Service/API tests; screenshots of event controls and cancellation deadline | Current full browser/keyboard pass is still open |
| Container | User Docker build succeeded; named-volume container returned status ok on port 3002 | Volume replacement/restart persistence and remote hosting not demonstrated |
| Configuration | Existing .dockerignore excludes .env, .env.* except example, *.sqlite and *.sqlite3; template/runtime corrected | Actual secret values were not read or included in review artifacts |

## Remaining gaps, ranked

| ID | Priority | Finding | Next action |
| --- | --- | --- | --- |
| RD-1 | High requirement gap | SPEC declares university-email authentication; current implementation accepts syntactically valid email and the user's Gmail login works | Confirm the intended institutional domains/policy, then implement with explicit auth approval or record an agreed scope change; never claim it is already enforced |
| RD-2 | High requirement gap | AC-7 mentions attendance history; recommendations currently use explicit interests only | Complete the history feature if retained as a requirement; first decide which history may be used and what can be sent to the provider. Do not send new personal data without approval |
| RD-3 | Medium behavior gap | Registration creation checks cancellation/capacity/duplicates but not event start time | Add future-date registration validation with meaningful service/API tests before declaring this fixed |
| RD-4 | Delivery check | course.json liveUrl is empty; final remote GitHub/CI evidence not inspected | Inspect actual Git status/history and Actions; establish required deployment and record only a verified URL |
| RD-5 | UI verification | Latest auth/event/AI/MCP interface has not had a complete fresh 380/768/1280 and keyboard/contrast pass | Follow docs/UI.md; record actual observations and current screenshots |
| RD-6 | Feature scope | Search/filter controls, attendee list, membership and broadcast features are not implemented although some are mentioned in broad goals/screens | Separate required scope from future work without rewriting requirements just to hide omissions |
| RD-7 | Runtime limitation | Default express-session in-memory storage and one SQLite file are suitable for this single-instance demonstration; sessions are lost on restart | If persistent multi-instance production use is required, plan a session-store/storage change separately |
| RD-8 | Evidence completeness | User-specific defence practice, real usage figures and final commit/remote check history remain unverified | Rehearse explanations; retain actual records rather than inventing statistics, commits or peer review |

## Deployment boundary

The Codespaces 3001 page is a development preview. Successful Docker build and local /health do not prove a publicly reachable deployment. The named volume is configured but data survival across container replacement still needs its own check. The original laboratory template's paired-review checker must not be satisfied with a fabricated REVIEW.md. Applicability of laboratory-specific review requirements should follow the already-selected FIP scope, not an automatic claim that all template conditions have been met.

## Next verification sequence

1. Apply the documentation update without changing application code, credentials or existing data.
2. Inspect actual git status, commit history and Actions status; decide the concrete commit contents before any commit/push.
3. Resolve RD-1/RD-2 scope and implement RD-3 if completing the declared specification.
4. Refresh the current UI evidence, verify required publication and practise the demo in DEFENSE.md.

Keep this ledger current when evidence arrives. Do not change an open item to done solely because a document exists.
