import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { batchDir, readActivationInserts, readPlan } from "../../../scripts/operator/artifacts.ts";
import { main } from "../../../scripts/operator/cli.ts";
import { toBytes } from "../../../scripts/operator/db/port.ts";
import { cardEventStatement, voidStatement } from "../../../scripts/operator/db/queries.ts";
import { EXIT } from "../../../scripts/operator/errors.ts";
import { withFaults } from "../../../scripts/operator/faults.ts";
import { loadArtifactKey, loadPepper } from "../../../scripts/operator/home.ts";
import { readJournal } from "../../../scripts/operator/journal.ts";
import { decide } from "../../../scripts/operator/lifecycle.ts";
import { REASON_CODES, parseReason } from "../../../scripts/operator/reasons.ts";
import { type MemoryDb, fastDerive, memoryOperatorDb, removeTemp, tempHome, testRuntime } from "../../support/operator";

/**
 * Slice 3C manufacturing workflow on in-memory SQLite with every migration: QA, issue,
 * quarantine, suspend, unsuspend, retire and void through operator events; duplicates, invalid
 * transitions, replays, permanent retirement, uncertain outcomes and the incomplete-import drill.
 * Synthetic data only.
 */
let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => removeTemp(home));

type Runtime = ReturnType<typeof testRuntime>;
const run = (runtime: Runtime, ...argv: string[]) => main(argv, runtime);
const count = (db: MemoryDb, sql: string, ...params: string[]) => (db.raw.prepare(sql).get(...params) as { n: number }).n;
const card = (db: MemoryDb, cardId: string) =>
  db.raw
    .prepare("SELECT lifecycle, status, qa_result, suspended, auth_epoch, revision, issued_at IS NOT NULL AS issued, retired_at IS NOT NULL AS retired FROM cards WHERE card_id = ?")
    .get(cardId) as { lifecycle: string; status: string; qa_result: string | null; suspended: number; auth_epoch: number; revision: number; issued: number; retired: number };
const events = (db: MemoryDb, cardId: string) =>
  (db.raw.prepare("SELECT kind FROM operator_events WHERE card_id = ? ORDER BY event_id").all(cardId) as { kind: string }[]).map((e) => e.kind);
const eventCount = (db: MemoryDb) => count(db, "SELECT count(*) AS n FROM operator_events");

/** A reconciled synthetic batch B0-1 with `n` cards; returns its sorted card IDs. */
async function reconciled(n = 4) {
  const db = memoryOperatorDb();
  const runtime = testRuntime(db, home);
  expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", String(n), "--batch", "B0-1")).toBe(EXIT.OK);
  const plan = await readPlan(home, "B0-1");
  return { db, runtime, ids: plan.cardIds };
}

function idAt(ids: readonly string[], index: number): string {
  const id = ids[index];
  if (id === undefined) throw new Error(`no card ${index}`);
  return id;
}

function insertSession(db: MemoryDb, cardId: string, seed: number): void {
  const { auth_epoch } = card(db, cardId);
  db.raw.prepare("INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?, ?, ?, 4102444800)").run(new Uint8Array(32).fill(seed), cardId, auth_epoch);
}

