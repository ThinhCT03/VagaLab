import type { ImportAssessment } from "../../shared/manifest.ts";
import { batchDir, hasImportMaterial, readImportMaterial, readPlan, removeImportMaterial } from "./artifacts.ts";
import { evaluate } from "./assess.ts";
import { DbReadError, readObservation, reconcileStatement } from "./db/queries.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { loadArtifactKey } from "./home.ts";
import type { OpsContext } from "./import.ts";
import { appendJournal, journalState } from "./journal.ts";
import { field, heading, next, note, shortHash } from "./output.ts";

export type ReconcileOptions = { batchId: string; actor: string; dryRun: boolean; afterReview: boolean };

/**
 * Reconciles an imported synthetic batch. Only a confirmed COMMITTED batch (every explicit check
 * and assessImport agree) receives BATCH_RECONCILED. Everything else stops for review:
 * INCOMPLETE and MISMATCH are journalled as STOPPED, VOID is final, ABSENT means nothing was
 * committed, and a failed read is never treated as ABSENT. RECONCILED is reported idempotently.
 * After reconciliation the sealed import material is deleted: the verifiers then exist only in D1.
 */
export async function reconcileBatch(ctx: OpsContext, options: ReconcileOptions): Promise<ImportAssessment> {
  const { io, db, home } = ctx;
  const { batchId } = options;
  const dir = batchDir(home, batchId);
  const plan = await readPlan(home, batchId);
  const journal = journalState(dir);

  const observation = await readObservation(db, batchId);
  const material = hasImportMaterial(home, batchId) ? readImportMaterial(home, plan, loadArtifactKey(home)) : null;
  if (observation.kind === "found" && observation.batch.state === "IMPORTED" && material === null) {
    throw new OperatorError(EXIT.REVIEW, `import material for ${batchId} is missing, so stored credentials cannot be verified. Stop and review.`);
  }
  const verdict = await evaluate(plan, observation, material);

  heading(io, `reconcile ${batchId} · ${plan.sku} rev ${plan.hwRevision} · ${plan.count} cards`);
  field(io, "target", db.label);
  field(io, "manifest", `sha256 ${shortHash(plan.manifestSha256)}`);
  field(io, "assessment", verdict.assessment);
  for (const problem of verdict.problems) note(io, `problem: ${problem}`);

  switch (verdict.assessment) {
    case "ABSENT": {
      if (journal === "PLANNED") {
        throw new OperatorError(EXIT.NOT_READY, `${batchId} has not been imported yet: run npm run operator:import -- --batch ${batchId}`);
      }
      if (!options.dryRun && journal !== "ABSENT_CONFIRMED") appendJournal(dir, "ABSENT_CONFIRMED");
      throw new OperatorError(
        EXIT.REVIEW,
        `nothing was committed for ${batchId}. After reviewing why, the same plan may be imported again with --after-review.`,
      );
    }
    case "INCOMPLETE":
    case "MISMATCH": {
      if (!options.dryRun) appendJournal(dir, "STOPPED", verdict.assessment);
      throw new OperatorError(
        EXIT.REVIEW,
        `${batchId} is ${verdict.assessment}: stop printing and issuance. An operator decides: ${
          verdict.assessment === "INCOMPLETE" ? "complete it from the same plan (operator:complete --after-review) or " : ""
        }void it with a reason (operator:void). Nothing is done automatically.`,
      );
    }
    case "VOID":
      throw new OperatorError(EXIT.REVIEW, `${batchId} is VOID; void batches are final.`);
    case "RECONCILED":
      if (!options.dryRun) finishReconciled(ctx, batchId, journal);
      field(io, "result", "already RECONCILED (no change)");
      return "RECONCILED";
    case "COMMITTED":
      if ((journal === "IMPORT_STARTED" || journal === "IMPORT_UNCERTAIN") && !options.afterReview) {
        throw new OperatorError(
          EXIT.REVIEW,
          `${batchId} is COMMITTED, but its import outcome was uncertain. After reviewing it, reconcile with --after-review.`,
        );
      }
      break;
  }

  if (options.dryRun) {
    field(io, "dry run", "COMMITTED: BATCH_RECONCILED would be recorded; nothing written");
    return "COMMITTED";
  }

  try {
    await db.batch([reconcileStatement(batchId, options.actor)]);
  } catch {
    // Outcome decided by the read-back below, never by the error alone.
  }
  let after;
  try {
    after = await readObservation(db, batchId);
  } catch (error) {
    appendJournal(dir, "STOPPED", "reconcile read-back failed");
    if (error instanceof DbReadError) {
      throw new OperatorError(EXIT.REVIEW, `the reconcile outcome for ${batchId} is unknown: the read-back failed. Run status once the database is reachable.`);
    }
    throw error;
  }
  const final = await evaluate(plan, after, null);
  const cardsFresh =
    after.kind === "found" &&
    after.sessionCount === 0 &&
    after.cards.length === plan.count &&
    after.cards.every((card) => card.lifecycle === "PROVISIONED" && card.status === "UNCLAIMED");
  if (final.assessment !== "RECONCILED" || !cardsFresh) {
    appendJournal(dir, "STOPPED", `after reconcile: ${final.assessment}`);
    throw new OperatorError(EXIT.REVIEW, `${batchId} did not reach RECONCILED with fresh PROVISIONED cards (${final.assessment}). Stop and review.`);
  }
  finishReconciled(ctx, batchId, journal);
  field(io, "result", `RECONCILED · ${plan.count} cards PROVISIONED/UNCLAIMED · not issued, not publicly resolvable`);
  next(io, `npm run operator:status -- --batch ${batchId}`);
  return "RECONCILED";
}

function finishReconciled(ctx: OpsContext, batchId: string, journal: string | null): void {
  const dir = batchDir(ctx.home, batchId);
  if (journal !== "RECONCILED") appendJournal(dir, "RECONCILED");
  if (removeImportMaterial(ctx.home, batchId)) {
    appendJournal(dir, "MATERIAL_REMOVED", "import material");
    field(ctx.io, "import material", "deleted (verifiers now only in the isolated database)");
  }
}
