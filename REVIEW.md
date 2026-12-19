# Exercise 5 – Adversarial Agent Review

## Review Information

- Reviewer: Metehan Guducu
- Faculty number: 273223008
- Reviewed repository: https://github.com/shenboras/webdev-273223023
- Reviewed commit: e42837b
- Project: Club Events - Campus Hub
- Review date: 19 December 2026
- Method: Static source code inspection

## Findings

| ID | Category | Finding | Evidence | Verdict | Severity |
|---|---|---|---|---|---|
| R1 | UI Accessibility | Registration buttons lack event-specific accessible names. | public/events.html lines 126-131 | Confirmed | Low |
| R2 | AI Model Integration | The frontend calls a flyer extraction endpoint that is missing from the Express application. | public/events.html line 186, src/services/ai.js lines 54-93 and src/index.js route definitions | Confirmed | High |
| R3 | MCP Authorization | Public event listing requires a configured user ID despite the specification allowing anyone to access it. | SPEC.md line 34 and mcp-server/server.js lines 10-19 and 30-32 | Confirmed | Medium |
| R4 | MCP Documentation | Two implemented MCP tools are missing from the specification table. | SPEC.md lines 31-36 and mcp-server/server.js lines 65 and 81 | Confirmed | Low |

## Recommended Improvements

### R1 - Accessibility
Provide an accessible name containing the event title for each registration button.

### R2 - AI Model Integration
Implement the missing flyer extraction endpoint and connect it to the existing AI service. Add integration tests for successful extraction and fallback behaviour.

### R3 - MCP Authorization
Align the event listing access policy with the specification. Keep member-specific operations restricted to authenticated users.

### R4 - MCP Documentation
Document cancel_registration and get_event_by_id, including their expected inputs, outputs and access requirements.

## Verification

The findings were checked against the source code and project specification. Runtime testing has not yet been performed.


## Project Implementation Status

The review was conducted on commit e42837b.

### Implemented Features

- Event listing and registration logic.
- Registration cancellation logic.
- AI flyer extraction service with fallback handling.
- MCP server with event management tools.
- User interface with form labels and keyboard focus indicators.

### Incomplete Features and Inconsistencies

- The AI flyer extraction service is not connected to the required HTTP endpoint.
- Registration buttons lack event-specific accessible names.
- The MCP event listing access policy differs from the specification.
- The MCP specification does not document all implemented tools.

These observations are based on static source code inspection.
The presence of implementation code does not establish full runtime functionality.

## Peer Review Status

As of 19 December 2026, I have not received a peer review of my own project from my review partner.

I have documented the findings from my review of the partner's repository. Any subsequent feedback will be evaluated and addressed with supporting evidence.


## Second Independent Review

Reviewed repository: shenboras/webdev-273223023
Reviewed commit: e42837b
Review date: 19 December 2026

A second independent AI-assisted review was conducted.
The reported findings were compared against the source code.

| ID | Category | Finding | Evidence | Verdict | Severity |
|---|---|---|---|---|---|
| R5 | Backend | Registration retrieval and cancellation functions are missing from module.exports. | src/data/eventsRepo.js:50-85 | Confirmed | Critical |
| R6 | Database | Remaining seats are not calculated by the event listing query. | src/data/eventsRepo.js:11-15, public/events.html:111 | Confirmed | High |
| R7 | Functional | Upcoming events are not filtered by future date or ordered chronologically. | src/data/eventsRepo.js:11-15, SPEC.md:43,73 | Confirmed | High |
| R8 | Concurrency | Separate capacity checks and registration insertion may allow overbooking. | src/services/eventsService.js:38-53 | Unsure | High |
| R9 | Backend | The event creation form has no matching POST /events endpoint. | public/events.html:45, src/index.js:118-200 | Confirmed | Critical |
| R10 | Validation | The full-event message differs from AC-2. | src/services/eventsService.js:50, SPEC.md:44 | Confirmed | Low |
| R11 | UI | Event detail and cancellation controls are missing from the event cards. | public/events.html:102-136 | Confirmed | High |
| R12 | UI | Registration success feedback is immediately cleared during refresh. | public/events.html:138-139,166-167 | Confirmed | Medium |
| R13 | AI Model | Invalid model output can produce an empty draft reported as successful. | src/services/ai.js:16-34,77-91 | Confirmed | Medium |
| R14 | AI Fallback | Failed flyer extraction can retain previous draft values. | public/events.html:173-205 | Confirmed | Medium |
| R15 | MCP | The configured npm run mcp command is missing from package.json scripts. | course.json:5, package.json:10-14 | Confirmed | High |
| R16 | MCP Architecture | get_event_by_id directly accesses the repository instead of the service layer. | mcp-server/server.js:97, AGENTS.md:15 | Confirmed | Medium |
| R17 | Database | The active PostgreSQL implementation differs from the specified SQLite implementation. | src/data/db.js:1-11, SPEC.md:16 | Confirmed | Medium |
| R18 | Authentication | Google OAuth routes exist but are not connected to the main Express application. | src/routes/authRoutes.js:7-45, src/index.js | Confirmed | Medium |
| R19 | Authorization | Organizer-specific attendee visibility is incomplete. | SPEC.md:45, src/index.js:97-138 | Confirmed | Medium |
| R20 | Testing | Mocked repository methods conceal missing production exports. | test/eventsService.test.js:10-39, src/data/eventsRepo.js:50-85 | Confirmed | Medium |
| R21 | Documentation | Acceptance criterion identifiers are reused for different requirements. | SPEC.md:42-73 | Confirmed | Low |

## Precision per pass

### Pass 1

Four findings were recorded and confirmed through static source inspection.
Precision: 4/4 (100%).

### Pass 2

The independent report listed 20 individual findings despite reporting
19 in its executive summary.

Three findings overlap with R1, R2 and R3.
The remaining 17 findings are documented as R5 through R21.

The concurrency risk requires further runtime verification.
The OAuth finding was refined after examining the separate auth router.

Using the corrected finding descriptions, 19 of 20 findings are supported
by static inspection, with one unresolved concurrency risk.
Confirmation rate: 19/20 (95%).

## What no agent found

No additional defect missed by all review agents has been independently
established at this stage.

Manual comparison identified a reporting discrepancy between the
executive summary and the individual finding count.

It also established that Google OAuth route code exists separately,
although it is not connected to the main application.

## Replies

As of 19 December 2026, I have not received a peer review of my own
project from my assigned review partner.

Consequently, no partner-provided findings are currently available
for me to accept, dispute or resolve.

I have completed and documented my review of the partner's repository.
Any subsequent feedback will be evaluated with supporting evidence,
regression tests and corresponding corrective commits where applicable.

## Verification limitations

The additional findings were assessed through source inspection.
The independent review also reported selected isolated runtime checks.
Full application execution, live database integration, browser testing
and external AI provider verification have not been independently
reproduced during this assessment.