describe("manufacturing workflow through operator events", () => {
  it("takes cards through QA pass and fail, quarantine, issue, suspend, unsuspend and retire", async () => {
    const { db, runtime, ids } = await reconciled(4);
    const [a, b, c, d] = [idAt(ids, 0), idAt(ids, 1), idAt(ids, 2), idAt(ids, 3)];

    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", `${a},${b}`, "--result", "pass")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "PROVISIONED", qa_result: "PASSED" });
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "ISSUED", status: "UNCLAIMED", issued: 1, suspended: 0, auth_epoch: 1, revision: 1 });

    insertSession(db, a, 1);
    expect(await run(runtime, "suspend", "--batch", "B0-1", "--card", a, "--reason", "ABUSE_REPORT")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "ISSUED", suspended: 1, auth_epoch: 2, revision: 2 });
    expect(count(db, "SELECT count(*) AS n FROM sessions")).toBe(0);
    expect(await run(runtime, "unsuspend", "--batch", "B0-1", "--card", a, "--reason", "REVIEW_CLEARED")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ suspended: 0, auth_epoch: 2, revision: 3 });

    // QA failure quarantines; a fresh pass allows issue again.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", c, "--result", "fail", "--reason", "QR_UNREADABLE")).toBe(EXIT.OK);
    expect(card(db, c)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "FAILED" });
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", c)).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", c, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", c)).toBe(EXIT.OK);
    expect(card(db, c)).toMatchObject({ lifecycle: "ISSUED", qa_result: "PASSED" });

    // Quarantine clears an earlier pass; retirement from quarantine.
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", b, "--reason", "INSERT_DAMAGED")).toBe(EXIT.OK);
    expect(card(db, b)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: null });
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", b, "--reason", "QA_UNRECOVERABLE", "--yes")).toBe(EXIT.OK);
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", a, "--reason", "RETURNED", "--yes")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "RETIRED", issued: 1, retired: 1, auth_epoch: 3 });

    expect(events(db, a)).toEqual(["QA_PASSED", "CARD_ISSUED", "CARD_SUSPENDED", "CARD_UNSUSPENDED", "CARD_RETIRED"]);
    expect(events(db, b)).toEqual(["QA_PASSED", "CARD_QUARANTINED", "CARD_RETIRED"]);
    expect(events(db, c)).toEqual(["QA_FAILED", "QA_PASSED", "CARD_ISSUED"]);
    expect(events(db, d)).toEqual([]);
    expect(db.raw.prepare("SELECT DISTINCT actor FROM operator_events").all()).toEqual([{ actor: "op-synthetic" }]);
    expect(db.raw.prepare("SELECT reason_code FROM operator_events WHERE card_id = ? ORDER BY event_id").all(a)).toEqual([
      { reason_code: null },
      { reason_code: null },
      { reason_code: "ABUSE_REPORT" },
      { reason_code: "REVIEW_CLEARED" },
      { reason_code: "RETURNED" },
    ]);

    expect(await run(runtime, "cards", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(await run(runtime, "cards", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain(`${a}  RETIRED · QA PASSED · was issued`);
    expect(await run(runtime, "list")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("RECONCILED 4/4 cards, 1 PROVISIONED, 1 ISSUED, 2 RETIRED");
  });

  it("records nothing on dry runs and without --yes for retirement", async () => {
    const { db, runtime, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    const before = eventCount(db);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass", "--dry-run")).toBe(EXIT.OK);
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", a, "--reason", "DESTROYED")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("add --yes");
    expect(eventCount(db)).toBe(before);
    expect(card(db, a)).toMatchObject({ lifecycle: "PROVISIONED", qa_result: null });
  });

  it("reports repeated operations as no change and records no second event", async () => {
    const { db, runtime, ids } = await reconciled(3);
    const [a, b, c] = [idAt(ids, 0), idAt(ids, 1), idAt(ids, 2)];
    const twice = async (...argv: string[]) => {
      expect(await run(runtime, ...argv)).toBe(EXIT.OK);
      const after = eventCount(db);
      expect(await run(runtime, ...argv)).toBe(EXIT.OK);
      expect(eventCount(db), argv.join(" ")).toBe(after);
    };
    await twice("qa", "--batch", "B0-1", "--card", a, "--result", "pass");
    await twice("issue-card", "--batch", "B0-1", "--card", a);
    await twice("suspend", "--batch", "B0-1", "--card", a, "--reason", "SECURITY_REVIEW");
    await twice("unsuspend", "--batch", "B0-1", "--card", a, "--reason", "REVIEW_CLEARED");
    await twice("qa", "--batch", "B0-1", "--card", b, "--result", "fail", "--reason", "NFC_NO_READ");
    await twice("quarantine", "--batch", "B0-1", "--card", c, "--reason", "HELD_FOR_REVIEW");
    await twice("retire", "--batch", "B0-1", "--card", c, "--reason", "DESTROYED", "--yes");
    expect(runtime.io.text()).toContain("no change, already ISSUED");
    expect(runtime.io.text()).toContain("no change, already RETIRED (permanent)");
    // A list that mixes done and new cards records only the new ones.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", `${a},${b}`, "--result", "pass")).toBe(EXIT.CONFLICT);
    expect(events(db, b)).toEqual(["QA_FAILED"]);
  });

  it.each([
    ["issue without QA", ["issue-card"], "issue requires a passed QA"],
    ["suspend a PROVISIONED card", ["suspend", "--reason", "ABUSE_REPORT"], "only ISSUED cards can be suspended"],
    ["unsuspend a PROVISIONED card", ["unsuspend", "--reason", "REVIEW_CLEARED"], "only ISSUED cards can be unsuspended"],
  ])("refuses an invalid transition: %s", async (_label, argv, message) => {
    const { db, runtime, ids } = await reconciled(1);
    const before = eventCount(db);
    const [command, ...rest] = argv as [string, ...string[]];
    expect(await run(runtime, command, "--batch", "B0-1", "--card", idAt(ids, 0), ...rest)).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain(message);
    expect(eventCount(db)).toBe(before);
  });

  it("refuses QA, issue and quarantine where the lifecycle forbids them", async () => {
    const { db, runtime, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    const before = eventCount(db);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "LED_FAULT")).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", a, "--reason", "DUPLICATE_UNIT")).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("never quarantined");
    expect(eventCount(db)).toBe(before);
  });

  it("refuses to quarantine a QUARANTINED card whose retest passed, and holds it only through a failed QA", async () => {
    const { db, runtime, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    // Output of the commands run after a mark (text() lists all output lines before all errors).
    const markIo = () => [runtime.io.lines.length, runtime.io.errors.length] as const;
    const since = ([lines, errors]: readonly [number, number]) => [...runtime.io.lines.slice(lines), ...runtime.io.errors.slice(errors)].join("\n");

    // 1. QA fail quarantines the card.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "NFC_NO_READ")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "FAILED" });
    // 2. The retest passes: still QUARANTINED, but issuable.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "PASSED" });

    // 3. A new quarantine is refused (exit 6), records nothing, never claims success or a cleared pass,
    //    and names the failed-QA command with the same reason.
    const before = eventCount(db);
    let mark = markIo();
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", a, "--reason", "INSERT_DAMAGED")).toBe(EXIT.CONFLICT);
    const refusal = since(mark);
    expect(refusal).toContain("latest QA result is PASSED, so it can still be issued");
    expect(refusal).toContain("the pass has NOT been cleared");
    expect(refusal).toContain("Nothing was recorded");
    expect(refusal).toContain(`npm run operator:qa -- --batch B0-1 --card ${a} --result fail --reason INSERT_DAMAGED`);
    expect(refusal).not.toMatch(/no change|recorded \(event|QA cleared/);
    expect(eventCount(db)).toBe(before);
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "PASSED" });
    // The dry run gives the same refusal instead of describing a quarantine that would never apply.
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", a, "--reason", "HELD_FOR_REVIEW", "--dry-run")).toBe(EXIT.CONFLICT);
    // The database refuses the event too, should a tool ever send it.
    await expect(db.batch([cardEventStatement({ kind: "CARD_QUARANTINED", batchId: "B0-1", cardId: a, actor: "op-synthetic", reasonCode: "INSERT_DAMAGED" })])).rejects.toThrow(
      "card event is not allowed in the current state",
    );
    expect(eventCount(db)).toBe(before);

    // 4. The suggested failed QA holds the card.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "INSERT_DAMAGED")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "FAILED" });
    // Quarantining it now is a true repeat: the card is already held.
    mark = markIo();
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", a, "--reason", "INSERT_DAMAGED")).toBe(EXIT.OK);
    expect(since(mark)).toContain("no change, already QUARANTINED (QA FAILED); issue stays blocked until a fresh QA pass");

    // 5. Issue is refused, by the tool and by the database, until a fresh QA pass.
    mark = markIo();
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.CONFLICT);
    expect(since(mark)).toContain("issue requires a passed QA (QUARANTINED, QA FAILED)");
    await expect(db.batch([cardEventStatement({ kind: "CARD_ISSUED", batchId: "B0-1", cardId: a, actor: "op-synthetic", reasonCode: null })])).rejects.toThrow(
      "card event is not allowed in the current state",
    );
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "FAILED", issued: 0 });
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "ISSUED", qa_result: "PASSED", issued: 1 });
    expect(events(db, a)).toEqual(["QA_FAILED", "QA_PASSED", "QA_FAILED", "QA_PASSED", "CARD_ISSUED"]);
  });

  it("offers a failed-QA reason for every quarantine reason", () => {
    for (const code of REASON_CODES.CARD_QUARANTINED) expect(parseReason("QA_FAILED", code)).toBe(code);
  });

  it("refuses QA and issue before reconciliation and in a void batch", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "2", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(await run(runtime, "import", "--batch", "B0-1")).toBe(EXIT.OK);
    const ids = (await readPlan(home, "B0-1")).cardIds;
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 0), "--result", "pass")).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("QA requires a RECONCILED batch (batch is IMPORTED)");
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 0), "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "PRINT_FAILED", "--yes")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", idAt(ids, 0))).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 1), "--result", "pass")).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("batch is VOID");
    // Retiring units of a void batch stays possible.
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", idAt(ids, 1), "--reason", "BATCH_VOIDED", "--yes")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM cards WHERE lifecycle = 'ISSUED'")).toBe(0);
  });

  it("relies on the database when the tool's read is stale: the trigger refuses and nothing changes", async () => {
    const { db, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    // The card reads as QA PASSED, but the database still holds no QA result.
    const stale: MemoryDb = {
      ...db,
      first: async (sql, ...params) => {
        const row = await db.first(sql, ...params);
        return row && sql.includes("FROM cards c JOIN batches b") ? { ...row, qa_result: "PASSED" } : row;
      },
    };
    const runtime = testRuntime(stale, home);
    const before = eventCount(db);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("refused by the database (card event is not allowed in the current state)");
    expect(eventCount(db)).toBe(before);
    expect(card(db, a)).toMatchObject({ lifecycle: "PROVISIONED", qa_result: null });
  });

  it("validates reason codes against the reviewed list and never accepts free text", async () => {
    const { db, runtime, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    const before = eventCount(db);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "NGUYEN_VAN_A")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "bad reason")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass", "--reason", "NFC_NO_READ")).toBe(EXIT.USAGE);
    expect(await run(runtime, "quarantine", "--batch", "B0-1", "--card", a, "--reason", "NFC_NO_READ")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "maybe")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", "0OIL11", "--result", "pass")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", `${a},${a}`, "--result", "pass")).toBe(EXIT.USAGE);
    expect(await run(runtime, "void", "--batch", "B0-1", "--yes")).toBe(EXIT.USAGE);
    expect(eventCount(db)).toBe(before);
    for (const [kind, codes] of Object.entries(REASON_CODES)) {
      for (const code of codes) expect(parseReason(kind as keyof typeof REASON_CODES, code)).toBe(code);
    }
  });

  it("accepts lowercase card IDs and refuses cards outside the named batch", async () => {
    const { db, runtime, ids } = await reconciled(1);
    expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--batch", "B0-2")).toBe(EXIT.OK);
    const other = idAt((await readPlan(home, "B0-2")).cardIds, 0);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 0).toLowerCase(), "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", other, "--result", "pass")).toBe(EXIT.USAGE);
    expect(runtime.io.text()).toContain(`belongs to batch B0-2, not B0-1`);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", "ZZZZZZ", "--result", "pass")).toBe(EXIT.USAGE);
    expect(await run(runtime, "qa", "--batch", "B2026-1", "--card", other, "--result", "pass")).toBe(EXIT.REFUSED);
    // The database also refuses an event that names the wrong batch.
    await expect(db.batch([cardEventStatement({ kind: "QA_PASSED", batchId: "B0-1", cardId: other, actor: "op-test", reasonCode: null })])).rejects.toThrow(
      /card does not belong to the named batch/,
    );
  });

  it("never touches a card whose batch purpose is not SYNTHETIC", async () => {
    const { db, runtime } = await reconciled(1);
    db.raw.exec(`INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-9', 'VL-SC1', '1.0', 'PROTOTYPE', 1, zeroblob(32))`);
    db.raw.exec("INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'B0-9')");
    db.raw.exec("INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-test', 'BATCH_IMPORTED', 'B0-9')");
    db.raw.exec("INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-test', 'BATCH_RECONCILED', 'B0-9')");
    const before = eventCount(db);
    expect(await run(runtime, "qa", "--batch", "B0-9", "--card", "7A7A7A", "--result", "pass")).toBe(EXIT.REFUSED);
    expect(await run(runtime, "retire", "--batch", "B0-9", "--card", "7A7A7A", "--reason", "DESTROYED", "--yes")).toBe(EXIT.REFUSED);
    expect(await run(runtime, "void", "--batch", "B0-9", "--reason", "SYNTHETIC_DRILL", "--yes")).toBe(EXIT.REFUSED);
    expect(await run(runtime, "cards", "--batch", "B0-9")).toBe(EXIT.REFUSED);
    expect(eventCount(db)).toBe(before);
  });
});

