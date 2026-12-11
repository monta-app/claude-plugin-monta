# Monta

[Monta](https://monta.com) is the operating platform for EV charging. This plugin connects Claude to the [Monta API](https://developer.monta.com) through Monta's hosted MCP server, so operators, fleet managers, and integrators can inspect and manage their charging infrastructure in plain language: sites, charge points, charging sessions, reports, teams, pricing, wallets, and webhooks.

The plugin bundles:

- A remote MCP connector to `https://partner-api-mcp.monta.app/mcp`, which exposes one tool per Monta API endpoint and only the tools your credentials allow.
- Skills that teach Claude the Monta domain model, API conventions, and operator workflows.
- Slash commands for the most common first tasks.

The same marketplace also ships [`monta-public-api`](#monta-public-api-plugin), a separate plugin for the Monta Public API.

## Prerequisites

- A Monta API credential (Client ID and Client Secret). Create one in [Monta Hub](https://hub.monta.app) under **Account settings → Integrations → API** (or **Applications → Create app → Custom**). See [Access and set up API keys in Monta Hub](https://monta.com/help/en_US/monta-hub-account-settings/access-and-set-up-api-keys-in-monta-hub). Monta API access requires an agreement with Monta; see [Getting started](https://developer.monta.com/docs/getting-started).
- Claude Code, Claude Desktop, Cowork, or claude.ai with plugin support.

For reporting and investigation, a credential with `all:read` is enough and is the safer choice.

## Install

Once the plugin is listed in the Claude plugin directory:

```
/plugin install monta@claude-plugins-official
```

Until then, install it from this repository as a marketplace:

```
/plugin marketplace add monta-app/claude-plugin-monta
/plugin install monta@monta-plugins
```

Or from a local checkout:

```
/plugin marketplace add ./claude-plugin-monta
/plugin install monta@monta-plugins
```

For development, `claude --plugin-dir ./claude-plugin-monta` loads it without installing.

## Setup

Run `/monta:setup` and follow the steps, or:

1. In Claude Code, run `/mcp`, pick `monta-api`, and choose **Authenticate**. A sign-in page from `partner-api-mcp.monta.app` asks for your Client ID and Client Secret. They are forwarded to the Monta API and are not stored by the MCP server.
2. Ask Claude "who am I in Monta?" Claude calls the consumer endpoint and reports your operator, team restrictions, scopes, and rate limit.

Headless or shared setups can skip the browser flow and pass credentials from environment variables instead. Run this in your own terminal:

```bash
export MONTA_CLIENT_ID=...    # never commit these
export MONTA_CLIENT_SECRET=...
claude mcp add --transport http --scope user monta-api https://partner-api-mcp.monta.app/mcp \
  --header "X-Monta-Auth: ${MONTA_CLIENT_ID}:${MONTA_CLIENT_SECRET}"
```

## Commands

| Command | What it does |
|---|---|
| `/monta:setup` | Connects and verifies the Monta MCP server, explains credentials and scopes, and diagnoses 401/403 problems |
| `/monta:help` | Shows what the plugin can do, grouped by area, with example prompts |
| `/monta:sites [team or name]` | Lists sites with charge point counts and availability |
| `/monta:charge-points [site] [state]` | Lists charge points with state, connectors, and last-connected time |
| `/monta:charge-point <id or serial> [period]` | Deep dive on one charger: status, recent charges, statistics, and logs |
| `/monta:charges [period] [filter]` | Recent charging sessions with kWh, revenue, and failure summary |
| `/monta:charger-report [team or charge points] [period]` | Sessions and kWh per charge point for a period |
| `/monta:diagnose <charge point or question>` | Asks Monta AI why a charge point is failing, from its recent failed and zero-energy charges |
| `/monta:teams [operator or name]` | Teams with type, currency, frozen state, and site counts |
| `/monta:wallet [team] [period]` | Wallet balances and recent wallet transactions for a team |
| `/monta:webhooks [status]` | Webhook configuration and recent deliveries, including failures |

Everything else the Monta API offers (members, price groups, tariffs, tokens, vehicles, OCPP configuration, audit log, CDRs, and all write operations) is available in plain language; `/monta:help` lists the areas.

## Skills

| Skill | What it does |
|---|---|
| `setup` | Guided connection, credential, and troubleshooting flow |
| `monta-api` | Domain model, auth and scopes, pagination, dates, rate limits, and the read-only / mutating / destructive classification of every tool group |
| `monta-charging-operations` | Operator workflows: failed or stuck charges, offline chargers, site utilisation, charge-to-wallet reconciliation, onboarding a site or charge point |
| `monta-charger-troubleshooting` | Asks Monta AI once about a failing charge point, with its recent failed and zero-energy charges, and sums up the findings |

## Monta AI

`/monta:diagnose` and the `monta-charger-troubleshooting` skill ask Monta AI about a charge point through the MCP server's `ask_monta_ai` tool (and `get_monta_ai_answer` when the answer takes longer than about 2 minutes). Monta AI is available to every operator; the credential needs two things:

- The credential has the `ai-diagnostics` scope, **granted by name**. `all` and `all:read` do not include it, so a credential with only those does not see the tool.
- The credential is for the whole operator, not restricted to teams.

Each credential may ask 60 questions per hour; checking for an answer does not count. The skill asks once per charge point, never once per charge.

## Use it outside Claude

The skill is written once, in `skills/monta-charger-troubleshooting/SKILL.md`, and is portable: it follows the [Agent Skills](https://agentskills.io) format and names the MCP tools without any client's prefix.

### Gemini CLI

`plugins/monta-gemini` is a [Gemini CLI extension](https://github.com/google-gemini/gemini-cli/blob/main/docs/extensions/reference.md) built from that skill and from `commands/diagnose.md`: the same Monta MCP server, the skill as its `GEMINI.md` context, and a `/diagnose` command. Install it with:

```bash
git clone https://github.com/monta-app/claude-plugin-monta
gemini extensions install ./claude-plugin-monta/plugins/monta-gemini
```

Gemini CLI asks for your Monta Client ID and Client Secret during install and keeps the secret in the system keychain (`gemini extensions config monta-gemini` changes them later). They are sent to the MCP server in the `X-Monta-Auth` header. Then ask "why is charge point 4821 failing?" or run `/diagnose 4821`.

Do not edit `plugins/monta-gemini` by hand: run `node scripts/build-gemini-extension.mjs` after changing the skill or the command. CI fails when the extension is out of step with them.

### VS Code with GitHub Copilot

Add the server to your Copilot MCP configuration, `~/.copilot/mcp-config.json` for yourself or `.mcp.json` at a workspace root ([VS Code's MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)), with the credential read from your environment:

```json
{
  "mcpServers": {
    "monta-api": {
      "type": "http",
      "url": "https://partner-api-mcp.monta.app/mcp",
      "headers": {
        "X-Monta-Auth": "${MONTA_CLIENT_ID}:${MONTA_CLIENT_SECRET}"
      }
    }
  }
}
```

Set `MONTA_CLIENT_ID` and `MONTA_CLIENT_SECRET` in the environment VS Code starts from, and never write the values into the file. To use the skill too, copy `skills/monta-charger-troubleshooting` into `~/.copilot/skills/` (or `.github/skills/` in a repository); VS Code loads [Agent Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills) from there.

### Microsoft 365 Copilot

`plugins/monta-m365-copilot` is a Microsoft 365 Copilot [declarative agent](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/overview-declarative-agent) an IT admin deploys to their organisation, so staff ask about their charge points from Copilot in Teams or Outlook. Its action is the Monta MCP server, limited to the read tools the skill uses, and its instructions are the skill, adapted for Copilot. The admin downloads the app package, [`monta-m365-copilot.zip`](https://github.com/monta-app/claude-plugin-monta/releases/latest/download/monta-m365-copilot.zip) from the latest release, registers Monta's sign-in in the Teams developer portal, puts that registration's ID in the package and uploads it: see [the setup guide](docs/microsoft-365-copilot.md). With Node.js, `node scripts/package-m365-agent.mjs <registration ID>` builds the same package from a clone. Everyone who signs in with the same Monta credential acts with that credential's rights.

Do not edit `plugins/monta-m365-copilot/appPackage` by hand: run `node scripts/build-m365-agent.mjs` after changing the skill. CI fails when the agent is out of step with it or its manifests fail Microsoft's schemas.

## Monta Public API plugin

`monta-public-api` teaches Claude the [Monta Public API](https://docs.public-api.monta.com) (`https://public-api.monta.com/api/v1`), so it can write and run code against it: charging stations, starting and stopping charges, charges and their kWh consumption, wallet transactions, and AFIR and open data locations.

It contains one skill, `monta-public-api`, with generated references, and nothing else: no MCP server and no commands. Claude calls the API over HTTP with the client ID and client secret of an application you create in [Monta Hub](https://hub.monta.app/profile/applications), exchanged for an access token and refresh token. The skill never asks you to paste them into the chat.

Install it from this repository as a marketplace:

```
/plugin marketplace add monta-app/claude-plugin-monta
/plugin install monta-public-api@monta-plugins
```

To update it later, run this in your own terminal:

```
claude plugin update monta-public-api@monta-plugins
```

## References are generated

`scripts/generate-references.mjs` generates the references the `monta-api` and `monta-public-api` skills read from the public OpenAPI specs.

The `monta-api` skill's references come from the Monta API specs (`https://partner-api.monta.com/swagger/monta-partner-api-v1.yml` and `-v2.yml`):

- `skills/monta-api/references/endpoints.md`: index of the v1 tags, each linking `endpoints/v1/<tag>.md` with the operations, MCP tool names, safety classes, and docs links
- `skills/monta-api/references/endpoints-v2.md`: the same for v2 (`endpoints/v2/<tag>.md`), which is HTTP only (the hosted MCP server serves v1)
- `skills/monta-api/references/deprecated.md`: deprecated operations with the spec's deprecation note
- `skills/monta-api/references/schemas.md`: component schemas with their required fields

The `monta-public-api` skill's references come from the Monta Public API spec (`https://public-api.monta.com/swagger/monta-public-api-2023-09-14.yml`), in `plugins/monta-public-api/skills/monta-public-api/references/`: `endpoints.md` indexes the tags, each linking `endpoints/<tag>.md` with the operations, safety classes, and docs links, next to `deprecated.md` and `schemas.md`. All of it is HTTP only.

Each docs link is the page the docs site lists for that method and path in its endpoint index (`/openapi/monta-partner-api-v1-endpoints.txt`, `-v2-endpoints.txt` and `/openapi/monta-public-api-endpoints.txt`); an operation the index does not list yet (the docs site lists it after its next deploy) gets an empty docs cell. The indexes are read from `developer.monta.com` and `docs.public-api.monta.com`. To read them from another docs site, such as staging, set `PARTNER_DOCS_INDEX_ORIGIN` or `PUBLIC_DOCS_INDEX_ORIGIN` to its origin; the links still point at the production sites. Until the production sites serve the indexes (after the docs portal cutover), local runs need both variables set to the staging sites, as the regenerate workflow does.

Do not edit them by hand. Run `npm ci` once, then `npm run generate` to regenerate both and `npm test` to test the generator. Every 6 hours they are regenerated automatically and land as one pull request from github-actions[bot] that a human reviews before merging; each plugin whose references changed gets a patch version bump and a changelog entry. `skills/monta-api/references/conventions.md` stays hand-written.

## Example prompts

> "Which of our chargers are offline right now, and since when?"
>
> "Show me yesterday's charges at the Nørreport site and flag anything that failed."
>
> "Why did charge 8812345 stop after 2 kWh? Check the charge point logs."
>
> "Charger report for team 42 for August, sorted by kWh."
>
> "Reconcile last week's completed charges for team 42 against wallet transactions."
>
> "What webhook events are we subscribed to, and did any deliveries fail today?"

## Security and safety

- **Credentials never live in this repository or in prompts.** Use the sign-in page or environment variables. Do not paste a Client Secret into a chat.
- **The hosted server talks to production.** There is no sandbox behind `partner-api-mcp.monta.app`. Anything Claude changes affects real chargers, drivers, and money.
- **Reads run freely; writes are confirmed.** The skills instruct Claude to confirm every mutating call and to restate the exact target before destructive ones (delete anything, stop or restart a charge, reboot or unlock a charge point, write OCPP configuration or charging profiles, freeze a team, post a wallet adjustment).
- **Scopes limit blast radius.** The MCP server only exposes tools your credential can call. Prefer a read-only credential unless you need writes.
- **Rate limits.** Default 1000 requests per 600 seconds per credential. Claude uses filters and large page sizes to stay within it.
- **The Monta Public API has no sandbox either.** The `monta-public-api` skill starts with reads and confirms before every start or stop of a charge.

## Documentation and support

- [Monta API documentation](https://developer.monta.com)
- [Monta Public API documentation](https://docs.public-api.monta.com)
- [Hosted MCP server documentation](https://partner-api-mcp.monta.app/docs)
- [Monta Hub](https://hub.monta.app)
- Monta API support: partners@monta.com or the [contact form](https://www.monta.com/uk/contact)
- Issues with this plugin: open an issue in this repository

## License

[MIT](LICENSE)
