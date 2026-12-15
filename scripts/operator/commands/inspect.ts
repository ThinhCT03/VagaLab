import { existsSync } from "node:fs";
import { type Flags, parseBatchId, requireFlag, stringFlag } from "../args.ts";
import { artifactFiles, batchDir, hasImportMaterial, localBatchIds, readImportMaterial, readPlan } from "../artifacts.ts";
import { evaluate } from "../assess.ts";
import { bytesToHex } from "../db/port.ts";
import { type BatchListRow, listBatches, readObservation } from "../db/queries.ts";
import { EXIT } from "../errors.ts";
import { loadArtifactKey, requireHome } from "../home.ts";
import { journalState } from "../journal.ts";
import { field, heading, note, shortHash } from "../output.ts";
import { resolveOperatorHome, resolveStateDir } from "../paths.ts";
import { type Runtime, withDb } from "../runtime.ts";

/** Read-only: compares the local plan with the database and reports. Never writes anything. */
export async function runStatus(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const dir = batchDir(home, batchId);
  const hasPlan = existsSync(dir) && artifactFiles(home, batchId).includes("plan.json");

  return withDb(runtime, stateDir, async (db) => {
    const observation = await readObservation(db, batchId);
    heading(io, `status ${batchId}`);
    field(io, "target", db.label);
    if (observation.kind === "found") {
      const { batch, cards } = observation;
      const lifecycles = new Map<string, number>();
      for (const card of cards) lifecycles.set(card.lifecycle, (lifecycles.get(card.lifecycle) ?? 0) + 1);
      field(io, "database", `${batch.state} · purpose ${batch.purpose} · ${batch.sku} rev ${batch.hwRevision}`);
      field(io, "cards", `${cards.length}/${batch.plannedCount} · ${[...lifecycles].map(([k, v]) => `${v} ${k}`).join(", ") || "none"}`);
      field(io, "import event", observation.importRecorded ? "BATCH_IMPORTED recorded" : "missing");
      field(io, "stored manifest", `sha256 ${shortHash(bytesToHex(batch.manifestSha256))}`);
    } else {
      field(io, "database", "no such batch (read succeeded, no row)");
    }
    if (!hasPlan) {
      field(io, "local plan", "none in the operator home");
      return observation.kind === "found" ? EXIT.REVIEW : EXIT.NOT_READY;
    }
    const plan = await readPlan(home, batchId);
    const journal = journalState(dir);
    const material = hasImportMaterial(home, batchId) ? readImportMaterial(home, plan, loadArtifactKey(home)) : null;
    const verdict = await evaluate(plan, observation, material);
    field(io, "local journal", journal ?? "missing");
    field(io, "plan manifest", `sha256 ${shortHash(plan.manifestSha256)}`);
    field(io, "artifacts", artifactFiles(home, batchId).join(", "));
    field(io, "assessment", verdict.assessment);
    for (const problem of verdict.problems) note(io, `problem: ${problem}`);
    const fine =
      verdict.assessment === "RECONCILED" ||
      (verdict.assessment === "COMMITTED" && journal === "IMPORTED") ||
      (verdict.assessment === "ABSENT" && journal === "PLANNED") ||
      (verdict.assessment === "VOID" && journal === "VOIDED");
    if (!fine) note(io, "stop: review before any further step (see docs/OPERATOR.md, failure handling)");
    return fine ? EXIT.OK : EXIT.REVIEW;
  });
}

function laterLifecycles(row: BatchListRow): string {
  const parts = [
    [row.issued, "ISSUED"],
    [row.quarantined, "QUARANTINED"],
    [row.retired, "RETIRED"],
  ].filter(([n]) => Number(n) > 0);
  return parts.map(([n, label]) => `, ${n} ${label}`).join("");
}

export async function runList(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  return withDb(runtime, stateDir, async (db) => {
    const rows = await listBatches(db);
    const local = new Set(localBatchIds(home));
    heading(io, `batches in ${db.label}`);
    if (rows.length === 0) note(io, "no batches in the database");
    for (const row of rows) {
      const journal = local.has(row.batchId) ? journalState(batchDir(home, row.batchId)) ?? "?" : "no local artifacts";
      note(
        io,
        `${row.batchId.padEnd(8)} ${row.sku} rev ${row.hwRevision}  ${row.purpose}  ${row.state.padEnd(10)} ${row.cardCount}/${row.plannedCount} cards, ${row.provisioned} PROVISIONED${laterLifecycles(row)}  journal: ${journal}`,
      );
      local.delete(row.batchId);
    }
    for (const batchId of [...local].sort()) {
      note(io, `${batchId.padEnd(8)} not in this database  journal: ${journalState(batchDir(home, batchId)) ?? "?"}`);
    }
    return EXIT.OK;
  });
}
