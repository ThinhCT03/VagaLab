import { SYNTHETIC_PRODUCTS } from "./args.ts";
import { batchDir, readImportMaterial, readPlan } from "./artifacts.ts";
import { evaluate } from "./assess.ts";
import { type OperatorDb, hexToBytes } from "./db/port.ts";
import { DbReadError, importStatements, readObservation, takenCardIds } from "./db/queries.ts";
import { EXIT, OperatorError, safeDbReason } from "./errors.ts";
import { loadArtifactKey } from "./home.ts";
import { appendJournal, journalState } from "./journal.ts";
import { type Io, field, heading, next, note } from "./output.ts";

export type OpsContext = { io: Io; db: OperatorDb; home: string };
export type ImportOptions = { batchId: string; actor: string; dryRun: boolean; afterReview: boolean };

/**
 * Imports a planned synthetic batch as one atomic database batch, then reads it back.
 *
 * Success is reported only when the write resolved AND the read-back passes every reconciliation
 * check as COMMITTED. A write the database refused is reported as failed only when a successful
 * read confirms nothing was committed. Every other combination is UNCERTAIN: the journal records
 * it and later imports of this batch are refused until an operator reviews it. Nothing is ever
 * retried, overwritten or voided automatically.
 */
export async function importBatch(ctx: OpsContext, options: ImportOptions): Promise<"IMPORTED" | "DRY_RUN"> {
  const { io, db, home } = ctx;
  const { batchId } = options;
  const dir = batchDir(home, batchId);
  const plan = await readPlan(home, batchId);

  const state = journalState(dir);
  if (state === null) throw new OperatorError(EXIT.REVIEW, `journal for ${batchId} is missing; review the batch directory`);
  if (state === "IMPORT_STARTED" || state === "IMPORT_UNCERTAIN") {
    throw new OperatorError(
      EXIT.REVIEW,
      `an earlier import of ${batchId} has an unknown outcome. It is never replayed automatically: run npm run operator:status -- --batch ${batchId}, then reconcile.`,
    );
  }
  if (state === "IMPORT_FAILED" || state === "ABSENT_CONFIRMED") {
    if (!options.afterReview) {
      throw new OperatorError(
        EXIT.REVIEW,
        `an earlier import of ${batchId} committed nothing (${state}). After reviewing the cause, import again with --after-review.`,
      );
    }
  } else if (state !== "PLANNED") {
    throw new OperatorError(EXIT.CONFLICT, `${batchId} was already imported (journal: ${state}); replay refused.`);
  }

  const material = readImportMaterial(home, plan, loadArtifactKey(home));

  const before = await readObservation(db, batchId);
  if (before.kind !== "absent") {
    throw new OperatorError(EXIT.CONFLICT, `${batchId} already exists in the database; replay refused. Run status to review it.`);
  }
  const taken = await takenCardIds(db, plan.cardIds);
  if (taken.size > 0) {
    throw new OperatorError(
      EXIT.CONFLICT,
      `card IDs already in the database: ${[...taken].slice(0, 5).join(", ")}. Nothing was written; plan a new batch (IDs are never reused).`,
    );
  }

  const statements = importStatements({
    batchId,
    sku: plan.sku,
    hwRevision: plan.hwRevision,
    hwLabel: SYNTHETIC_PRODUCTS[plan.sku]?.[plan.hwRevision] ?? "synthetic",
    manifestSha256: hexToBytes(plan.manifestSha256),
    pinScheme: plan.pinScheme,
    pepperVersion: plan.pepperVersion,
    actor: options.actor,
    cards: material,
  });

  heading(io, `import ${batchId} · ${plan.sku} rev ${plan.hwRevision} · ${plan.count} cards`);
  field(io, "target", db.label);
  if (options.dryRun) {
    field(io, "dry run", `${statements.length} statements checked, nothing written`);
    return "DRY_RUN";
  }

  appendJournal(dir, "IMPORT_STARTED", `${statements.length} statements`);
  let writeResolved = true;
  let writeError: unknown = null;
  try {
    await db.batch(statements);
  } catch (error) {
    writeResolved = false;
    writeError = error;
  }

  let verdict;
  try {
    verdict = await evaluate(plan, await readObservation(db, batchId), material);
  } catch (error) {
    appendJournal(dir, "IMPORT_UNCERTAIN", error instanceof DbReadError ? "read-back failed" : "read-back refused");
    if (error instanceof OperatorError && error.exitCode === EXIT.REFUSED) throw error;
    throw new OperatorError(
      EXIT.REVIEW,
      `import of ${batchId} has an UNCERTAIN outcome: the read-back failed. Do not print or re-import. Run status once the database is reachable.`,
    );
  }

  if (writeResolved && verdict.assessment === "COMMITTED") {
    appendJournal(dir, "IMPORTED");
    field(io, "result", `COMMITTED · ${plan.count} cards PROVISIONED · BATCH_IMPORTED recorded`);
    next(io, `npm run operator:reconcile -- --batch ${batchId}`);
    return "IMPORTED";
  }
  if (!writeResolved && verdict.assessment === "ABSENT") {
    const reason = safeDbReason(writeError);
    appendJournal(dir, "IMPORT_FAILED", reason);
    throw new OperatorError(EXIT.CONFLICT, `import of ${batchId} was refused by the database (${reason}); a successful read confirms nothing was committed.`);
  }
  appendJournal(dir, "IMPORT_UNCERTAIN", verdict.assessment);
  for (const problem of verdict.problems) note(io, `problem: ${problem}`);
  throw new OperatorError(
    EXIT.REVIEW,
    `import of ${batchId} has an UNCERTAIN outcome (write ${writeResolved ? "resolved" : "failed"}, database shows ${verdict.assessment}). Stop: do not print or re-import; review with status.`,
  );
}
