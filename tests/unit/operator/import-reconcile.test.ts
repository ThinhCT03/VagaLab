import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IMPORT_MATERIAL_FILE, batchDir, readImportMaterial, readPlan } from "../../../scripts/operator/artifacts.ts";
import { main } from "../../../scripts/operator/cli.ts";
import { hexToBytes } from "../../../scripts/operator/db/port.ts";
import { importStatements } from "../../../scripts/operator/db/queries.ts";
import { EXIT } from "../../../scripts/operator/errors.ts";
import { loadArtifactKey } from "../../../scripts/operator/home.ts";
import { readJournal } from "../../../scripts/operator/journal.ts";
import { type MemoryDb, memoryOperatorDb, removeTemp, tempHome, testRuntime } from "../../support/operator";

let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => removeTemp(home));

const BATCH = "B0-1";

async function planned(count = 3) {
  const db = memoryOperatorDb();
  const runtime = testRuntime(db, home);
  expect(await main(["plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", String(count), "--batch", BATCH], runtime)).toBe(EXIT.OK);
  return { db, runtime };
}

/** The exact statements the tool would run, for simulating partial or foreign imports. */
async function statementsFor(overrides: { verifierOf?: (cardId: string, v: Uint8Array) => Uint8Array; hash?: Uint8Array; extraCount?: number } = {}) {
  const plan = await readPlan(home, BATCH);
  const material = readImportMaterial(home, plan, loadArtifactKey(home));
  const statements = importStatements({
    batchId: BATCH,
    sku: plan.sku,
    hwRevision: plan.hwRevision,
    hwLabel: "synthetic",
    manifestSha256: overrides.hash ?? hexToBytes(plan.manifestSha256),
    pinScheme: plan.pinScheme,
    pepperVersion: plan.pepperVersion,
    actor: "op-test",
    cards: material.map((card) => ({ ...card, verifier: overrides.verifierOf?.(card.cardId, card.verifier) ?? card.verifier })),
  });
  return { plan, statements };
}

const journalEvents = () => readJournal(batchDir(home, BATCH)).map((entry) => entry.event);
const count = (db: MemoryDb, sql: string) => (db.raw.prepare(sql).get() as { n: number }).n;
const run = (runtime: ReturnType<typeof testRuntime>, ...argv: string[]) => main(argv, runtime);

