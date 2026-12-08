# MCP template

A small TypeScript starter for self-hosted tools that work over standard MCP, with an optional ChatGPT plugin gateway. It includes a runnable example, not six unfinished service integrations.

```mermaid
flowchart LR
 C["Desktop / CLI MCP client"] --> S["MCP server: HTTP or stdio"]
 W["ChatGPT web / mobile"] --> G["Optional authenticated gateway"]
 G --> S
 S --> D["Domain tools and private SQLite state"]
```

## Run locally

Requires Node.js 24. Use GitHub's **Use this template** button, then:

```sh
npm ci
npm test
npm run build
node dist/cli.js init
node dist/cli.js token create
node dist/cli.js serve
```

The default is read-only on localhost:18742. The token is shown once; never paste it into chat, a URL, or Git. Put HTTPS in front of `/mcp` for remote use. Set `writes: true` in your private YAML to try the synthetic item example. Every mutation requires an exact-operation approval and revision check. `token list` and `token revoke --id ID` manage credentials.

For local clients, launch `node /absolute/path/dist/cli.js serve --transport stdio --config /absolute/config.yaml`. Stdout contains protocol messages only. Local stdio trusts the operating-system user; remote HTTP requires a token. Use a distinct token per client.

## Adapt it

| File | Responsibility |
|---|---|
| `src/catalog.ts` | Shared tool schemas and annotations; used by server and gateway |
| `src/server.ts` | Domain tool dispatch and scope checks |
| `src/store.ts` | Example SQLite resource, approvals, audit and retry receipts |
| `src/cli.ts` | YAML startup, HTTP/stdio and token commands |
| `gateway/` | Optional Sites adapter with per-user URL/token settings |

Replace the example item tools with one concrete integration. Rename package/binary/server identity before publishing; `private: true` prevents accidentally publishing the untouched starter. Keep personal paths, policy, accounts and secrets outside this repository. Add real integration tests before claiming a service works.

The example resource and its operation receipt share a SQLite transaction. External APIs cannot share that transaction: adapters must implement upstream idempotency, an uncertain state and reconciliation before automatic retries. Do not copy the SQLite-only transaction assumption into an Anki, social-posting or wearable adapter.

[Client compatibility](docs/CLIENTS.md) · [ChatGPT gateway](docs/GATEWAY.md) · [Security](SECURITY.md) · [Integration roadmap](docs/INTEGRATIONS.md) · [Changelog](CHANGELOG.md)

Derived from [Obsidian MCP](https://github.com/ma7dev/obsidian-mcp). MIT licensed. Independent project; not endorsed by AI or source-service providers.

## AI-assisted setup

Use [`mcp-template-setup`](skills/mcp-template-setup/SKILL.md) when asking an agent to build or configure an integration from this starter. For example: “Read `skills/mcp-template-setup/SKILL.md` and adapt this checkout into a read-only MCP for my service.” Install the skill folder using your client's documented folder-based skill mechanism, or ask the agent to read it directly. Keep this checkout available for referenced docs. No client skill or account connection is installed automatically.
