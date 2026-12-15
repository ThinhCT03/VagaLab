import { batchDir, readImportMaterial, readPlan } from "./artifacts.ts";
import { evaluate } from "./assess.ts";
import { cardInsertStatement, importedEventStatement, readObservation, takenCardIds } from "./db/queries.ts";
import type { Statement } from "./db/port.ts";
import { EXIT, OperatorError, safeDbReason } from "./errors.ts";
import { loadArtifactKey } from "./home.ts";
import type { OpsContext } from "./import.ts";
import { appendJournal, journalState } from "./journal.ts";
import { field, heading, next, note } from "./output.ts";

export type CompleteOptions = { batchId: string; actor: string; dryRun: boolean; afterReview: boolean };

/**
 * Completes an INCOMPLETE synthetic batch from its own plan (slice 3C, docs/DATABASE.md "Batch
 * manifest"): inserts only the planned cards that are missing, with the sealed salts and verifiers,
 * then BATCH_IMPORTED if it is missing, in one atomic batch. It is an operator decision, so it
 * needs --after-review. It runs only when the fresh assessment is exactly INCOMPLETE: every card
 * already present must match the plan and its sealed credentials, and no missing ID may exist
 * anywhere else. MISMATCH, ABSENT, VOID or a failed read stop it. The outcome is decided by the
 * read-back, as for an import; afterwards the batch is reconciled with the normal command.
 */
export async function completeBatch(ctx: OpsContext, options: CompleteOptions): Promise<"COMPLETED" | "NO_CHANGE" | "DRY_RUN"> {
  const { io, db, home } = ctx;
  const { batchId, actor } = options;
  const dir = batchDir(home, batchId);
  const plan = await readPlan(home, batchId);
  const journal = journalState(dir);
  if (journal === null) throw new OperatorError(EXIT.REVIEW, `journal for ${batchId} is missing; review the batch directory`);

  const observation = await readObservation(db, batchId);
  if (observation.kind === "found" && observation.batch.state !== "IMPORTED") {
    const verdict = await evaluate(plan, observation, null);
    heading(io, `complete ${batchId}`);
    field(io, "assessment", verdict.assessment);
    if (verdict.assessment === "RECONCILED") {
      field(io, "result", "already RECONCILED; nothing to complete");
      return "NO_CHANGE";
    }
    throw new OperatorError(EXIT.REVIEW, `${batchId} is ${verdict.assessment}; only an INCOMPLETE batch can be completed.`);
  }
  const material = readImportMaterial(home, plan, loadArtifactKey(home));
  const verdict = await evaluate(plan, observation, material);

  heading(io, `complete ${batchId} · ${plan.sku} rev ${plan.hwRevision} · ${plan.count} planned cards${options.dryRun ? " · DRY RUN" : ""}`);
  field(io, "target", db.label);
  field(io, "assessment", verdict.assessment);
  for (const problem of verdict.problems) note(io, `problem: ${problem}`);

  switch (verdict.assessment) {
    case "ABSENT":
      throw new OperatorError(
        EXIT.REVIEW,
        `nothing of ${batchId} is in the database: there is nothing to complete. Confirm with operator:reconcile, then import --after-review.`,
      );
    case "COMMITTED":
      field(io, "result", "nothing missing; the batch is already complete");
      next(io, `npm run operator:reconcile -- --batch ${batchId}${journal === "IMPORTED" ? "" : " --after-review"}`);
      return "NO_CHANGE";
    case "MISMATCH":
      throw new OperatorError(
        EXIT.REVIEW,
        `${batchId} is MISMATCH: the database differs from the plan, so it is never completed. Void it with a reason (operator:void).`,
      );
    case "INCOMPLETE":
      break;
    default:
      throw new OperatorError(EXIT.REVIEW, `${batchId} is ${verdict.assessment}; only an INCOMPLETE batch can be completed.`);
  }
  if (observation.kind !== "found") throw new OperatorError(EXIT.REVIEW, `${batchId}: unexpected assessment; stop and review`);

  if (!options.afterReview) {
    throw new OperatorError(
      EXIT.REVIEW,
      `${batchId} is INCOMPLETE. Completing it from the same plan is an operator decision: review operator:status, then run complete --after-review (or void it).`,
    );
  }

  const present = new Set(observation.cards.map((card) => card.cardId));
  const missing = material.filter((card) => !present.has(card.cardId));
  const taken = await takenCardIds(db, missing.map((card) => card.cardId));
  if (taken.size > 0) {
    throw new OperatorError(
      EXIT.CONFLICT,
      `planned card IDs now exist outside ${batchId}: ${[...taken].slice(0, 5).join(", ")}. The batch cannot be completed; void it with a reason.`,
    );
  }
  const statements: Statement[] = missing.map((card) => cardInsertStatement({ batchId, pinScheme: plan.pinScheme, pepperVersion: plan.pepperVersion }, card));
  if (!observation.importRecorded) statements.push(importedEventStatement(batchId, actor));
  field(io, "to write", `${missing.length} missing card(s)${observation.importRecorded ? "" : " + BATCH_IMPORTED"} in one atomic batch`);
  if (options.dryRun) {
    field(io, "dry run", "nothing written");
    return "DRY_RUN";
  }

  appendJournal(dir, "IMPORT_STARTED", `completion after review: ${missing.length} card(s)`);
  let writeError: unknown = null;
  try {
    await db.batch(statements);
  } catch (error) {
    writeError = error;
  }
  let after;
  try {
    after = await evaluate(plan, await readObservation(db, batchId), material);
  } catch (error) {
    appendJournal(dir, "IMPORT_UNCERTAIN", "completion read-back failed");
    if (error instanceof OperatorError && error.exitCode === EXIT.REFUSED) throw error;
    throw new OperatorError(EXIT.REVIEW, `completion of ${batchId} has an UNCERTAIN outcome: the read-back failed. Do not repeat it; run status once the database is reachable.`);
  }
  if (after.assessment === "COMMITTED") {
    appendJournal(dir, "IMPORTED", `completed after review: ${missing.length} card(s)`);
    field(io, "result", `COMMITTED · ${plan.count} cards PROVISIONED · BATCH_IMPORTED recorded`);
    if (writeError !== null) note(io, "the database reported an error, but the read-back shows the completion committed");
    next(io, `npm run operator:reconcile -- --batch ${batchId}`);
    return "COMPLETED";
  }
  if (writeError !== null && after.assessment === "INCOMPLETE") {
    const reason = safeDbReason(writeError);
    appendJournal(dir, "STOPPED", `completion refused: ${reason}`);
    throw new OperatorError(EXIT.CONFLICT, `completion of ${batchId} was refused by the database (${reason}); the batch is still INCOMPLETE. Void it with a reason.`);
  }
  appendJournal(dir, "IMPORT_UNCERTAIN", `completion: ${after.assessment}`);
  throw new OperatorError(EXIT.REVIEW, `completion of ${batchId} has an UNCERTAIN outcome (database shows ${after.assessment}). Stop and review with status.`);
}
