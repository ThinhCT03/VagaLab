import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { canTransitionLifecycle, CARD_LIFECYCLES, OPERATOR_EVENT_KINDS } from "../../shared/card-state";
import { migratedDb, migrationFiles, nodeRunner, openDb, referenceSql } from "../support/node-sqlite";
import { CARD_EVENTS, EXPECTED_MATRIX, MATRIX_STARTS, runLifecycleMatrix, runSchemaCases } from "../support/schema-cases";

/**
 * docs/DATABASE.md holds the cumulative reference schema: what a fresh install looks like after
 * every migration. Structure is compared through PRAGMA, trigger and plain-table SQL as text, and
 * behaviour (CHECK constraints and trigger logic) by running one ordered suite on both copies.
 */

type Row = Record<string, unknown>;

function rows(db: DatabaseSync, sql: string): Row[] {
  return db.prepare(sql).all() as Row[];
}

/** PRAGMA ordinals (FK id, index seq) depend on declaration order, not on the schema. */
function omit(row: Row, keys: string[]): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
}

function normalizeSql(sql: unknown): string {
  return String(sql)
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s*([(),])\s*/g, "$1")
    .trim();
}

function structure(db: DatabaseSync) {
  const objects = rows(db, "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name");
  const tables = objects.filter((o) => o.type === "table").map((o) => String(o.name));
  return {
    objects: objects.map((o) => `${o.type}:${o.name}:${o.tbl_name}`),
    columns: Object.fromEntries(tables.map((t) => [t, rows(db, `PRAGMA table_xinfo(${t})`)])),
    foreignKeys: Object.fromEntries(
      tables.map((t) => [
        t,
        rows(db, `PRAGMA foreign_key_list(${t})`)
          .map((fk) => omit(fk, ["id", "seq"]))
          .sort((a, b) => String(a.from).localeCompare(String(b.from))),
      ]),
    ),
    indexes: Object.fromEntries(
      tables.map((t) => [
        t,
        rows(db, `PRAGMA index_list(${t})`)
          .sort((a, b) => String(a.name).localeCompare(String(b.name)))
          .map((index): Row => ({ ...omit(index, ["seq"]), columns: rows(db, `PRAGMA index_xinfo(${String(index.name)})`) })),
      ]),
    ),
    triggers: objects.filter((o) => o.type === "trigger").map((o) => `${String(o.name)}: ${normalizeSql(o.sql)}`),
    // Tables never altered by a later migration must match the reference text exactly.
    unalteredTables: objects.filter((o) => o.type === "table" && o.name !== "cards").map((o) => normalizeSql(o.sql)),
    eventKinds: rows(db, "SELECT kind, target, requires_reason FROM operator_event_kinds ORDER BY kind"),
  };
}

describe("cumulative reference schema in docs/DATABASE.md", () => {
  it("has the same structure as migrations 0001…N applied in order", () => {
    expect(structure(openDb(referenceSql()))).toEqual(structure(migratedDb()));
  });

  it("behaves identically: every schema case passes on both, with the same outcomes", async () => {
    const migrated = await runSchemaCases(nodeRunner(migratedDb()));
    const reference = await runSchemaCases(nodeRunner(openDb(referenceSql())));
    expect(migrated.filter((o) => !o.pass)).toEqual([]);
    // Same verdict and same failing constraint or trigger; CHECK messages quote the constraint
    // text, whose indentation differs where the reference folds migration 0002's columns in.
    const comparable = (outcomes: typeof migrated) => outcomes.map((o) => ({ ...o, actual: o.actual.replace(/\s+/g, " ") }));
    expect(comparable(reference)).toEqual(comparable(migrated));
    expect(migrated.length).toBeGreaterThan(120);
  });

  it("seeds the event kinds that shared/card-state.ts documents", () => {
    const kinds = rows(migratedDb(), "SELECT kind, target, requires_reason FROM operator_event_kinds");
    expect(Object.fromEntries(kinds.map((k) => [k.kind, { target: k.target, requiresReason: k.requires_reason === 1 }]))).toEqual(
      OPERATOR_EVENT_KINDS,
    );
  });
});

