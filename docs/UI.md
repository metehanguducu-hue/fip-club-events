# Current UI verification ledger

Updated 28 November 2026 for the current auth, event, AI and MCP interface. Earlier screenshots in docs/screenshots belong to the laboratory interface; they are historical evidence, not automatic proof of every new state. Unchecked boxes are pending verification, not missing code by definition.

## Source and functional evidence

- [x] The page has lang="en" and title Club Events - Dashboard.
- [x] Current name/email/password, event title/description/date/location/capacity and interest inputs have explicit labels in index.html. The former claim that the interface has no form fields was outdated.
- [x] Source defines focus-visible styles and minimum 44px control heights. This is a source check, not a complete contrast or touch-target measurement.
- [x] The dashboard code provides loading, error, empty and success feedback, aria-busy states and live/status messages. Empty events text explains that no events match and offers another search or clearing filters; recommendation empty text explains that no upcoming events have places.
- [x] The automated dashboard-module tests exercise the real app.js with a minimal DOM harness. This verifies behavior/text handling, not browser rendering or assistive-technology output.
- [x] User screenshots on 28 November show the signed-in MCP panel, a token expiry and MCP access revoked. The token itself was not displayed or shared.
- [x] User screenshots show a real recommendation card with a reason for AI and Web Development Workshop. Current AI UI uses fact-backed cards and AI match reasons; it no longer relies on the old AI suggestions (not verified facts) paragraph.

## Fresh full-browser pass to record

- [ ] At 380, 768 and 1280 CSS pixels, check auth, event create/edit, cancellation confirmation, recommendation cards and expanded MCP panel for overflow/overlap.
- [ ] Use Tab/Shift+Tab/Enter/Space to sign in, complete the core action, cancel a confirmation, operate MCP controls and sign out; verify visible focus and a useful focus position after updates.
- [ ] Measure normal, muted, error, disabled and focus colors with a named contrast tool and record actual ratios. No new contrast ratio has been certified by this document.
- [ ] Verify effective 44px targets for controls and links, including summary elements and newly inserted confirmation controls.
- [ ] Recheck the events loading, empty, error and success states and capture current evidence without exposing credentials or user data.
- [ ] Recheck AI thinking, real success, fallback, empty candidates and network/error states; confirm controls recover and existing events remain usable.
- [ ] Check labels/status feedback with an actual screen reader if it is available; source attributes alone do not prove announcements.

## Design decision

Use one light theme for this course application. A second theme is not implemented. Source uses shared spacing/type/color variables; these still need to be assessed in the refreshed browser pass.

## Historical screenshots

The existing loading-state.png, empty-state.png, error-state.png, ai-thinking.png, ai-success.png, ai-error.png and registration-success.png in docs/screenshots record earlier work. Retain them, but date any replacement/current evidence and identify which application version it shows.

## University verification panel

Signed-in unverified users see the labeled university address and eight-digit code forms. The text distinguishes an emailed verification code from Google Authenticator. Student create/MCP controls stay hidden until the server confirms proof; available event buttons lead to verification. Errors use the live message area and restore controls. Successful confirmation clears the code and unlocks actions; logout clears verification UI and private input. Existing cancellations remain available. The real module is exercised in the DOM harness; a fresh rendered 380/768/1280 and keyboard pass remains required, Real university-inbox delivery/confirmation and Google re-login were subsequently verified in Codespaces.

## Past-registration matching

The labeled checkbox is initially unchecked; anonymous users cannot select it. Sign-in enables it and logout/login clears it. A nearby privacy note explains that history stays within Club Events. Changing the checkbox invalidates any pending recommendation response. Response status distinguishes applied/empty/no-match/unavailable/no-candidate history, and cards distinguish past-registration, explicit-interest and AI reasons. Text uses safe DOM nodes. The DOM harness covers these behaviors; a fresh rendered mobile/keyboard pass remains open.

## Discovery and organizer registration list

Search events, Event status and Show have explicit labels, 44px minimum controls, a responsive wrapping grid, Enter/submit and Clear filters. Loading, results count, no matches and recoverable errors use status text. Personal views reset on account changes. Changing dashboard results closes/clears any private registration list and invalidates pending results. The original dashboard module is exercised in tests for composed encoded queries, empty/error/retry, late searches, and recommendation links that clear obstructing filters.

View registrations appears only on the signed-in organizer's cards, including past/cancelled events. A separate focused panel shows names/times using text nodes, a count, Previous/Next 50, Refresh and Close. Closing returns focus to its card control (or the events heading). Logout clears rows immediately; a late response cannot restore them. Tests cover HTML-like names, pagination, empty/error/retry/loading and close/logout races. No real participant screenshot is fabricated. User must verify this patch at desktop/mobile sizes and with keyboard; local rendered-browser binaries remain unavailable.

## Clubs and local member announcements

Campus clubs has an explicit create form (verified accounts only), escaped public cards, own membership flags/counts, Join and a Leave confirmation that states event registrations are preserved. Event create/edit adds a labeled optional Club select containing only the caller’s owned clubs. A club-load error disables that select; an edit then omits affiliation rather than silently removing it. Announce to club appears on eligible owned linked event cards. The publication form names the event and uses a required, bounded message; Cancel clears the draft.

Member feeds use safe text nodes for messages/event names, current event state notes, empty/loading/error/retry, 20-row navigation, Close and focus restoration. Leaving, refreshing clubs or logout clears private feed/drafts; late feed/directory/publication responses cannot restore an obsolete account panel. Source and the actual dashboard module are covered by DOM-harness tests. User must still verify the new panels at 380/768/1280 CSS widths, keyboard/focus and contrast; no rendered-browser result is fabricated. Local browser binaries remain unavailable. Existing university proof remains attached to its original account, so do not re-verify a separate test account with the same university address to fake a member demo.

## Private attendance panel

Manage attendance appears only on owned event cards. The separate panel shows total registrations and checked-in count, safe display names, registration/check-in times, and Mark attended / Undo check-in buttons. The server supplies canMark/reason; future/cancelled/unverified-owner states stay visibly read-only. Not recorded is an unknown attendance state, not absence. Rows are text nodes, with per-person accessible action labels. Close restores focus; page/load/save states are announced. One write at a time disables row/navigation controls, while Close/logout remain available. An uncertain save clears old rows and requires Refresh before a new write. Version checks suppress late reads/writes/stale row clicks after close, event reload, account changes or logout.

Actual-module DOM tests exercise marking, correction, read-only states, totals, two pages, empty/malformed/error responses, refresh/retry, safe names, duplicate submission, stale row actions and close/logout races. These checks do not prove layout, contrast or real screen-reader behavior. Fresh rendered widths 380/768/1280 and keyboard/focus remain pending user verification for the latest UI. This patch has not yet been applied in the real Codespace.

## Azure desktop observation — 29 November 2026

User Safari screenshots on the public Azure hostname show signed-in identity, retained university proof, one owned club/member, four event cards, owned-event actions, the retained member announcement and an AI recommendation card. These observations establish those desktop flows, not a completed 380/768/1280, keyboard/contrast or assistive-technology audit. No real attendance write was demonstrated; the previously shown future panel was read-only.
