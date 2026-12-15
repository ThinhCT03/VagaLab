import { describe, expect, it } from "vitest";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
import { buildRestoreScript, compareFingerprints, fingerprint } from "../../../scripts/operator/restore.ts";
import { openDb } from "../../support/node-sqlite";
import { memoryOperatorDb } from "../../support/operator";

/**
 * Pieces of the restore rehearsal that do not need Wrangler: the restore script order and the
 * database fingerprint. The full export → restore round trip on local D1 runs in
 * cli-lifecycle-node.test.ts.
 */
const SCHEMA = [
  "PRAGMA defer_foreign_keys=TRUE;",
  "CREATE TABLE child (id INTEGER PRIMARY KEY,\r",
  "  parent_id INTEGER REFERENCES parent(id));",
  "CREATE TABLE parent (id INTEGER PRIMARY KEY, n TEXT);",
  "CREATE TABLE seq (id INTEGER PRIMARY KEY AUTOINCREMENT, v TEXT);",
  "DELETE FROM sqlite_sequence;",
  "CREATE INDEX child_parent ON child(parent_id);",
  "CREATE TRIGGER parent_frozen BEFORE INSERT ON parent",
  "BEGIN",
  "  SELECT RAISE(ABORT, 'parents are frozen');",
  "END;",
  "",
].join("\n");
const DATA = [
  "PRAGMA defer_foreign_keys=TRUE;",
  `INSERT INTO "child" ("id","parent_id") VALUES(1,1);`,
  `INSERT INTO "parent" ("id","n") VALUES(1,'a');`,
  `INSERT INTO "seq" ("id","v") VALUES(5,'x');`,
  `INSERT INTO "sqlite_sequence" ("name","seq") VALUES('seq',5);`,
  "",
].join("\n");

const exitOf = (fn: () => unknown) => {
  try {
    fn();
    return "ok";
  } catch (error) {
    return error instanceof OperatorError ? error.exitCode : "other";
  }
};

describe("restore script", () => {
  it("creates tables first, loads rows before triggers exist, then indexes and triggers", () => {
    const script = buildRestoreScript(SCHEMA, DATA);
    const order = ["CREATE TABLE child", "CREATE TABLE parent", 'INSERT INTO "child"', 'INSERT INTO "parent"', "DELETE FROM sqlite_sequence;", 'INSERT INTO "sqlite_sequence"', "CREATE INDEX", "CREATE TRIGGER"];
    const positions = order.map((text) => script.indexOf(text));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    // CRLF inside a stored CREATE text survives: SQLite keeps it in sqlite_schema.
    expect(script).toContain("PRIMARY KEY,\r\n  parent_id");

    // The script runs on a foreign-key-enforcing SQLite even though child precedes parent and the
    // trigger would refuse the parent row, and the sequence ends up as exported.
    const db = openDb();
    db.exec(`BEGIN;\n${script}COMMIT;`); // D1 runs an executed file as one transaction
    expect(db.prepare("SELECT count(*) AS n FROM child").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'child'").get()).toEqual({
      sql: "CREATE TABLE child (id INTEGER PRIMARY KEY,\r\n  parent_id INTEGER REFERENCES parent(id))",
    });
    expect(db.prepare("SELECT name, seq FROM sqlite_sequence").all()).toEqual([{ name: "seq", seq: 5 }]);
    expect(() => db.exec("INSERT INTO parent (id, n) VALUES (2, 'b')")).toThrow(/parents are frozen/);
  });

  it("refuses an export it does not recognise", () => {
    expect(exitOf(() => buildRestoreScript(`SELECT 1;\n${SCHEMA}`, DATA))).toBe(EXIT.REVIEW);
    expect(exitOf(() => buildRestoreScript(`${SCHEMA}DROP TABLE parent;\n`, DATA))).toBe(EXIT.REVIEW);
    expect(exitOf(() => buildRestoreScript(SCHEMA, `${DATA}DELETE FROM parent;\n`))).toBe(EXIT.REVIEW);
    expect(exitOf(() => buildRestoreScript(SCHEMA, `UPDATE parent SET n = 'b';\n${DATA}`))).toBe(EXIT.REVIEW);
  });
});

describe("database fingerprint", () => {
  it("is identical for identical databases and names the table that differs", async () => {
    const a = memoryOperatorDb();
    const b = memoryOperatorDb();
    const fa = await fingerprint(a);
    expect(compareFingerprints(fa, await fingerprint(b))).toEqual([]);
    expect(fa.objects.triggers).toBe(31);
    expect(fa.tables.operator_event_kinds?.rows).toBe(10);

    b.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'x')");
    expect(compareFingerprints(fa, await fingerprint(b))).toEqual(["table hardware_revisions: 0 rows expected, 1 found"]);
    a.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'y')");
    expect(compareFingerprints(await fingerprint(a), await fingerprint(b))).toEqual(["table hardware_revisions: row content differs"]);
    b.raw.exec("CREATE INDEX extra ON hardware_revisions(label)");
    expect(compareFingerprints(await fingerprint(a), await fingerprint(b))).toContain("schema (tables, indexes, triggers) differs");
  });

  it("does not depend on row order and compares blobs by value", async () => {
    const a = memoryOperatorDb();
    const b = memoryOperatorDb();
    for (const [db, order] of [
      [a, ["B0-1", "B0-2"]],
      [b, ["B0-2", "B0-1"]],
    ] as const) {
      db.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label, created_at) VALUES ('VL-SC1', '1.0', 'x', 1767225600)");
      for (const id of order) {
        db.raw
          .prepare("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256, created_at) VALUES (?, 'VL-SC1', '1.0', 'SYNTHETIC', 1, ?, 1767225600)")
          .run(id, new Uint8Array(32).fill(id === "B0-1" ? 1 : 2));
      }
    }
    expect(compareFingerprints(await fingerprint(a), await fingerprint(b))).toEqual([]);
  });
});
