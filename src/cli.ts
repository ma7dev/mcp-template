#!/usr/bin/env node
import { parseArgs } from "node:util";
import * as fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { TokenStore } from "./token-store.js";
import { Store } from "./store.js";
import { server } from "./server.js";
import { MAX_RPC_BYTES } from "./limits.js";
const schema = z
  .object({
    version: z.literal(1),
    state: z.string().min(1),
    host: z.enum(["127.0.0.1", "0.0.0.0"]).default("127.0.0.1"),
    port: z.number().int().min(1).max(65535).default(18742),
    writes: z.boolean().default(false),
  })
  .strict();
async function main() {
  const { values: v, positionals: p } = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: "string" },
      transport: { type: "string" },
      scope: { type: "string" },
      id: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const command = p.join(" "),
    file = path.resolve(v.config ?? "config.yaml");
  if (v.help || !command) {
    console.log(
      "example-mcp init | serve [--transport http|stdio] | token create [--scope read|read-write] | token list | token revoke --id ID\nUse --config /absolute/config.yaml on every command.",
    );
    return;
  }
  if (command === "init") {
    fs.writeFileSync(
      file,
      stringify({
        version: 1,
        state: ".state",
        host: "127.0.0.1",
        port: 18742,
        writes: false,
      }),
      { flag: "wx", mode: 0o600 },
    );
    console.log("Initialized read-only config. Run token create, then serve.");
    return;
  }
  const c = schema.parse(
    parse(fs.readFileSync(file, "utf8"), { maxAliasCount: 0 }),
  );
  const state = path.resolve(path.dirname(file), c.state);
  const tokens = new TokenStore(path.join(state, "auth"));
  if (command.startsWith("token ")) {
    try {
      if (command === "token create")
        console.log(tokens.issue("Client", v.scope ?? "read", 30).token);
      else if (command === "token list")
        console.log(JSON.stringify(tokens.list()));
      else if (command === "token revoke" && v.id) {
        if (!tokens.list().some((r) => r.id === v.id))
          throw Error("Token not found");
        tokens.revoke(v.id);
        console.log("Revoked");
      } else throw Error("Unknown token command");
    } finally {
      tokens.db.close();
    }
    return;
  }
  if (command !== "serve") throw Error("Unknown command");
  const store = new Store(state, c.writes);
  if (v.transport === "stdio") {
    tokens.db.close();
    const mcp = server(
      store,
      "local-os-owner",
      c.writes ? "read-write" : "read",
    );
    await mcp.connect(new StdioServerTransport());
    return;
  }
  if (v.transport && v.transport !== "http")
    throw Error("Transport must be http or stdio");
  const http = createServer(async (req, res) => {
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : "";
    const scope = tokens.verify(token);
    if (!scope) {
      res.writeHead(401);
      res.end();
      return;
    }
    if (req.url !== "/mcp") {
      res.writeHead(404);
      res.end();
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405, { Allow: "POST" });
      res.end();
      return;
    }
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_RPC_BYTES) {
          res.writeHead(413);
          res.end();
          return;
        }
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      if (
        !body ||
        Array.isArray(body) ||
        body.jsonrpc !== "2.0" ||
        typeof body.method !== "string"
      ) {
        res.writeHead(400);
        res.end();
        return;
      }
      const fresh = tokens.verify(token);
      if (!fresh) {
        res.writeHead(401);
        res.end();
        return;
      }
      const mcp = server(
        store,
        createHash("sha256").update(token).digest("hex"),
        fresh as "read" | "read-write",
      );
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on("close", () => {
        void transport.close();
        void mcp.close();
      });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  http.requestTimeout = 30000;
  http.listen(c.port, c.host, () => console.error("MCP listening"));
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Failed");
  process.exitCode = 1;
});
