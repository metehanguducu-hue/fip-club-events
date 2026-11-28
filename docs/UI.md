# Current UI verification ledger

Updated 28 November 2026 for the current auth, event, AI and MCP interface. Earlier screenshots in docs/screenshots belong to the laboratory interface; they are historical evidence, not automatic proof of every new state. Unchecked boxes are pending verification, not missing code by definition.

## Source and functional evidence

- [x] The page has lang="en" and title Club Events - Dashboard.
- [x] Current name/email/password, event title/description/date/location/capacity and interest inputs have explicit labels in index.html. The former claim that the interface has no form fields was outdated.
- [x] Source defines focus-visible styles and minimum 44px control heights. This is a source check, not a complete contrast or touch-target measurement.
- [x] The dashboard code provides loading, error, empty and success feedback, aria-busy states and live/status messages. Empty events text is No events found.; recommendation empty text explains that no upcoming events have places.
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
