import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Store } from "../dist/store.js";
test("Exact approvals, owner/context isolation, revision conflicts and durable receipts", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mcp-template-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let s = new Store(dir, true);
  const change = {
    request_id: "one",
    key: "sample",
    action: "put",
    value: "synthetic",
    expected_revision: null,
  };
  const pending = s.request("a", "chat-one", change);
  assert.equal(s.list().items.length, 0);
  assert.throws(
    () => s.approve("b", "chat-one", pending.approval_id, true),
    /wrong-owner/,
  );
  assert.throws(
    () => s.approve("a", "chat-two", pending.approval_id, true),
    /wrong-owner/,
  );
  const saved = s.approve("a", "chat-one", pending.approval_id, true);
  assert.equal(saved.saved, true);
  assert.equal(
    s.approve("a", "chat-one", pending.approval_id, true).replayed,
    true,
  );
  assert.throws(
    () => s.request("a", "chat-one", { ...change, value: "different" }),
    /reused/,
  );
  s.close();
  s = new Store(dir, true);
  assert.equal(s.request("a", "chat-one", change).replayed, true);
  const conflict = s.request("a", "chat-one", {
    ...change,
    request_id: "conflict",
  });
  assert.throws(
    () => s.approve("a", "chat-one", conflict.approval_id, true),
    /Revision conflict/,
  );
  const deletion = s.request("a", "chat-one", {
    request_id: "delete",
    key: "sample",
    action: "delete",
    expected_revision: saved.revision,
  });
  assert.equal(s.list().items.length, 1);
  assert.equal(
    s.approve("a", "chat-one", deletion.approval_id, true).deleted,
    true,
  );
  assert.equal(s.list().items.length, 0);
  s.close();
  const read = new Store(dir, false);
  assert.throws(() => read.request("a", "", change), /disabled/);
  read.close();
});
test("Expiry and rejection cannot mutate items", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mcp-expiry-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let now = 1;
  const s = new Store(dir, true, () => now);
  t.after(() => s.close());
  const c = {
    request_id: "one",
    key: "sample",
    action: "put",
    value: "x",
    expected_revision: null,
  };
  const p = s.request("a", "", c);
  s.approve("a", "", p.approval_id, false);
  assert.throws(() => s.approve("a", "", p.approval_id, true), /Invalid/);
  const p2 = s.request("a", "", { ...c, request_id: "two" });
  now += 900001;
  assert.throws(() => s.approve("a", "", p2.approval_id, true), /expired/);
  assert.equal(s.list().items.length, 0);
});
