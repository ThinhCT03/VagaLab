import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openLocalD1 } from "../../../scripts/operator/db/local-d1.ts";
import { REPO_ROOT } from "../../../scripts/operator/paths.ts";

/**
 * Slice 3C on a real local D1 through real processes: plain `node` runs the CLI (no loader) in
 * temporary directories only. Covers the manufacturing workflow, the drills and their recovery,
 * replay refusals, permanent retirement and the wrangler d1 export → restore rehearsal. The
 * preview and e2e databases are snapshotted before and after and must not change.
 */
const CLI = path.join(REPO_ROOT, "scripts", "operator", "cli.ts");
const PROTECTED = [path.join(REPO_ROOT, ".wrangler", "state"), path.join(REPO_ROOT, ".wrangler", "e2e-state")];

let scratch: string;
let home: string;
let state: string;
const transcript: string[] = [];

function snapshot(dir: string): string {
  if (!existsSync(dir)) return "absent";
  return readdirSync(dir, { recursive: true, withFileTypes: false })
    .map(String)
    .sort()
    .map((rel) => {
      const info = statSync(path.join(dir, rel));
      return `${rel}:${info.isDirectory() ? "d" : info.size}:${info.mtimeMs}`;
    })
    .join("\n");
}

function cli(...args: string[]) {
  const result = spawnSync(process.execPath, [CLI, ...args, "--state", state], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, VAGALAB_OPERATOR_HOME: home, NODE_NO_WARNINGS: "1" },
    timeout: 180_000,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  transcript.push(output);
  return { status: result.status, output };
}

function planIds(batchId: string): string[] {
  return (JSON.parse(readFileSync(path.join(home, "batches", batchId, "plan.json"), "utf8")) as { cardIds: string[] }).cardIds;
}

async function query<T>(sql: string, ...params: string[]): Promise<T[]> {
  const db = await openLocalD1(state);
  try {
    return (await db.all(sql, ...params)) as T[];
  } finally {
    await db.close();
  }
}

