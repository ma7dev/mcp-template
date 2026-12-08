import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { TokenStore } from "../dist/token-store.js";
for (const mode of ["stdio", "http"])
  test(`Real SDK ${mode} discovery and guarded mutation`, async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mcp-transport-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const probe = createServer();
    await new Promise((r) => probe.listen(0, "127.0.0.1", r));
    const port = probe.address().port;
    await new Promise((r) => probe.close(r));
    const config = path.join(dir, "config.yaml");
    await fs.writeFile(
      config,
      `version: 1\nstate: ${dir}/state\nwrites: true\nport: ${port}\n`,
    );
    let transport, child, tokenStore, issued;
    if (mode === "stdio")
      transport = new StdioClientTransport({
        command: process.execPath,
        args: [
          path.resolve("dist/cli.js"),
          "serve",
          "--config",
          config,
          "--transport",
          "stdio",
        ],
        stderr: "pipe",
      });
    else {
      tokenStore = new TokenStore(path.join(dir, "state/auth"));
      issued = tokenStore.issue("test", "read-write", 1);
      child = spawn(
        process.execPath,
        ["dist/cli.js", "serve", "--config", config],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("startup timeout")),
          10000,
        );
        child.stderr.on("data", (b) => {
          if (b.toString().includes("listening")) {
            clearTimeout(timeout);
            resolve();
          }
        });
        child.on("exit", () => {
          clearTimeout(timeout);
          reject(Error("server exited"));
        });
      });
      transport = new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${port}/mcp`),
        {
          requestInit: { headers: { Authorization: `Bearer ${issued.token}` } },
        },
      );
    }
    const client = new Client({ name: "portable-test", version: "1" });
    t.after(async () => {
      await client.close();
      if (child) {
        const exited = new Promise((r) => child.once("exit", r));
        child.kill();
        await exited;
      }
      tokenStore?.db.close();
    });
    await client.connect(transport);
    assert.equal((await client.listTools()).tools.length, 4);
    const call = async (name, args = {}) =>
      await client.callTool({ name, arguments: args });
    assert.equal(
      (await call("get_health_tool")).structuredContent.status,
      "healthy",
    );
    const pending = (
      await call("request_change", {
        request_id: "one",
        key: "test",
        action: "put",
        value: "fixture",
        expected_revision: null,
      })
    ).structuredContent;
    assert.equal(pending.saved, false);
    assert.equal(
      (
        await call("approve_operation_tool", {
          approval_id: pending.approval_id,
          approve: true,
        })
      ).structuredContent.saved,
      true,
    );
    assert.equal(
      (await call("list_items")).structuredContent.items[0].value,
      "fixture",
    );
    if (tokenStore) {
      tokenStore.revoke(issued.id);
      await assert.rejects(call("list_items"));
    }
  });
