import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../dist/gateway/index.js";
const origin = "https://plugin.example.com",
  token = "mcp_" + "a".repeat(43),
  endpoint = "https://notes.example.com/mcp";
function fixture() {
  const rows = new Map();
  const env = {
    GATEWAY_TOKEN_KEY: "synthetic-test-key-only",
    GATEWAY_ORIGIN: origin,
    DB: {
      prepare(sql) {
        let vals;
        return {
          bind(...v) {
            vals = v;
            return this;
          },
          async first() {
            return rows.get(vals[0]) ?? null;
          },
          async run() {
            rows.set(vals[0], { server_url: vals[1], token_cipher: vals[2] });
          },
        };
      },
    },
  };
  const call = async (name, args = {}, user = "owner", fetcher) => {
    const r = await handle(
      new Request(origin + "/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(user ? { "oai-authenticated-user-id": user } : {}),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      }),
      env,
      fetcher,
    );
    return (await r.json()).result;
  };
  return { env, rows, call };
}
const dns = { Status: 0, Answer: [{ type: 1, data: "8.8.8.8" }] };
test("Settings encrypt tokens, never return them, and isolate users", async () => {
  const { call, rows } = fixture();
  assert.equal((await call("settings.read", {}, "")).isError, true);
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  const row = rows.get("owner");
  assert.ok(row.token_cipher);
  assert.ok(!row.token_cipher.includes(token));
  const read = await call("settings.read");
  assert.equal(read.structuredContent.values.server_token, "");
  assert.deepEqual(JSON.parse(read.content[0].text), read.structuredContent);
  assert.equal(
    (await call("settings.read", {}, "other")).structuredContent.values
      .server_url,
    "",
  );
  assert.equal((await call("connection.test", {}, "other")).isError, true);
  const old = row.token_cipher;
  await call("settings.update", { set: { server_token: "" } });
  assert.equal(rows.get("owner").token_cipher, old);
  await call("settings.update", {
    set: { server_url: "https://different.example.com/mcp" },
  });
  assert.equal(rows.get("owner").token_cipher, "");
  assert.equal((await call("connection.test")).isError, true);
});
test("Token is forwarded only to its bound public URL", async () => {
  const { call } = fixture();
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  let count = 0;
  const fetcher = async (url, options) => {
    if (String(url).startsWith("https://cloudflare-dns.com/"))
      return Response.json(dns);
    count++;
    assert.equal(url, endpoint);
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.Authorization, "Bearer " + token);
    return Response.json({
      result: { content: [{ type: "text", text: "[]" }] },
    });
  };
  assert.equal(
    (await call("connection.test", {}, "owner", fetcher)).isError,
    false,
  );
  assert.equal(count, 1);
});
test("Private addresses, redirects and authentication failures fail clearly", async () => {
  const { call } = fixture();
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  let targets = 0;
  const privateDns = async () =>
    Response.json({ Status: 0, Answer: [{ type: 1, data: "127.0.0.1" }] });
  assert.equal(
    (await call("connection.test", {}, "owner", privateDns)).isError,
    true,
  );
  for (const status of [302, 401, 403, 500]) {
    const result = await call("connection.test", {}, "owner", async (url) => {
      if (String(url).startsWith("https://cloudflare-dns.com/"))
        return Response.json(dns);
      targets++;
      return new Response("", { status });
    });
    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.length > 30);
    assert.ok(!JSON.stringify(result).includes(token));
  }
  assert.equal(targets, 4);
});
test("Changing or copying encrypted token ownership cannot decrypt it", async () => {
  const { call, rows } = fixture();
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  rows.set("other", { ...rows.get("owner") });
  let targets = 0;
  const r = await call("connection.test", {}, "other", async (url) => {
    if (String(url).startsWith("https://cloudflare-dns.com/"))
      return Response.json(dns);
    targets++;
    throw Error("must not forward");
  });
  assert.equal(r.isError, true);
  assert.equal(targets, 0);
});
test("Invalid settings do not overwrite saved connection", async () => {
  const { call, rows } = fixture();
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  for (const set of [
    { server_url: "http://example.com/mcp" },
    { server_token: "bad" },
    { user_id: "someone" },
    {},
  ])
    assert.equal((await call("settings.update", { set })).isError, true);
  assert.equal(rows.get("owner").server_url, endpoint);
  await call("settings.update", { set: { server_url: "" } });
  assert.equal(rows.get("owner").token_cipher, "");
});
test("Native permissions use destructive annotations without a custom panel", async () => {
  const { env } = fixture();
  const response = await handle(
    new Request(origin + "/mcp", {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
    env,
  );
  const { tools } = (await response.json()).result;
  assert.ok(!tools.some((t) => t.name === "resolve_change_tool"));
  for (const name of ["request_change", "approve_operation_tool"]) {
    const tool = tools.find((t) => t.name === name);
    assert.equal(tool.annotations.destructiveHint, true);
    assert.equal(tool._meta, undefined);
  }
  assert.equal(
    tools.find((t) => t.name === "list_items").annotations.destructiveHint,
    false,
  );
});

test("Gateway exposes legacy JSON text results as structured data without changing text", async () => {
  const { call } = fixture();
  await call("settings.update", {
    set: { server_url: endpoint, server_token: token },
  });
  const note = {
    path: "Inbox/Test.md",
    content: "Synthetic read",
    revision: "test-revision",
  };
  const fetcher = async (url) =>
    String(url).startsWith("https://cloudflare-dns.com/")
      ? Response.json(dns)
      : Response.json({
          result: { content: [{ type: "text", text: JSON.stringify(note) }] },
        });
  const result = await call(
    "list_items",
    { path: note.path },
    "owner",
    fetcher,
  );
  assert.deepEqual(result.structuredContent, note);
  assert.equal(result.content[0].text, JSON.stringify(note));
});

test("Modern tool lists carry required result discrimination and cache fields; legacy stays compatible", async () => {
  const { env } = fixture();
  for (const modern of [false, true]) {
    const request = async (method, params = {}) =>
      (
        await (
          await handle(
            new Request(origin + "/mcp", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(modern ? { "mcp-protocol-version": "2026-07-28" } : {}),
              },
              body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            }),
            env,
          )
        ).json()
      ).result;
    const list = await request("tools/list");
    for (const result of [list]) {
      assert.equal(result.resultType, modern ? "complete" : undefined);
      assert.equal(result.ttlMs, modern ? 0 : undefined);
      assert.equal(result.cacheScope, modern ? "private" : undefined);
      if (modern)
        assert.ok(result._meta["io.modelcontextprotocol/serverInfo"].name);
    }
    assert.ok(list.tools.length > 0);
  }
});

test("Service paths are accepted and switching paths clears the saved token", async () => {
  const {call, rows} = fixture();
  await call("settings.update", {set:{server_url:"https://tools.example.com/anki", server_token:token}});
  assert.ok(rows.get("owner").token_cipher);
  const fetcher = async (url, options) => {
    if(String(url).startsWith("https://cloudflare-dns.com/")) return Response.json(dns);
    assert.equal(url, "https://tools.example.com/anki");
    return Response.json({result:{content:[{type:"text",text:"{}"}]}});
  };
  assert.equal((await call("connection.test", {}, "owner", fetcher)).isError, false);
  await call("settings.update", {set:{server_url:"https://tools.example.com/obsidian"}});
  assert.equal(rows.get("owner").token_cipher, "");
});