let before: string[] = [];
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "vagalab-operator-3c-"));
  home = path.join(scratch, "home");
  state = path.join(scratch, "state");
  before = PROTECTED.map(snapshot);
});

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe("slice 3C workflow on a real local D1", () => {
  it(
    "runs QA, issue, suspend, unsuspend, quarantine and retire as operator events",
    async () => {
      expect(cli("init").status).toBe(0);
      expect(cli("issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "3").status).toBe(0);
      const [a, b, c] = planIds("B0-1") as [string, string, string];

      expect(cli("qa", "--batch", "B0-1", "--card", `${a},${b}`, "--result", "pass").output).toContain("2 recorded, 0 unchanged");
      expect(cli("qa", "--batch", "B0-1", "--card", c, "--result", "fail", "--reason", "NFC_NO_READ").status).toBe(0);
      expect(cli("issue-card", "--batch", "B0-1", "--card", c).status).toBe(6);
      expect(cli("issue-card", "--batch", "B0-1", "--card", a).status).toBe(0);
      expect(cli("issue-card", "--batch", "B0-1", "--card", a).output).toContain("no change, already ISSUED");
      expect(cli("suspend", "--batch", "B0-1", "--card", a, "--reason", "SYNTHETIC_DRILL").status).toBe(0);
      expect(cli("unsuspend", "--batch", "B0-1", "--card", a, "--reason", "SYNTHETIC_DRILL").status).toBe(0);
      expect(cli("quarantine", "--batch", "B0-1", "--card", b, "--reason", "HELD_FOR_REVIEW").status).toBe(0);
      expect(cli("retire", "--batch", "B0-1", "--card", a, "--reason", "SYNTHETIC_DRILL", "--yes").status).toBe(0);
      expect(cli("qa", "--batch", "B0-1", "--card", a, "--result", "pass").status).toBe(6);
      expect(cli("void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes").status).toBe(6);

      const cards = await query<{ card_id: string; lifecycle: string; qa_result: string | null; suspended: number; auth_epoch: number; revision: number }>(
        "SELECT card_id, lifecycle, qa_result, suspended, auth_epoch, revision FROM cards ORDER BY card_id",
      );
      expect(cards).toEqual([
        { card_id: a, lifecycle: "RETIRED", qa_result: "PASSED", suspended: 0, auth_epoch: 3, revision: 4 },
        { card_id: b, lifecycle: "QUARANTINED", qa_result: null, suspended: 0, auth_epoch: 1, revision: 1 },
        { card_id: c, lifecycle: "QUARANTINED", qa_result: "FAILED", suspended: 0, auth_epoch: 1, revision: 1 },
      ]);
      const kinds = await query<{ kind: string }>("SELECT kind FROM operator_events WHERE card_id = ?1 ORDER BY event_id", a);
      expect(kinds.map((k) => k.kind)).toEqual(["QA_PASSED", "CARD_ISSUED", "CARD_SUSPENDED", "CARD_UNSUSPENDED", "CARD_RETIRED"]);
      // D1 itself refuses a way back for the retired card and reuse of its ID.
      const db = await openLocalD1(state);
      try {
        await expect(db.batch([{ sql: "INSERT INTO operator_events (actor, kind, card_id) VALUES ('op-check', 'QA_PASSED', ?1)", params: [a] }])).rejects.toThrow(
          /card event is not allowed/,
        );
        await expect(db.batch([{ sql: "DELETE FROM cards WHERE card_id = ?1", params: [a] }])).rejects.toThrow(/cards are permanent/);
      } finally {
        await db.close();
      }
      const view = cli("cards", "--batch", "B0-1", "--card", a);
      expect(view.status).toBe(0);
      expect(view.output).toContain("CARD_RETIRED  op-synthetic  SYNTHETIC_DRILL");
    },
    400_000,
  );

  it(
    "drills an incomplete import and recovers by completing it from the same plan",
    async () => {
      const drill = cli("drill", "--scenario", "incomplete-import", "--count", "3", "--missing", "1");
      expect(drill.status).toBe(0);
      expect(drill.output).toContain("B0-2 stopped as expected");
      expect(drill.output).toContain("IMPORTED · 2/3 cards · BATCH_IMPORTED missing");
      expect(cli("status", "--batch", "B0-2").status).toBe(5);
      expect(cli("import", "--batch", "B0-2").status).toBe(5);
      expect(cli("reconcile", "--batch", "B0-2").status).toBe(5);
      expect(cli("complete", "--batch", "B0-2").status).toBe(5);
      expect(cli("complete", "--batch", "B0-2", "--after-review").status).toBe(0);
      expect(cli("reconcile", "--batch", "B0-2").status).toBe(0);
      expect(await query("SELECT state, (SELECT count(*) FROM cards WHERE batch_id = 'B0-2') AS cards FROM batches WHERE batch_id = 'B0-2'")).toEqual([
        { state: "RECONCILED", cards: 3 },
      ]);

      // An uncertain card event on the completed batch: the drill leaves the card held (failed QA),
      // the repeat reports no change, and the card cannot be issued.
      const card = planIds("B0-2")[0] ?? "";
      expect(cli("drill", "--scenario", "uncertain-event", "--batch", "B0-2", "--card", card).status).toBe(0);
      expect(cli("qa", "--batch", "B0-2", "--card", card, "--result", "fail", "--reason", "SYNTHETIC_DRILL").output).toContain("no change");
      expect(cli("issue-card", "--batch", "B0-2", "--card", card).status).toBe(6);
      expect(await query("SELECT kind, reason_code FROM operator_events WHERE card_id = ?1", card)).toEqual([{ kind: "QA_FAILED", reason_code: "SYNTHETIC_DRILL" }]);
      expect(await query("SELECT lifecycle, qa_result FROM cards WHERE card_id = ?1", card)).toEqual([{ lifecycle: "QUARANTINED", qa_result: "FAILED" }]);
    },
    400_000,
  );

  it(
    "drills an uncertain import, refuses its replay and voids an incomplete batch",
    async () => {
      expect(cli("drill", "--scenario", "uncertain-import", "--count", "1").status).toBe(0);
      expect(cli("import", "--batch", "B0-3", "--after-review").status).toBe(5);
      expect(cli("reconcile", "--batch", "B0-3", "--after-review").status).toBe(0);

      expect(cli("drill", "--scenario", "incomplete-import", "--count", "2", "--missing", "2").status).toBe(0);
      expect(cli("void", "--batch", "B0-4", "--reason", "IMPORT_INCOMPLETE", "--yes").status).toBe(0);
      expect(cli("void", "--batch", "B0-4", "--reason", "IMPORT_INCOMPLETE", "--yes").output).toContain("already VOID");
      expect(cli("status", "--batch", "B0-4").status).toBe(0);
      expect(cli("import", "--batch", "B0-4", "--after-review").status).toBe(6);
      expect(await query("SELECT batch_id, state FROM batches ORDER BY batch_id")).toEqual([
        { batch_id: "B0-1", state: "RECONCILED" },
        { batch_id: "B0-2", state: "RECONCILED" },
        { batch_id: "B0-3", state: "RECONCILED" },
        { batch_id: "B0-4", state: "VOID" },
      ]);
    },
    400_000,
  );

  it(
    "exports with wrangler d1 export and restores an identical database into a separate temporary state",
    async () => {
      const temps = () => readdirSync(tmpdir()).filter((name) => name.startsWith("vagalab-restore-"));
      const existing = new Set(temps());
      const eventsBefore = await query("SELECT count(*) AS n FROM operator_events");
      const rehearsal = cli("rehearse-restore");
      expect(rehearsal.status).toBe(0);
      expect(rehearsal.output).toContain("31 triggers · identical");
      expect(rehearsal.output).toMatch(/cards \.+ 7 rows · identical/);
      expect(rehearsal.output).toContain("5/5 forbidden writes refused");
      expect(rehearsal.output).toContain("PASSED: the export restores to an identical database");
      expect(rehearsal.output).not.toContain("DIFFERENT");
      expect(temps().filter((name) => !existing.has(name))).toEqual([]);
      expect(await query("SELECT count(*) AS n FROM operator_events")).toEqual(eventsBefore);
    },
    400_000,
  );

  it("never decrypts inserts of a void batch or a retired card", () => {
    const retired = planIds("B0-1")[0] ?? "";
    const inserts = (batch: string) => {
      const target = path.join(scratch, `inserts-check-${batch}.csv`);
      const result = cli("inserts", "--batch", batch, "--decrypt-to", target);
      return { ...result, target };
    };
    const voided = inserts("B0-4");
    expect(voided.status).toBe(3);
    expect(voided.output).toContain("B0-4 is VOID");
    expect(existsSync(voided.target)).toBe(false);
    const first = inserts("B0-1");
    expect(first.status).toBe(0);
    expect(first.output).toContain("1 RETIRED card");
    const ids = readFileSync(first.target, "utf8").split("\n").slice(2).filter(Boolean).map((line) => line.split(",")[0]);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(retired);
  }, 120_000);

  it("never printed a PIN and left the preview and browser test databases untouched", () => {
    const pins: string[] = [];
    for (const batch of ["B0-1", "B0-2", "B0-3"]) {
      const target = path.join(scratch, `inserts-${batch}.csv`);
      const result = spawnSync(process.execPath, [CLI, "inserts", "--batch", batch, "--decrypt-to", target, "--state", state], {
        cwd: REPO_ROOT,
        encoding: "utf8",
        env: { ...process.env, VAGALAB_OPERATOR_HOME: home, NODE_NO_WARNINGS: "1" },
      });
      expect(result.status).toBe(0);
      pins.push(...readFileSync(target, "utf8").split("\n").slice(2).filter(Boolean).map((line) => line.split(",")[1] ?? ""));
    }
    // 7 cards across the three batches, minus the retired one in B0-1.
    expect(pins.length).toBe(6);
    for (const pin of pins) for (const output of transcript) expect(output).not.toMatch(new RegExp(`(?<![0-9])${pin}(?![0-9])`));
    expect(PROTECTED.map(snapshot)).toEqual(before);
  }, 120_000);
});