describe("synthetic batch import and reconciliation", () => {
  it("imports and reconciles a batch to RECONCILED with PROVISIONED, UNCLAIMED cards", async () => {
    const { db, runtime } = await planned(3);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state, purpose FROM batches").get()).toEqual({ state: "IMPORTED", purpose: "SYNTHETIC" });
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.OK);

    expect(db.raw.prepare("SELECT batch_id, purpose, state, planned_count FROM batches").all()).toEqual([
      { batch_id: BATCH, purpose: "SYNTHETIC", state: "RECONCILED", planned_count: 3 },
    ]);
    expect(db.raw.prepare("SELECT DISTINCT lifecycle, status, qa_result, issued_at, suspended FROM cards").all()).toEqual([
      { lifecycle: "PROVISIONED", status: "UNCLAIMED", qa_result: null, issued_at: null, suspended: 0 },
    ]);
    expect(db.raw.prepare("SELECT actor, kind, batch_id, card_id FROM operator_events ORDER BY event_id").all()).toEqual([
      { actor: "op-synthetic", kind: "BATCH_IMPORTED", batch_id: BATCH, card_id: null },
      { actor: "op-synthetic", kind: "BATCH_RECONCILED", batch_id: BATCH, card_id: null },
    ]);
    expect(count(db, "SELECT count(*) AS n FROM sessions")).toBe(0);
    expect(count(db, "SELECT count(*) AS n FROM cards WHERE lifecycle = 'ISSUED'")).toBe(0);
    expect(existsSync(path.join(batchDir(home, BATCH), IMPORT_MATERIAL_FILE))).toBe(false);
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORTED", "RECONCILED", "MATERIAL_REMOVED"]);
    expect(await run(runtime, "status", "--batch", BATCH)).toBe(EXIT.OK);
    expect(await run(runtime, "list")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("RECONCILED 3/3 cards, 3 PROVISIONED");
  });

  it("runs the whole flow with issue", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "10")).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state, purpose, planned_count FROM batches").get()).toEqual({ state: "RECONCILED", purpose: "SYNTHETIC", planned_count: 10 });
    expect(count(db, "SELECT count(*) AS n FROM cards WHERE lifecycle = 'PROVISIONED' AND status = 'UNCLAIMED'")).toBe(10);
  });

  it("supports dry runs that write nothing", async () => {
    const { db, runtime } = await planned(2);
    expect(await run(runtime, "import", "--batch", BATCH, "--dry-run")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM batches")).toBe(0);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    expect(await run(runtime, "reconcile", "--batch", BATCH, "--dry-run")).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORTED"]);
  });

  it("refuses to replay an import, by journal and by database", async () => {
    const { db, runtime } = await planned(2);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "import", "--batch", BATCH, "--after-review")).toBe(EXIT.CONFLICT);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(2);
    // The database itself refuses the replayed statements on the first insert.
    const { statements } = await statementsFor();
    await expect(db.batch(statements)).rejects.toThrow(/batches are created once/);
    expect(count(db, "SELECT count(*) AS n FROM operator_events")).toBe(1);
  });

  it("refuses to import a batch the database already holds even if the local journal says PLANNED", async () => {
    const { db, runtime } = await planned(2);
    const { statements } = await statementsFor();
    await db.batch(statements);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("replay refused");
    expect(journalEvents()).toEqual(["PLANNED"]);
  });

  it("stops before writing when a planned card ID was taken since planning", async () => {
    const { db, runtime } = await planned(2);
    const plan = await readPlan(home, BATCH);
    db.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'x')");
    db.raw.prepare("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-50', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))").run();
    db.raw.prepare("INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?, zeroblob(32), zeroblob(16), 'B0-50')").run(plan.cardIds[0] ?? "");
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.CONFLICT);
    expect(journalEvents()).toEqual(["PLANNED"]);
    expect(count(db, `SELECT count(*) AS n FROM batches WHERE batch_id = '${BATCH}'`)).toBe(0);
  });

  it("reports a refused atomic import as failed only after a read confirms nothing committed", async () => {
    const { db } = await planned(3);
    const plan = await readPlan(home, BATCH);
    db.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'x')");
    db.raw.prepare("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-50', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))").run();
    db.raw.prepare("INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?, zeroblob(32), zeroblob(16), 'B0-50')").run(plan.cardIds[2] ?? "");
    // Simulate the race: the pre-check does not see the conflicting card, the insert does.
    const racing: MemoryDb = { ...db, all: async (sql, ...params) => (sql.includes("WHERE card_id IN") ? [] : db.all(sql, ...params)) };
    const runtime = testRuntime(racing, home);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("card ID already exists");
    expect(runtime.io.text()).toContain("nothing was committed");
    expect(count(db, `SELECT count(*) AS n FROM batches WHERE batch_id = '${BATCH}'`)).toBe(0);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(1);
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_FAILED"]);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
  });

  it("treats a write that committed but reported an error as UNCERTAIN and never replays it", async () => {
    const { db } = await planned(2);
    const flaky: MemoryDb = {
      ...db,
      batch: async (statements) => {
        await db.batch(statements);
        throw new Error("network connection lost");
      },
    };
    const runtime = testRuntime(flaky, home);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("UNCERTAIN");
    expect(runtime.io.text()).not.toContain("network connection lost");
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_UNCERTAIN"]);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(await run(runtime, "import", "--batch", BATCH, "--after-review")).toBe(EXIT.REVIEW);
    expect(count(db, "SELECT count(*) AS n FROM batches")).toBe(1);

    const steady = testRuntime(db, home);
    expect(await run(steady, "status", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(await run(steady, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    expect(await run(steady, "reconcile", "--batch", BATCH, "--after-review")).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "RECONCILED" });
  });

  it("treats an interrupted import (no outcome recorded) as uncertain", async () => {
    const { db } = await planned(2);
    const interrupted: MemoryDb = {
      ...db,
      batch: async () => {
        throw new Error("process killed");
      },
      first: async () => {
        throw new Error("database unavailable");
      },
    };
    const runtime = testRuntime(interrupted, home);
    // The pre-check read fails: nothing is started or written.
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(journalEvents()).toEqual(["PLANNED"]);
  });

  it("never classifies a failed read as ABSENT", async () => {
    const { db, runtime } = await planned(2);
    let reads = 0;
    const readsFailLate: MemoryDb = {
      ...db,
      first: async (sql, ...params) => {
        // Let the import's pre-checks succeed, then fail every read-back.
        if (++reads > 1) throw new Error("SQLITE_BUSY");
        return db.first(sql, ...params);
      },
    };
    const late = testRuntime(readsFailLate, home);
    expect(await run(late, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(late.io.text()).toContain("UNCERTAIN");
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_UNCERTAIN"]);
    expect(count(db, "SELECT count(*) AS n FROM batches")).toBe(1);

    const broken: MemoryDb = {
      ...db,
      first: async () => {
        throw new Error("disk I/O error");
      },
    };
    const brokenRuntime = testRuntime(broken, home);
    expect(await run(brokenRuntime, "reconcile", "--batch", BATCH, "--after-review")).toBe(EXIT.REVIEW);
    expect(brokenRuntime.io.text()).toContain("database read failed");
    expect(brokenRuntime.io.text()).not.toContain("ABSENT");
    expect(await run(brokenRuntime, "status", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(journalEvents()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_UNCERTAIN"]);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    void runtime;
  });

  it("confirms ABSENT only from a successful read, then allows a reviewed re-import", async () => {
    const { db } = await planned(2);
    const lost: MemoryDb = {
      ...db,
      batch: async () => {
        throw new Error("timeout");
      },
      first: async () => {
        throw new Error("timeout");
      },
    };
    // Pre-check passes on the healthy adapter, the write and read-back go to the failing one.
    let switched = false;
    const mixed: MemoryDb = {
      ...db,
      batch: async (statements) => {
        switched = true;
        return lost.batch(statements);
      },
      first: async (sql, ...params) => (switched ? lost.first(sql, ...params) : db.first(sql, ...params)),
    };
    const runtime = testRuntime(mixed, home);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(journalEvents().at(-1)).toBe("IMPORT_UNCERTAIN");

    const healthy = testRuntime(db, home);
    expect(await run(healthy, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(healthy.io.text()).toContain("ABSENT");
    expect(journalEvents().at(-1)).toBe("ABSENT_CONFIRMED");
    expect(await run(healthy, "import", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(await run(healthy, "import", "--batch", BATCH, "--after-review")).toBe(EXIT.OK);
    expect(await run(healthy, "reconcile", "--batch", BATCH)).toBe(EXIT.OK);
  });

  it("stops on an INCOMPLETE import (missing cards or missing BATCH_IMPORTED) and never reconciles it", async () => {
    const { db, runtime } = await planned(3);
    const { statements } = await statementsFor();
    await db.batch(statements.slice(0, 3)); // hardware revision, batch and one card
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("INCOMPLETE");
    expect(runtime.io.text()).toContain("2 planned card(s) missing");
    expect(journalEvents()).toEqual(["PLANNED", "STOPPED"]);
    await db.batch(statements.slice(3, 5)); // the rest of the cards, still no BATCH_IMPORTED
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("BATCH_IMPORTED event missing");
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    expect(count(db, "SELECT count(*) AS n FROM operator_events")).toBe(0);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.CONFLICT);
  });

  it.each([
    ["manifest hash", { hash: new Uint8Array(32).fill(7) }, "stored manifest SHA-256 differs"],
    ["verifier", { verifierOf: (_: string, v: Uint8Array) => Uint8Array.from(v, (b, i) => (i === 0 ? b ^ 1 : b)) }, "stored credentials differ"],
  ])("stops on a MISMATCH in the %s", async (_label, overrides, message) => {
    const { db, runtime } = await planned(2);
    const { statements } = await statementsFor(overrides);
    await db.batch(statements);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("MISMATCH");
    expect(runtime.io.text()).toContain(message);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    expect(journalEvents().at(-1)).toBe("STOPPED");
  });

  it("stops on a MISMATCH in planned count and unplanned cards", async () => {
    const { db, runtime } = await planned(2);
    const plan = await readPlan(home, BATCH);
    const { statements } = await statementsFor();
    const [hw, batch, ...rest] = statements;
    if (!hw || !batch) throw new Error("unexpected statements");
    const widened = { sql: batch.sql, params: batch.params.map((p, i) => (i === 3 ? 3 : p)) };
    const extraCard = { sql: rest[0]?.sql ?? "", params: (rest[0]?.params ?? []).map((p, i) => (i === 0 ? "XXXXXX" : p)) };
    await db.batch([hw, widened, ...rest.slice(0, -1), extraCard, rest.at(-1) ?? hw]);
    expect(plan.cardIds).not.toContain("XXXXXX");
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("planned count 3 differs from plan 2");
    expect(runtime.io.text()).toContain("unplanned card IDs in batch: XXXXXX");
  });

  it("stops when the observed batch ID differs from the requested one", async () => {
    const { db } = await planned(2);
    const { statements } = await statementsFor();
    await db.batch(statements);
    const confused: MemoryDb = {
      ...db,
      first: async (sql, ...params) => {
        const row = await db.first(sql, ...params);
        return row && sql.includes("FROM batches WHERE batch_id") ? { ...row, batch_id: "B0-99" } : row;
      },
    };
    const runtime = testRuntime(confused, home);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("observed batch ID B0-99 differs from requested B0-1");
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
  });

  it("refuses a batch whose purpose is not SYNTHETIC", async () => {
    const { db, runtime } = await planned(1);
    const { statements } = await statementsFor();
    const [hw, batch, ...rest] = statements;
    if (!hw || !batch) throw new Error("unexpected statements");
    await db.batch([hw, { sql: batch.sql.replace("'SYNTHETIC'", "'PROTOTYPE'"), params: batch.params }, ...rest]);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REFUSED);
    expect(await run(runtime, "status", "--batch", BATCH)).toBe(EXIT.REFUSED);
    expect(runtime.io.text()).toContain("purpose PROTOTYPE, not SYNTHETIC");
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
  });

  it("stops on a VOID batch and never voids anything itself", async () => {
    const { db, runtime } = await planned(2);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    db.raw.exec(`INSERT INTO operator_events (actor, kind, batch_id, reason_code) VALUES ('op-test', 'BATCH_VOIDED', '${BATCH}', 'SYNTHETIC_CHECK')`);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("VOID");
    expect(await run(runtime, "status", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(count(db, "SELECT count(*) AS n FROM operator_events WHERE kind = 'BATCH_VOIDED'")).toBe(1);
  });

  it("reports RECONCILED idempotently without another event", async () => {
    const { db, runtime } = await planned(2);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.OK);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("already RECONCILED");
    expect(count(db, "SELECT count(*) AS n FROM operator_events")).toBe(2);
  });

  it("refuses to reconcile without sealed import material while the batch is still IMPORTED", async () => {
    const { runtime } = await planned(2);
    expect(await run(runtime, "import", "--batch", BATCH)).toBe(EXIT.OK);
    const file = path.join(batchDir(home, BATCH), IMPORT_MATERIAL_FILE);
    const { unlinkSync } = await import("node:fs");
    unlinkSync(file);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("cannot be verified");
  });

  it("refuses non-synthetic batch IDs and missing plans", async () => {
    const { runtime } = await planned(1);
    expect(await run(runtime, "import", "--batch", "B2026-1")).toBe(EXIT.REFUSED);
    expect(await run(runtime, "import", "--batch", "B0-2")).toBe(EXIT.NOT_READY);
    expect(await run(runtime, "reconcile", "--batch", BATCH)).toBe(EXIT.NOT_READY);
  });

  it("cleans up local artifacts only on --yes and leaves database rows", async () => {
    const { db, runtime } = await planned(1);
    expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--batch", "B0-2")).toBe(EXIT.OK);
    expect(await run(runtime, "cleanup", "--batch", "B0-2")).toBe(EXIT.OK);
    expect(existsSync(batchDir(home, "B0-2"))).toBe(true);
    expect(await run(runtime, "cleanup", "--batch", "B0-2", "--yes")).toBe(EXIT.OK);
    expect(existsSync(batchDir(home, "B0-2"))).toBe(false);
    expect(count(db, "SELECT count(*) AS n FROM batches WHERE batch_id = 'B0-2'")).toBe(1);
    expect(await run(runtime, "list")).toBe(EXIT.OK);
    expect(readFileSync(path.join(batchDir(home, BATCH), "plan.json"), "utf8")).toContain('"purpose": "SYNTHETIC"');
  });
});
