# Club Events MCP server

Start from the repository root: `npm run mcp`. The existing lecture tools remain available, and the three project tools use the same services and database as the website. Optional `.env` values are loaded without overriding environment variables. Clean startup runs numbered migrations.

## Project authentication

1. Sign in on the website. Open **MCP access** and choose **Create MCP access token**.
2. Use **Copy token** and pass it as the `token` argument to a project tool. Keep it private; do not commit it or include it in screenshots/logs.
3. Tokens expire after 15 minutes. Creating a new token replaces the current session token. Revoke access or sign out to invalidate it immediately.
4. The HTTP issuer accepts only the authenticated session user. MCP resolves the account from the token hash. An optional userId must match; knowing an ID never grants permission.

| Tool | Arguments | Access |
| --- | --- | --- |
| find_lecture | number | No project token needed |
| list_lectures | none | No project token needed |
| list_club_events | token | Upcoming active events with the token owner's registration state |
| register_event | token, eventId; optional matching userId | Token owner's registration, shared capacity/duplicate checks |
| recommend_events | token; optional userContext.interests and matching userId | Shared grounded recommendations/fallback |

The HTTP endpoint `POST /auth/mcp-token` returns `{token, expiresAt}` with no-store caching. `POST /auth/mcp-token/revoke` revokes tokens of that web session. These endpoints are used by the collapsed account panel. Raw tokens are not stored; table mcp_tokens contains only hashes and expiration/session metadata.

## Verification

- `npm test` includes real MCP subprocess authorization and service/API token tests. All model tests use fakes.
- `node mcp-server/check.mjs -- node mcp-server/server.cjs` runs the original 12 protocol checks. It does not replace project authorization tests.
- `npm run coverage` runs the 100% service gate and the 80% overall src JavaScript gate.

Normal Google/password sign-in remains available. Existing users, events and registrations are preserved by the additive migration.

## Optional private history matching

The existing recommend_events tool accepts userContext.useHistory (boolean). When true, the validated token owner supplies the account; userContext.userId/history or any other supplied account ID cannot select a different history. No tool was added/renamed. The same recommendation service used by HTTP loads up to 20 valid past registrations locally after the model/fallback. History never enters Gemini input. Results can include history.status and match_source to distinguish local matches from model choices. Omitting/setting useHistory=false preserves the existing result shape.
