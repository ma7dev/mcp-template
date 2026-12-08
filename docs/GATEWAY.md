# Optional ChatGPT gateway

The gateway adds per-user server URL and token settings to the ChatGPT app page. Other MCP clients connect directly to the backend.

1. Create an authenticated Sites MCP project with D1 binding `DB`.
2. Apply `gateway/schema.sql` using the hosting platform's migration mechanism.
3. Configure `GATEWAY_ORIGIN` and a random secret `GATEWAY_TOKEN_KEY` through private hosting settings.
4. Build `npm run build:gateway`; deploy `dist/gateway/index.js` as the project's Worker entry at `dist/server/index.js` using the Sites source/version deployment workflow.
5. Configure the plugin's server URL and token, then run `connection.test`.

The code trusts `oai-authenticated-user-id` **only because Sites authenticates dispatch**. Never expose it as a raw Worker route that accepts caller-supplied identity headers. A different host must supply an equivalent verified identity boundary first. No Site IDs, accounts, keys or domains are embedded in the starter.

Stored tokens are encrypted and bound to user plus destination. Changing the URL clears the old token. URLs are public HTTPS `/mcp` endpoints; redirects/private addresses are rejected and payloads are bounded. Add network-level egress restrictions in production. Gateway operators can decrypt credentials and see requested data.

Repository publication does not list an app in the ChatGPT directory. Provisioning, directory review and web/mobile acceptance are separate. The starter has no production deployment.

MCP endpoints may use a service path such as `https://tools.example.com/anki` or `/obsidian`, including nested segments. HTTPS, public DNS, no redirects and destination-bound encrypted tokens remain required. A reverse proxy must map the exact configured path to the backend `/mcp`. No personal hostname is embedded.
