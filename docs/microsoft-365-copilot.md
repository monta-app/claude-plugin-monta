# Monta in Microsoft 365 Copilot: setup guide for IT admins

`plugins/monta-m365-copilot` is a Microsoft 365 Copilot [declarative agent](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/overview-declarative-agent) called **Monta**. Your staff ask it why a charge point is failing, from Copilot in Teams, Outlook or the Microsoft 365 Copilot app. It reads the charge point's recent charges, asks Monta AI once, and sums up the answer. It only reads: it never stops, restarts or unlocks anything.

Its action is Monta's hosted MCP server (`https://partner-api-mcp.monta.app/mcp`), limited to the six read tools it needs. Its instructions are generated from the same `monta-charger-troubleshooting` skill as the Claude plugin and the Gemini CLI extension.

## Who acts in Monta

Copilot sends every call to Monta with the Monta API credential the person signed in with. Monta's records show that credential, not the person.

- If you give everyone the same credential, **everyone using the agent acts with that one credential's rights**, and Monta can't tell them apart. That is acceptable while the agent only reads.
- To tell people apart, create one credential per person or team in Monta Hub instead.

Never paste a credential into the app package or a chat. People type it only into Monta's own sign-in page.

## Prerequisites

In Microsoft 365:

- Microsoft 365 Copilot licences for the people who will use the agent.
- A Teams administrator (or Global Administrator) to upload the app, and custom app upload allowed for your organisation ([Microsoft: manage custom app policies](https://learn.microsoft.com/en-us/microsoftteams/upload-custom-apps)).
- Access to the [Teams developer portal](https://dev.teams.microsoft.com) to register the sign-in.
- Node.js 22 or later on the computer you package from.

In Monta:

- A Monta API credential (Client ID and Client Secret), created in Monta Hub, for the **whole operator**, not restricted to teams.
- The `ai-diagnostics` scope **granted by name** on that credential. `all` and `all:read` don't include it. It also needs read access to charge points and charges.
- AI diagnostics enabled for your operator. Monta enables it on request: ask your Monta contact. Until then every question returns an error.

Each credential may ask Monta AI 10 questions per 10 minutes. With one shared credential, that limit is shared by everyone.

## 1. Register the Monta sign-in in the Teams developer portal

Copilot signs people in to Monta with OAuth 2.0 and PKCE; Microsoft doesn't let an agent's MCP action use an API key directly ([Microsoft: authentication for MCP plugins](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/plugin-authentication)).

In the [Teams developer portal](https://dev.teams.microsoft.com), open **Tools → OAuth client registration → New OAuth client registration** and fill in ([Microsoft: configure OAuth 2.0](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/plugin-authentication-oauth)):

| Field | Value |
| --- | --- |
| Registration name | `Monta` |
| Base URL | `https://partner-api-mcp.monta.app/mcp` |
| Restrict usage by org | **My organization** |
| Restrict usage by app | **Any Teams app** (Microsoft warns that binding it to one app makes every tool call fail with 404) |
| Client ID | `microsoft-365-copilot` |
| Client secret | Any random value, such as a new GUID. Monta's sign-in uses PKCE and doesn't check it; it is not your Monta credential. |
| Authorization endpoint | `https://partner-api-mcp.monta.app/oauth/authorize` |
| Token endpoint | `https://partner-api-mcp.monta.app/oauth/token` |
| Refresh endpoint | `https://partner-api-mcp.monta.app/oauth/token` |
| Scope | Leave empty |
| Enable PKCE | On |

Save, then copy the **OAuth client registration ID** it shows.

## 2. Build the app package

```bash
git clone https://github.com/monta-app/claude-plugin-monta
cd claude-plugin-monta
node scripts/package-m365-agent.mjs <OAuth client registration ID> monta-m365-copilot.zip
```

This zips `plugins/monta-m365-copilot/appPackage` with your registration ID in place of the `MONTA_OAUTH_REGISTRATION_ID` placeholder. The ID isn't a secret, but it belongs to your tenant, so don't commit it.

## 3. Deploy it to your organisation

1. In the [Teams admin center](https://admin.teams.microsoft.com), open **Teams apps → Manage apps → Upload new app** and upload `monta-m365-copilot.zip`. An admin upload is available to the organisation without further approval ([Microsoft: upload custom apps](https://learn.microsoft.com/en-us/microsoftteams/upload-custom-apps)).
2. In the [Microsoft 365 admin center](https://admin.microsoft.com), under **Agents**, check the Monta agent is available and assign it to the users or groups who should have it ([Microsoft: manage agents](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/manage-copilot-agents-integrated-apps)). Start with a small group.

To update the agent later, pull this repository, run step 2 again with the same registration ID, and upload the new package over the old one: it keeps the same app ID.

## 4. First use

A user opens Copilot (Teams, Outlook or https://m365.cloud.microsoft/chat), picks **Monta** under Agents, and asks, for example, "Why is charge point 4821 failing?".

The first time, Copilot asks them to **Sign in to Monta**. A Monta page opens: they enter the Client ID and Client Secret you gave them, and the page sends them back to Copilot. Copilot keeps them signed in and refreshes the sign-in itself; if it goes unused for 30 days, Copilot asks them to sign in again. Copilot also asks once before it sends data to Monta.

## Copilot Studio instead

This repository packages only the declarative agent. You can build a Monta agent by hand in Copilot Studio instead, but its browser sign-in won't work: Monta's MCP server only accepts sign-in from hosts whose sign-in address the vendor documents, and Copilot Studio's isn't one of them. Connect it with an API key instead ([Microsoft: connect an existing MCP server](https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-add-existing-server-to-agent)):

- Server URL `https://partner-api-mcp.monta.app/mcp`, authentication **API key**, type **Header**, header name `X-Monta-Auth`.
- The key is `<Client ID>:<Client Secret>` of the Monta credential.
- To have every user act with your one credential, set the tool's **Authentication** to **Maker-provided** ([Microsoft: tool authentication](https://learn.microsoft.com/en-us/microsoft-copilot-studio/advanced-plugin-actions)). Everyone then acts with that credential's rights, as above.
- Paste the instructions from `plugins/monta-m365-copilot/appPackage/declarativeAgent.json` into the agent's instructions, and add only the six tools that file's `ai-plugin.json` lists.

## Troubleshooting

- **The sign-in page says "Invalid redirect_uri"**: Monta's MCP server doesn't accept Microsoft's sign-in address yet. Ask your Monta contact.
- **"AI diagnostics is not enabled" or 403**: the credential lacks the `ai-diagnostics` scope, is restricted to teams, or your operator isn't enabled yet.
- **Too many questions (429)**: the credential asked 10 questions in the last 10 minutes; the agent says when to try again.
- **Every tool call fails with 404**: the OAuth registration is bound to one app; set **Restrict usage by app** to **Any Teams app**.
