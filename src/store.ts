import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { schemas } from "./catalog.js";
import type { z } from "zod";
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
type Change = z.infer<typeof schemas.request_change>;
export class Store {
  readonly db: DatabaseSync;
  constructor(
    directory: string,
    readonly writes = false,
    readonly now = () => Date.now(),
  ) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = path.join(directory, "operations.sqlite");
    this.db = new DatabaseSync(file);
    chmodSync(file, 0o600);
    const version = Number(
      (this.db.prepare("PRAGMA user_version").get() as any).user_version,
    );
    if (version > 1) {
      this.db.close();
      throw Error("Unsupported state schema");
    }
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS items(key TEXT PRIMARY KEY,value TEXT NOT NULL,revision TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY,actor TEXT NOT NULL,context TEXT NOT NULL,request_id TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,expires INTEGER NOT NULL,result TEXT,UNIQUE(actor,context,request_id));
  CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,operation TEXT NOT NULL,event TEXT NOT NULL,at INTEGER NOT NULL);
  PRAGMA user_version=1;`);
  }
  close() {
    this.db.close();
  }
  list(after = "", limit = 20) {
    const rows = this.db
      .prepare("SELECT * FROM items WHERE key>? ORDER BY key LIMIT ?")
      .all(after, limit + 1);
    const items: typeof rows = [];
    for (const row of rows.slice(0, limit)) {
      if (Buffer.byteLength(JSON.stringify([...items, row]), "utf8") > 130000)
        break;
      items.push(row);
    }
    if (rows.length && !items.length) throw Error("Item exceeds page budget");
    return {
      items,
      next_cursor:
        rows.length > items.length ? items[items.length - 1].key : null,
    };
  }

  request(actor: string, context: string, change: Change) {
    if (!this.writes) throw Error("Writes are disabled in YAML");
    if (change.action === "put" && change.value === undefined)
      throw Error("Put requires value");
    if (
      change.action === "delete" &&
      (change.value !== undefined || !change.expected_revision)
    )
      throw Error("Delete requires revision and no value");
    const normalized = {
      request_id: change.request_id,
      key: change.key,
      action: change.action,
      value: change.value ?? null,
      expected_revision: change.expected_revision,
    };
    const payload = JSON.stringify(normalized),
      id = hash([actor, context, normalized]);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const old = this.db
        .prepare(
          "SELECT * FROM operations WHERE actor=? AND context=? AND request_id=?",
        )
        .get(actor, context, change.request_id) as any;
      if (old && old.payload !== payload)
        throw Error("Request ID reused for a different change");
      if (old?.state === "done") {
        this.db.exec("COMMIT");
        return { ...JSON.parse(old.result), replayed: true };
      }
      if (old && (old.state !== "pending" || old.expires <= this.now()))
        throw Error("Operation rejected or expired; use a new request ID");
      if (!old) {
        this.db
          .prepare("INSERT INTO operations VALUES(?,?,?,?,?,'pending',?,NULL)")
          .run(
            id,
            actor,
            context,
            change.request_id,
            payload,
            this.now() + 900000,
          );
        this.event(id, "requested");
      }
      this.db.exec("COMMIT");
      return {
        status: "approval_required",
        saved: false,
        approval_id: id,
        change: normalized,
      };
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  approve(actor: string, context: string, id: string, approve: boolean) {
    if (!this.writes) throw Error("Writes are disabled in YAML");
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const row = this.db
        .prepare(
          "SELECT * FROM operations WHERE id=? AND actor=? AND context=?",
        )
        .get(id, actor, context) as any;
      if (
        !row ||
        row.state === "rejected" ||
        (row.state !== "done" && row.expires <= this.now())
      )
        throw Error("Invalid, expired or wrong-owner approval");
      if (row.state === "done") {
        this.db.exec("COMMIT");
        return { ...JSON.parse(row.result), replayed: true };
      }
      const c = JSON.parse(row.payload),
        current = this.db
          .prepare("SELECT revision FROM items WHERE key=?")
          .get(c.key) as any;
      let result: Record<string, unknown> = {
        saved: false,
        status: "rejected",
      };
      if (approve) {
        if ((current?.revision ?? null) !== c.expected_revision)
          throw Error("Revision conflict; read again");
        if (c.action === "put") {
          const revision = hash(c.value);
          this.db
            .prepare(
              "INSERT INTO items VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,revision=excluded.revision",
            )
            .run(c.key, c.value, revision);
          result = { saved: true, key: c.key, revision };
        } else {
          this.db.prepare("DELETE FROM items WHERE key=?").run(c.key);
          result = { deleted: true, key: c.key };
        }
      }
      this.db
        .prepare("UPDATE operations SET state=?,result=? WHERE id=?")
        .run(approve ? "done" : "rejected", JSON.stringify(result), id);
      this.event(id, approve ? "host_reported_approval_applied" : "rejected");
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  private event(id: string, event: string) {
    this.db
      .prepare("INSERT INTO events(operation,event,at) VALUES(?,?,?)")
      .run(id, event, this.now());
  }
}