describe("replay attempts", () => {
  it("refuses replayed event statements in the database itself", async () => {
    const { db, runtime, ids } = await reconciled(2);
    const [a, b] = [idAt(ids, 0), idAt(ids, 1)];
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    expect(await run(runtime, "suspend", "--batch", "B0-1", "--card", a, "--reason", "ABUSE_REPORT")).toBe(EXIT.OK);
    const replay = (kind: Parameters<typeof cardEventStatement>[0]["kind"], cardId: string, reasonCode: string | null) =>
      db.batch([cardEventStatement({ kind, batchId: "B0-1", cardId, actor: "op-synthetic", reasonCode })]);
    const before = eventCount(db);
    await expect(replay("CARD_ISSUED", a, null)).rejects.toThrow(/card event is not allowed/);
    await expect(replay("CARD_SUSPENDED", a, "ABUSE_REPORT")).rejects.toThrow(/card event is not allowed/);
    await expect(db.batch([{ sql: "INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-synthetic', 'BATCH_RECONCILED', 'B0-1')", params: [] }])).rejects.toThrow(
      /batch event is not allowed/,
    );
    expect(eventCount(db)).toBe(before);

    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes")).toBe(EXIT.CONFLICT);
    await expect(db.batch([voidStatement("B0-1", "op-synthetic", "SYNTHETIC_DRILL")])).rejects.toThrow(/batch event is not allowed/);
    expect(card(db, b)).toMatchObject({ lifecycle: "PROVISIONED" });
  });

  it("refuses to replay an import after reconciliation and after a void, by journal and by database", async () => {
    const { db, runtime } = await reconciled(1);
    expect(await run(runtime, "import", "--batch", "B0-1")).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "import", "--batch", "B0-1", "--after-review")).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "PRINT_FAILED", "--yes")).toBe(EXIT.OK);
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "PRINT_FAILED", "--yes")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM operator_events WHERE kind = 'BATCH_VOIDED'")).toBe(1);
    expect(await run(runtime, "import", "--batch", "B0-1")).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.REVIEW);
    expect(readJournal(batchDir(home, "B0-1")).map((e) => e.event).at(-1)).toBe("VOIDED");
    expect(await run(runtime, "status", "--batch", "B0-1")).toBe(EXIT.OK);
  });
});

