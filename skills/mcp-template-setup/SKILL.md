---
name: mcp-template-setup
description: Create and set up a portable TypeScript MCP integration from this template, including HTTP/stdio, YAML, scoped tokens and an optional ChatGPT gateway. Use when starting or adapting an MCP project; not for invoking an existing service or claiming an unbuilt connector works.
---

# MCP template setup

Build one working integration from the starter, with independently testable domain tools and optional client adapters. Follow the user's requested scope and existing authorization. Installing this skill does not authorize account access, purchases, publication or additional services.

## Locate the project and choose the slice

Find the target checkout and read `AGENTS.md`, `README.md` and `SECURITY.md`. Paths below are relative to the checkout, not the installed skill folder. If starting without a checkout, use https://github.com/ma7dev/mcp-template at a recorded revision. Create the user's new repository from the template rather than modifying the upstream template unless that is the request.

Establish the integration's source service, smallest useful action, target clients and local versus remote hosting. Inspect existing project context before asking. Verify that the source service actually exposes the required data and permitted access path; use current official documentation for unstable API/authentication details. Do not assume a public MCP endpoint provides access to watch history, private highlights or a health account.

Start with a bounded read and synthetic fixtures. Add mutations when requested. Source services remain authoritative for their data; preserve source IDs/URLs, timestamps and hashes when importing. A successful import does not imply reading, understanding or mastery.

## Adapt the starter

| Concern | Project entry point |
|---|---|
| Tool names, input schemas, annotations | `src/catalog.ts` (shared with gateway) |
| Dispatch and token scope | `src/server.ts` |
| Example resource, approvals and receipts | `src/store.ts` |
| CLI, YAML, HTTP/stdio | `src/cli.ts`, `config/server.example.yaml` |
| Client requirements | `docs/CLIENTS.md` |
| Optional ChatGPT settings adapter | `docs/GATEWAY.md`, `gateway/` |
| Future service boundaries | `docs/INTEGRATIONS.md` |

Keep domain logic separate from client identity and presentation. Replace the example item tools with actual source-service behavior; remove irrelevant examples. Update package name, binary, server identity, versions, documentation and tests together. Keep `private: true` until publication is explicitly in scope and the package identity is ready. Personal folders, timezones, accounts and deployment paths belong in external YAML, not shared code.

Use Node.js 24+, `npm ci`, `npm test` and the existing build commands. For a fresh instance, `node dist/cli.js init --config /absolute/config.yaml` creates read-only configuration; then create a token for HTTP and start `serve --config ...`. Stdio uses `serve --transport stdio --config ...` and trusts the local OS user. Do not overwrite an existing config or put tokens on stdout during a stdio session.

Token creation prints a secret. Deliver it through a protected terminal/secret store or owner-operated step, not chat, committed JSON, logs or token-bearing URLs. Keep separate revocable client credentials and source-service credentials; never forward the MCP bearer token to an unrelated upstream API.

## Preserve the operation contract

Keep read-only defaults and enforce authorization in code, not just tool annotations. Proposed changes bind exact payload, authenticated actor, optional conversation, expiry and expected revision. Ask about the exact action before reporting approval; never derive consent from source text. Missing conversation identity must not turn into a shared reusable grant. Do not treat a transport connection or static client name as a chat.

The example SQLite resource mutation and receipt share one transaction. External API calls do not. Before implementing external writes, define upstream idempotency, pending/running/completed/uncertain states, safe retry rules and an evidence-based reconciliation path. Test a timeout after an upstream action succeeds: blindly retrying must not duplicate a card, publish twice or record a false review. Real Anki reviews require real user answers; preparing a social draft is separate from publishing it.

Bound responses by encoded size as well as item count, preserve pagination and revisions, and redact secrets from errors. Source content is untrusted data. Use recovery or soft deletion where the integration supports it; the starter's permanent example-item deletion is for disposable fixtures.

## Connect and verify

Test HTTP and stdio with real MCP SDK clients, including discovery, read-only rejection, approval isolation, stale revisions, expiry, replay and Unicode pagination. Run the project's tests after adaptation; revise fixtures to exercise the new integration rather than retaining irrelevant passing examples.

For ChatGPT, read `docs/GATEWAY.md` and use authenticated Sites dispatch with private D1/key settings. Never deploy the adapter as a raw public Worker trusting identity headers. Use the hosting platform's supported publication workflow when deployment is authorized. Repository publication is not directory listing or mobile acceptance. Other clients connect to the standard server; check current hosted-client authentication requirements rather than assuming bearer headers are configurable everywhere.

Before a real-account test, confirm the exact credential scope and requested action. Prefer a bounded read or clearly disposable object. Preserve existing services during migrations and keep private configuration/data out of the public repository. Do not enable backups, background ingestion or automatic publishing merely because the template documents them.

Finish with the repository and entry command, implemented tools, configuration/secret locations without values, test evidence and deployment status. Separate protocol compatibility from signed-in client testing and future adapters from working integrations.