describe("lifecycle transition matrix", () => {
  it("applies exactly the documented transitions, and a refused event records nothing", async () => {
    for (const db of [migratedDb(), openDb(referenceSql())]) {
      const cells = await runLifecycleMatrix(nodeRunner(db));
      expect(cells).toHaveLength(MATRIX_STARTS.length * CARD_EVENTS.length);
      for (const cell of cells) {
        const expected = EXPECTED_MATRIX[cell.start][cell.event];
        expect({ start: cell.start, event: cell.event, result: cell.result }).toEqual({ start: cell.start, event: cell.event, result: expected });
        expect(cell.eventsAdded).toBe(expected === null ? 0 : 1);
      }
    }
  });

  it("matches the transition table in shared/card-state.ts", () => {
    for (const start of MATRIX_STARTS) {
      const from = start.split("+")[0] as (typeof CARD_LIFECYCLES)[number];
      for (const event of CARD_EVENTS) {
        const to = EXPECTED_MATRIX[start][event];
        if (to !== null && to !== from) expect(canTransitionLifecycle(from, to)).toBe(true);
      }
    }
    // And every transition the table allows is reachable in the matrix.
    for (const from of CARD_LIFECYCLES) {
      for (const to of CARD_LIFECYCLES) {
        if (!canTransitionLifecycle(from, to)) continue;
        const reachable = MATRIX_STARTS.some(
          (start) => start.split("+")[0] === from && CARD_EVENTS.some((event) => EXPECTED_MATRIX[start][event] === to),
        );
        expect(reachable, `${from} → ${to}`).toBe(true);
      }
    }
  });
});

describe("migration 0002 precondition", () => {
  const [m0001, m0002] = migrationFiles();
  const seeds: Record<string, string[]> = {
    "an UNCLAIMED card": ["INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES ('7A7A7A', zeroblob(32), zeroblob(16))"],
    "an ACTIVE card": [
      "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')",
    ],
    "a LOST card": [
      "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version, lost_phone) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'LOST', 'REDIRECT', 'https://example.com/', 1767225600, 'v1', '+84900000000')",
    ],
    "a card with a session": [
      "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')",
      "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (zeroblob(32), '7A7A7A', 1, 4102444800)",
    ],
  };

  it("applies to an empty 0001 database", () => {
    const db = openDb(m0001?.sql ?? "");
    expect(() => db.exec(m0002?.sql ?? "")).not.toThrow();
  });

  for (const [label, statements] of Object.entries(seeds)) {
    it(`refuses ${label} and changes nothing, even outside a transaction`, () => {
      const db = openDb(m0001?.sql ?? "", ...statements);
      const schemaBefore = rows(db, "SELECT type, name, sql FROM sqlite_schema ORDER BY name");
      const dataBefore = [rows(db, "SELECT * FROM cards"), rows(db, "SELECT * FROM sessions")];
      expect(() => db.exec(m0002?.sql ?? "")).toThrow(/malformed JSON/);
      expect(rows(db, "SELECT type, name, sql FROM sqlite_schema ORDER BY name")).toEqual(schemaBefore);
      expect([rows(db, "SELECT * FROM cards"), rows(db, "SELECT * FROM sessions")]).toEqual(dataBefore);
    });
  }

  it("rolls back completely when it fails late inside a transaction (Wrangler applies each file this way)", () => {
    const db = openDb(m0001?.sql ?? "");
    const schemaBefore = rows(db, "SELECT type, name, sql FROM sqlite_schema ORDER BY name");
    db.exec("BEGIN");
    expect(() => db.exec(`${m0002?.sql ?? ""}\nSELECT json('synthetic late failure');`)).toThrow(/malformed JSON/);
    db.exec("ROLLBACK");
    expect(rows(db, "SELECT type, name, sql FROM sqlite_schema ORDER BY name")).toEqual(schemaBefore);
  });
});

describe("migration files", () => {
  it("are numbered without gaps and contain no transaction control (D1 manages transactions)", () => {
    const files = migrationFiles();
    files.forEach((file, index) => expect(file.name.startsWith(String(index + 1).padStart(4, "0"))).toBe(true));
    // Trigger bodies use BEGIN … END; only a standalone transaction statement is refused.
    for (const file of files) {
      expect(file.sql).not.toMatch(/^\s*(BEGIN\s*(DEFERRED|IMMEDIATE|EXCLUSIVE|TRANSACTION)?\s*;|COMMIT\b|ROLLBACK\b|SAVEPOINT\b|RELEASE\b|END\s+TRANSACTION\b)/im);
    }
  });
});