describe("permanent retirement", () => {
  it("wipes credentials and sessions, keeps the tombstone and refuses every later change", async () => {
    const { db, runtime, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    const plan = await readPlan(home, "B0-1");
    const pin = readActivationInserts(home, plan, loadArtifactKey(home)).find((row) => row.cardId === a)?.pin ?? "";
    const pepper = loadPepper(home);
    const verifies = async () => {
      const row = db.raw.prepare("SELECT pin_hash, pin_salt FROM cards WHERE card_id = ?").get(a) as { pin_hash: Uint8Array; pin_salt: Uint8Array };
      const expected = await fastDerive(pin, toBytes(row.pin_salt) ?? new Uint8Array(), pepper);
      return Buffer.from(expected).equals(Buffer.from(toBytes(row.pin_hash) ?? new Uint8Array()));
    };
    expect(await verifies()).toBe(true);

    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    insertSession(db, a, 7);
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", a, "--reason", "CREDENTIAL_EXPOSED", "--yes")).toBe(EXIT.OK);
    expect(card(db, a)).toMatchObject({ lifecycle: "RETIRED", status: "UNCLAIMED", issued: 1, retired: 1, auth_epoch: 2 });
    expect(await verifies()).toBe(false);
    expect(count(db, "SELECT count(*) AS n FROM sessions")).toBe(0);

    const before = eventCount(db);
    for (const argv of [
      ["qa", "--result", "pass"],
      ["qa", "--result", "fail", "--reason", "PCB_DAMAGE"],
      ["issue-card"],
      ["quarantine", "--reason", "DUPLICATE_UNIT"],
      ["suspend", "--reason", "ABUSE_REPORT"],
      ["unsuspend", "--reason", "REVIEW_CLEARED"],
    ]) {
      const [command, ...rest] = argv as [string, ...string[]];
      expect(await run(runtime, command, "--batch", "B0-1", "--card", a, ...rest), argv.join(" ")).toBe(EXIT.CONFLICT);
    }
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", a, "--reason", "RETURNED", "--yes")).toBe(EXIT.OK);
    expect(eventCount(db)).toBe(before);
    expect(runtime.io.text()).toContain("retired cards are final");

    // The database refuses every way back.
    for (const kind of ["QA_PASSED", "CARD_ISSUED", "CARD_RETIRED"] as const) {
      await expect(db.batch([cardEventStatement({ kind, batchId: "B0-1", cardId: a, actor: "op-synthetic", reasonCode: kind === "CARD_RETIRED" ? "RETURNED" : null })])).rejects.toThrow(
        /card event is not allowed/,
      );
    }
    expect(() => db.raw.prepare("UPDATE cards SET tap_count = 0 WHERE card_id = ?").run(a)).toThrow(/retired cards are final|change only through operator events/);
    expect(() => db.raw.prepare("DELETE FROM cards WHERE card_id = ?").run(a)).toThrow(/cards are permanent/);
    db.raw.exec("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-8', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))");
    for (const verb of ["INSERT", "INSERT OR REPLACE", "INSERT OR IGNORE"]) {
      expect(() => db.raw.prepare(`${verb} INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?, zeroblob(32), zeroblob(16), 'B0-8')`).run(a)).toThrow(/card ID already exists/);
    }
    // A batch with a card that was ever issued can never be voided, even once that card is retired.
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes")).toBe(EXIT.CONFLICT);
    expect(count(db, "SELECT count(*) AS n FROM cards WHERE card_id = ?", a)).toBe(1);
    expect(eventCount(db)).toBe(before);
  });
});

describe("uncertain outcomes of card events", () => {
  it("trusts the read-back when the write committed but reported an error", async () => {
    const { db, ids } = await reconciled(1);
    const runtime = testRuntime(withFaults(db, { commitThenFail: true }), home);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 0), "--result", "pass")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("the read-back shows the event was recorded");
    expect(events(db, idAt(ids, 0))).toEqual(["QA_PASSED"]);
  });

  it("stops as UNCERTAIN when the read-back fails, never retries, and a later repeat is a no-op", async () => {
    const { db, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    const faulty = testRuntime(withFaults(db, { commitThenFail: true, failReadsAfterWrite: true }), home);
    expect(await run(faulty, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.REVIEW);
    expect(faulty.io.text()).toContain("UNCERTAIN");
    expect(faulty.io.text()).not.toMatch(/injected (read failure|lost acknowledgement)/);
    expect(events(db, a)).toEqual(["QA_PASSED"]);
    const steady = testRuntime(db, home);
    expect(await run(steady, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.OK);
    expect(steady.io.text()).toContain("no change");
    expect(events(db, a)).toEqual(["QA_PASSED"]);
  });

  it("stops before writing when the first read fails, and reports a refused write with a failed read-back as UNCERTAIN", async () => {
    const { db, ids } = await reconciled(1);
    const a = idAt(ids, 0);
    const unreadable: MemoryDb = {
      ...db,
      first: async () => {
        throw new Error("SQLITE_BUSY");
      },
    };
    expect(await run(testRuntime(unreadable, home), "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.REVIEW);
    let wrote = false;
    const refusing: MemoryDb = {
      ...db,
      batch: async () => {
        wrote = true;
        throw new Error("network timeout");
      },
      first: async (sql, ...params) => {
        if (wrote) throw new Error("network timeout");
        return db.first(sql, ...params);
      },
    };
    const runtime = testRuntime(refusing, home);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "pass")).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("UNCERTAIN");
    expect(runtime.io.text()).not.toContain("network timeout");
    expect(events(db, a)).toEqual([]);
  });

  it("reports a void whose read-back fails as UNCERTAIN, and the repeat as no change", async () => {
    const { db } = await reconciled(1);
    const faulty = testRuntime(withFaults(db, { commitThenFail: true, failReadsAfterWrite: true }), home);
    expect(await run(faulty, "void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes")).toBe(EXIT.REVIEW);
    expect(faulty.io.text()).toContain("UNCERTAIN");
    const steady = testRuntime(db, home);
    expect(await run(steady, "void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes")).toBe(EXIT.OK);
    expect(steady.io.text()).toContain("already VOID");
    expect(count(db, "SELECT count(*) AS n FROM operator_events WHERE kind = 'BATCH_VOIDED'")).toBe(1);
  });
});

describe("incomplete-import and uncertain-import drills", () => {
  it("drills an incomplete import, then completes it from the same plan after review", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "5", "--missing", "2")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("B0-1 stopped as expected");
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(3);
    expect(count(db, "SELECT count(*) AS n FROM operator_events")).toBe(0);
    const journal = () => readJournal(batchDir(home, "B0-1")).map((e) => e.event);
    expect(journal()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_UNCERTAIN"]);

    expect(await run(runtime, "status", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "import", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("complete it from the same plan");
    const ids = (await readPlan(home, "B0-1")).cardIds;
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", idAt(ids, 0), "--result", "pass")).toBe(EXIT.CONFLICT);

    expect(await run(runtime, "complete", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review", "--dry-run")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(3);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(5);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("nothing missing");
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(await run(runtime, "status", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(journal()).toEqual(["PLANNED", "IMPORT_STARTED", "IMPORT_UNCERTAIN", "STOPPED", "IMPORT_STARTED", "IMPORTED", "RECONCILED", "MATERIAL_REMOVED"]);
    expect(db.raw.prepare("SELECT kind, actor FROM operator_events ORDER BY event_id").all()).toEqual([
      { kind: "BATCH_IMPORTED", actor: "op-synthetic" },
      { kind: "BATCH_RECONCILED", actor: "op-synthetic" },
    ]);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.OK);
    expect(runtime.io.text()).toContain("already RECONCILED; nothing to complete");
  });

  it("completes a batch that has every card but lacks BATCH_IMPORTED", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "2", "--missing", "0")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(2);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.OK);
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.OK);
  });

  it("voids an incomplete batch instead of completing it", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "3", "--missing", "3")).toBe(EXIT.OK);
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "IMPORT_INCOMPLETE")).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "IMPORTED" });
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "IMPORT_INCOMPLETE", "--yes")).toBe(EXIT.OK);
    expect(db.raw.prepare("SELECT state FROM batches").get()).toEqual({ state: "VOID" });
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "status", "--batch", "B0-1")).toBe(EXIT.OK);
    expect(await run(runtime, "cleanup", "--batch", "B0-1", "--yes")).toBe(EXIT.OK);
    expect(existsSync(batchDir(home, "B0-1"))).toBe(false);
    expect(count(db, "SELECT count(*) AS n FROM batches")).toBe(1);
  });

  it("never completes a MISMATCH or a batch whose missing IDs exist elsewhere", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "3", "--missing", "1")).toBe(EXIT.OK);
    const ids = (await readPlan(home, "B0-1")).cardIds;
    const missing = ids.find((id) => count(db, "SELECT count(*) AS n FROM cards WHERE card_id = ?", id) === 0) ?? "";
    db.raw.exec("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-7', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))");
    db.raw.prepare("INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?, zeroblob(32), zeroblob(16), 'B0-7')").run(missing);
    expect(await run(runtime, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.CONFLICT);
    expect(count(db, "SELECT count(*) AS n FROM cards WHERE batch_id = 'B0-1'")).toBe(2);

    // A present card whose verifier differs from the sealed plan turns the batch into a MISMATCH.
    const home2 = tempHome();
    try {
      const db2 = memoryOperatorDb();
      const runtime2 = testRuntime(db2, home2);
      expect(await run(runtime2, "drill", "--scenario", "incomplete-import", "--count", "2", "--missing", "1")).toBe(EXIT.OK);
      db2.raw.exec("DROP TRIGGER cards_unissued_frozen");
      db2.raw.exec("UPDATE cards SET pin_hash = zeroblob(32)");
      expect(await run(runtime2, "complete", "--batch", "B0-1", "--after-review")).toBe(EXIT.REVIEW);
      expect(runtime2.io.text()).toContain("MISMATCH");
      expect(count(db2, "SELECT count(*) AS n FROM cards")).toBe(1);
    } finally {
      removeTemp(home2);
    }
  });

  it("drills an uncertain import and recovers with a reviewed reconcile, never a replay", async () => {
    const db = memoryOperatorDb();
    const runtime = testRuntime(db, home);
    expect(await run(runtime, "drill", "--scenario", "uncertain-import", "--count", "2")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM cards")).toBe(2);
    expect(await run(runtime, "import", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "import", "--batch", "B0-1", "--after-review")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "reconcile", "--batch", "B0-1")).toBe(EXIT.REVIEW);
    expect(await run(runtime, "reconcile", "--batch", "B0-1", "--after-review")).toBe(EXIT.OK);
    expect(count(db, "SELECT count(*) AS n FROM operator_events WHERE kind = 'BATCH_IMPORTED'")).toBe(1);
  });

  it("drills an uncertain card event, leaves the card held and recovers by repeating the command", async () => {
    const { db, runtime, ids } = await reconciled(2);
    const [a, b] = [idAt(ids, 0), idAt(ids, 1)];
    expect(await run(runtime, "drill", "--scenario", "uncertain-event", "--batch", "B0-1", "--card", a)).toBe(EXIT.OK);
    expect(events(db, a)).toEqual(["QA_FAILED"]);
    expect(db.raw.prepare("SELECT reason_code FROM operator_events WHERE card_id = ?").get(a)).toEqual({ reason_code: "SYNTHETIC_DRILL" });
    expect(card(db, a)).toMatchObject({ lifecycle: "QUARANTINED", qa_result: "FAILED" });
    expect(runtime.io.text()).toContain("held: issue-card is refused until a fresh QA pass");
    // The drill never leaves a card ready for issue.
    expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", a)).toBe(EXIT.CONFLICT);
    // Recovery: the repeat reports no change and records nothing.
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", a, "--result", "fail", "--reason", "SYNTHETIC_DRILL")).toBe(EXIT.OK);
    expect(events(db, a)).toEqual(["QA_FAILED"]);
    // The drill needs a PROVISIONED card without QA; anything else is refused before a write.
    const before = eventCount(db);
    expect(await run(runtime, "drill", "--scenario", "uncertain-event", "--batch", "B0-1", "--card", a)).toBe(EXIT.CONFLICT);
    expect(await run(runtime, "qa", "--batch", "B0-1", "--card", b, "--result", "pass")).toBe(EXIT.OK);
    expect(await run(runtime, "drill", "--scenario", "uncertain-event", "--batch", "B0-1", "--card", b)).toBe(EXIT.CONFLICT);
    expect(runtime.io.text()).toContain("needs a PROVISIONED card without QA in a RECONCILED batch");
    expect(eventCount(db)).toBe(before + 1);
    expect(card(db, b)).toMatchObject({ lifecycle: "PROVISIONED", qa_result: "PASSED" });
  });

  it("validates drill arguments before touching the environment and refuses the dev seed", async () => {
    const runtime = testRuntime(memoryOperatorDb(), home);
    expect(await run(runtime, "drill")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "flood")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "3", "--missing", "4")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "uncertain-import", "--missing", "1")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "uncertain-event", "--batch", "B0-1")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--card", "7A7A7A")).toBe(EXIT.USAGE);
    expect(await run(runtime, "drill", "--scenario", "uncertain-import", "--state", ".wrangler/dev-seed-state")).toBe(EXIT.REFUSED);
  });
});

