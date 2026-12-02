---
name: setup
description: Connect Claude to the Monta API and verify the connection. Use when the user installs the Monta plugin, runs /monta:setup, asks how to get Monta API credentials, or when Monta tools are missing, return 401 or 403, or the connection looks broken.
---

# Monta setup

Get the user connected to the hosted Monta MCP server, verify it works, and route them to a first task. Do not explain the MCP protocol. Never ask the user to paste a Client Secret into the chat.

## Step 1: Diagnose the current state

Check which Monta tools are available. Their names contain `monta-api` and end with the operation ID, for example `get-current-consumer`. The server exposes several hundred tools, so clients usually defer them: if a tool is not in your visible list, search for it by operation ID before deciding it is missing.

| What you see | Branch |
|---|---|
| Monta tools available and `get-current-consumer` succeeds | **Connected** |
| Monta tools listed but calls fail with 401 | **Bad or missing credentials** |
| Monta tools listed but calls fail with 403 | **Missing scope or team restriction** |
| No Monta tools at all | **Not connected** |

## Branch: Not connected

The plugin ships a remote MCP server at `https://partner-api-mcp.monta.app/mcp`. It needs Monta API credentials (a Client ID and a Client Secret).

1. If the user does not have credentials yet, send them to get some:
   - Sign in to [Monta Hub](https://hub.monta.app) as an operator admin.
   - Go to **Account settings → Integrations → API** (newer accounts: **Applications → Create app → Custom**), create an API credential, choose its scopes, and copy the Client ID and Client Secret. The secret is shown once.
   - Help article: [Access and set up API keys in Monta Hub](https://monta.com/help/en_US/monta-hub-account-settings/access-and-set-up-api-keys-in-monta-hub). Monta API access requires a commercial agreement with Monta; see [Getting started](https://developer.monta.com/docs/getting-started).
   - For read-only work, recommend a credential with `all:read`. Only grant `write` or `delete` scopes when the user actually needs to change things.
   - To ask Monta AI (`ask_monta_ai`, `/monta:diagnose`), the credential also needs the `ai-diagnostics` scope, granted by name: `all` and `all:read` do not include it. The credential must not be restricted to teams, and AI diagnostics must be enabled for the operator, which Monta does on request (ask your Monta contact).
2. Connect. Pick the path that matches the client:
   - **Claude Code:** run `/mcp`, select `monta-api`, and choose **Authenticate**. A browser page from `partner-api-mcp.monta.app` asks for the Monta Client ID and Client Secret. Credentials are sent to the MCP server only; it forwards them to the Monta API and does not store them.
   - **Claude Code, headless or shared config:** instead of the browser flow, set `MONTA_CLIENT_ID` and `MONTA_CLIENT_SECRET` in the environment and add the server with a header. Tell the user to run this in their own terminal (not through Claude):

     ```bash
     claude mcp add --transport http --scope user monta-api https://partner-api-mcp.monta.app/mcp \
       --header "X-Monta-Auth: ${MONTA_CLIENT_ID}:${MONTA_CLIENT_SECRET}"
     ```
   - **Claude Desktop or Cowork:** open **Customize → Plugins → Monta → Connectors** and click **Connect** next to `monta-api`. An "Add custom connector" dialog appears with the settings already detected (Authentication: Sign in now; OAuth client: Register automatically; no request headers). Keep those defaults and confirm at the bottom of the dialog. The browser then shows Monta's sign-in page for the Client ID and Client Secret, followed by a "Connected" page. The Connectors panel can keep saying "Not connected" for a while afterwards; the tools work regardless, so just start a chat. If an older `monta-partner-api` connector is still listed under Customize → Connectors, remove it so tool search does not see two copies of every tool.
3. Ask the user to say "done", then re-run Step 1. In Claude Code, `/reload-plugins` or `/mcp` refreshes the connection.

## Branch: Bad or missing credentials (401)

- The Client ID or Client Secret is wrong, revoked, or was never entered. Ask the user to re-authenticate (`/mcp` → `monta-api` → **Authenticate**, or `claude mcp remove monta-api` and re-add it with corrected environment variables).
- The Monta API error `CONSUMER_NOT_FOUND` means the credential pair does not exist in this environment. Sandbox credentials do not work against production and vice versa. The hosted MCP server always talks to **production**.
- `INVALID_ACCESS_TOKEN` means an expired bearer token was configured directly. Tokens expire after one hour; use Client ID and Secret instead so the server can refresh.

## Branch: Missing scope or team restriction (403)

- Each credential has scopes such as `charge-points:read` or `all:delete`. The MCP server hides tools the credential cannot call, so a "missing tool" is usually a missing scope, not a bug. Read `scopes` from `get-current-consumer`.
- A credential can be restricted to specific teams (`teamIds` on `get-current-consumer`). Resources outside those teams return 403 or 404.
- Monta AI (`ask_monta_ai`, `get_monta_ai_answer`) needs three things, and a 403 from it means one is missing:
  - the `ai-diagnostics` scope, granted by name on the credential. `all` does not include it, so a credential with only `all` or `all:read` does not see the tool.
  - a credential for the whole operator: team-restricted credentials get 403.
  - AI diagnostics enabled for the operator. Monta enables it on request; until then every question returns 403 even with the scope. Ask your Monta contact.
- Fix in Monta Hub by editing the credential's scopes or team restriction, then re-authenticate.

## Branch: Connected

1. Call `get-current-consumer`. Report `name`, `operatorId`, `teamIds` (empty means all teams of the operator), `scopes`, and `rateLimit` per `rateLimitIntervalInSeconds`.
2. Say clearly which environment this is. The hosted server targets **production**; anything the user changes affects real chargers and real money.
3. Run one read to prove it: `get-teams` with `perPage: 5`, then `get-sites` with `perPage: 5`. Summarise counts and names.
4. Say whether Monta AI is available: `ask_monta_ai` is listed only when `scopes` includes `ai-diagnostics:read`. If it is missing, say the scope must be granted by name (see the 403 branch).
5. Offer next steps: `/monta:help` for an overview, or `/monta:sites`, `/monta:charge-points`, `/monta:charges`, `/monta:charger-report`, `/monta:diagnose`, `/monta:teams`, `/monta:wallet`, `/monta:webhooks`.

## Rate limits and other common failures

- **429**: the credential's quota (default 1000 requests per 600 seconds) is used up. Wait for `RateLimit-ResetsIn` seconds, then retry with smaller page sizes and date filters.
- **429 `AI_DIAGNOSTICS_RATE_LIMITED`**: Monta AI takes 10 questions per 10 minutes per credential. Wait the time the error gives; checking an answer with `get_monta_ai_answer` does not count.
- **404 on a known ID**: the resource belongs to another operator or a team outside the credential's restriction, or was deleted. Confirm with the list endpoint before retrying.
- **Tool count looks small**: the credential has read-only scopes. That is fine for reporting; say so rather than treating it as an error.

## Tone

Short and practical. One step at a time. Never print or echo a secret, even if the user pastes one.
