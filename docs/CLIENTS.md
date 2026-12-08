# Client compatibility

Use standard MCP for tools; keep client-specific settings and user interface in adapters.

| Environment | Route | Status |
|---|---|---|
| Claude Code | HTTP bearer headers or stdio | Real SDK integration tests; no logged-in Claude acceptance claim |
| Claude Desktop | stdio | Real SDK integration tests; desktop UI not exercised |
| Gemini CLI | `httpUrl` + headers or stdio | Real SDK integration tests; CLI not exercised |
| ChatGPT web/mobile | Optional authenticated Sites gateway | Adapter settings/security tested locally; publish and test your own app |
| Hosted Claude/Gemini | Product-specific remote connector/auth | Not promised by protocol compatibility; OAuth or product access may be needed |

Use each client's private configuration and credential mechanism. Claude Code HTTP entries use `type: http`, `url`, and `headers`; Gemini CLI uses `httpUrl` and `headers`. For stdio, configure `command: node` and args pointing to `dist/cli.js serve --transport stdio --config /absolute/config.yaml`.

The optional `_meta["dev.ma7.mcp/conversation"]` extension namespaces exact approvals by conversation. Existing `openai/session` metadata is accepted. Without metadata, approvals are bound to the authenticated client and exact operation, with no reusable grants. A connection/process is never assumed to be a chat. The host reports user consent; it is not a signed human attestation.

Sources: [Claude Code](https://code.claude.com/docs/en/mcp), [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/).
