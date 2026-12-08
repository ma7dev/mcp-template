import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, chmodSync } from "node:fs";
import { join } from "node:path";
const random = () => randomBytes(32).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export class TokenStore {
  db: DatabaseSync;
  constructor(directory: string) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = join(directory, "accounts.sqlite");
    this.db = new DatabaseSync(file);
    chmodSync(file, 0o600);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS tokens (id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, scope TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);`);
  }
  issue(name: string, scope: string, days: number) {
    if (
      !name.trim() ||
      name.length > 80 ||
      !["read", "read-write"].includes(scope) ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 365
    )
      throw Error(
        "Choose a name, access level and expiry between 1 and 365 days.",
      );
    const id = randomBytes(12).toString("hex"),
      token = "mcp_" + random(),
      created = Date.now(),
      expires = created + days * 86400000;
    this.db
      .prepare(
        "INSERT INTO tokens(id,name,hash,scope,created,expires) VALUES(?,?,?,?,?,?)",
      )
      .run(id, name, hash(token), scope, created, expires);
    return { id, name, scope, created, expires, token };
  }
  list() {
    return this.db
      .prepare(
        "SELECT id,name,scope,created,expires,revoked FROM tokens ORDER BY created DESC",
      )
      .all();
  }
  revoke(id: string) {
    this.db.prepare("UPDATE tokens SET revoked=1 WHERE id=?").run(id);
  }
  verify(token: string) {
    if (!/^mcp_[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const row = this.db
      .prepare(
        "SELECT scope FROM tokens WHERE hash=? AND revoked=0 AND expires>?",
      )
      .get(hash(token), Date.now()) as { scope: string } | undefined;
    return row?.scope ?? null;
  }
}