describe("decision table", () => {
  const base = {
    cardId: "7A7A7A",
    batchId: "B0-1",
    purpose: "SYNTHETIC",
    batchState: "RECONCILED" as const,
    status: "UNCLAIMED",
    suspended: false,
    issued: false,
    retired: false,
    authEpoch: 1,
    revision: 1,
    lastEventId: null,
  };
  it("agrees with the lifecycle transitions in shared/card-state.ts", () => {
    const provisioned = { ...base, lifecycle: "PROVISIONED" as const, qaResult: null };
    expect(decide("retire", { ...provisioned, lifecycle: "RETIRED", retired: true }).kind).toBe("noop");
    expect(decide("qa-pass", { ...provisioned, lifecycle: "RETIRED", retired: true }).kind).toBe("refuse");
    expect(decide("issue", { ...provisioned, qaResult: "PASSED" }).kind).toBe("apply");
    expect(decide("issue", { ...provisioned, lifecycle: "QUARANTINED", qaResult: "PASSED" }).kind).toBe("apply");
    expect(decide("issue", { ...provisioned, lifecycle: "QUARANTINED", qaResult: "FAILED" }).kind).toBe("refuse");
    expect(decide("quarantine", { ...provisioned, batchState: "VOID" }).kind).toBe("apply");
    expect(decide("quarantine", { ...provisioned, qaResult: "PASSED" }).kind).toBe("apply");
    expect(decide("quarantine", { ...provisioned, lifecycle: "QUARANTINED", qaResult: "PASSED" }).kind).toBe("refuse");
    expect(decide("quarantine", { ...provisioned, lifecycle: "QUARANTINED", qaResult: "FAILED" }).kind).toBe("noop");
    expect(decide("quarantine", { ...provisioned, lifecycle: "QUARANTINED", qaResult: null }).kind).toBe("noop");
    expect(decide("retire", { ...provisioned, batchState: "IMPORTED" }).kind).toBe("apply");
  });
});

