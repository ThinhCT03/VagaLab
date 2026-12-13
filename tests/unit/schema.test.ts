import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const migrationSql = readFileSync(path.join(root, "migrations/0001_initial_schema.sql"), "utf8");
const databaseDoc = readFileSync(path.join(root, "docs/DATABASE.md"), "utf8");

function referenceSql(): string {
  const match = /```sql\r?\n([\s\S]*?)```/.exec(databaseDoc);
  if (!match?.[1]) throw new Error("docs/DATABASE.md has no sql block");
  return match[1];
}

function stripComments(sql: string): string {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .trim();
}

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(migrationSql);
  return db;
}

describe("migration 0001", () => {
  it("is identical to the reference SQL in docs/DATABASE.md", () => {
    // Line endings are not schema: git may check either file out with CRLF on Windows.
    expect(stripComments(migrationSql)).toBe(referenceSql().replace(/\r\n/g, "\n").trim());
  });

  it("applies on in-memory SQLite and enforces core constraints", () => {
    const db = freshDb();
    const insert = db.prepare("INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES (?, zeroblob(32), zeroblob(16))");
    insert.run("8X92AZ");
    expect(() => insert.run("8X92AZ")).toThrow(/UNIQUE|PRIMARY KEY/);
    expect(() => insert.run("8X92A0")).toThrow(/CHECK constraint/);
    expect(() =>
      db.exec("INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES ('22222C', zeroblob(31), zeroblob(16))"),
    ).toThrow(/CHECK constraint/);
    expect(() =>
      db.exec(
        "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) " +
          "VALUES ('22222D', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'http://example.org', 1, 'v1')",
      ),
    ).toThrow(/CHECK constraint/);
    db.close();
  });
});