describe("output secrecy", () => {
  it("never prints a PIN, salt or verifier during the workflow and drills", async () => {
    const { db, runtime, ids } = await reconciled(3);
    const a = idAt(ids, 0);
    for (const argv of [
      ["qa", "--batch", "B0-1", "--card", ids.join(","), "--result", "pass"],
      ["issue-card", "--batch", "B0-1", "--card", a],
      ["suspend", "--batch", "B0-1", "--card", a, "--reason", "SYNTHETIC_DRILL"],
      ["retire", "--batch", "B0-1", "--card", a, "--reason", "SYNTHETIC_DRILL", "--yes"],
      ["cards", "--batch", "B0-1"],
      ["cards", "--batch", "B0-1", "--card", a],
      ["drill", "--scenario", "incomplete-import", "--count", "2", "--missing", "1"],
      ["complete", "--batch", "B0-2", "--after-review"],
    ]) {
      expect(await run(runtime, ...argv), argv.join(" ")).toBe(EXIT.OK);
    }
    const text = runtime.io.text();
    for (const batch of ["B0-1", "B0-2"]) {
      const plan = await readPlan(home, batch);
      for (const row of readActivationInserts(home, plan, loadArtifactKey(home))) expect(text).not.toMatch(new RegExp(`(?<![0-9])${row.pin}(?![0-9])`));
    }
    const rows = db.raw.prepare("SELECT pin_hash, pin_salt FROM cards").all() as { pin_hash: Uint8Array; pin_salt: Uint8Array }[];
    for (const row of rows) {
      expect(text).not.toContain(Buffer.from(row.pin_hash).toString("hex"));
      expect(text).not.toContain(Buffer.from(row.pin_salt).toString("hex"));
    }
  });
});
