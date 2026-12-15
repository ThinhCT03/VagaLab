import { existsSync } from "node:fs";
import { batchDir } from "./artifacts.ts";
import { readBatchCards, readBatchControl, readObservation, voidStatement } from "./db/queries.ts";
import { EXIT, OperatorError, safeDbReason } from "./errors.ts";
import type { OpsContext } from "./import.ts";
import { appendJournal } from "./journal.ts";
import { field, heading, next, note } from "./output.ts";

export type VoidOptions = { batchId: string; actor: string; reasonCode: string; dryRun: boolean };

/**
 * Records BATCH_VOIDED for a synthetic batch (slice 3C). VOID is final: its cards can never pass QA
 * or be issued. The database refuses a void once any card of the batch was ever issued; the tooling
 * checks the same first. A repeat on a VOID batch reports "no change". Nothing is voided
 * automatically: this runs only on an explicit command with a reason code and --yes.
 */
export async function voidBatch(ctx: OpsContext, options: VoidOptions): Promise<"VOIDED" | "NO_CHANGE" | "DRY_RUN"> {
  const { io, db, home } = ctx;
  const { batchId, actor, reasonCode } = options;

  const observation = await readObservation(db, batchId);
  if (observation.kind === "absent") {
    throw new OperatorError(EXIT.NOT_READY, `no batch ${batchId} in the database (read succeeded, no row); an unimported plan needs no void`);
  }
  const { batch } = observation;
  if (batch.purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, `${batchId} has purpose ${batch.purpose.slice(0, 16)}, not SYNTHETIC: this tooling never touches it.`);
  }
  heading(io, `void ${batchId} · ${batch.sku} rev ${batch.hwRevision} · reason ${reasonCode}${options.dryRun ? " · DRY RUN" : ""}`);
  field(io, "target", db.label);
  field(io, "batch", `${batch.state} · ${observation.cards.length}/${batch.plannedCount} cards`);
  if (batch.state === "VOID") {
    field(io, "result", "already VOID (final); nothing recorded");
    return "NO_CHANGE";
  }
  const control = await readBatchControl(db, batchId);
  if (control === null) throw new OperatorError(EXIT.REVIEW, `${batchId} disappeared between reads; stop and review`);
  if (control.everIssued > 0) {
    throw new OperatorError(
      EXIT.CONFLICT,
      `${batchId} has ${control.everIssued} card(s) that were issued; a batch with issued cards is never voided. Suspend or retire those cards individually.`,
    );
  }
  if (options.dryRun) {
    field(io, "dry run", "BATCH_VOIDED would be recorded (final); nothing written. Add --yes to void.");
    return "DRY_RUN";
  }

  let writeError: unknown = null;
  try {
    await db.batch([voidStatement(batchId, actor, reasonCode)]);
  } catch (error) {
    writeError = error;
  }
  let after;
  let afterControl;
  try {
    after = await readObservation(db, batchId);
    afterControl = await readBatchControl(db, batchId);
  } catch {
    throw new OperatorError(
      EXIT.REVIEW,
      `the outcome of voiding ${batchId} is UNCERTAIN (the read-back failed). Nothing is retried. Run operator:status, then repeat the command: a recorded void reports "no change".`,
    );
  }
  const applied = after.kind === "found" && after.batch.state === "VOID" && afterControl !== null && afterControl.lastEventId !== control.lastEventId;
  if (!applied) {
    if (writeError !== null) {
      throw new OperatorError(EXIT.CONFLICT, `voiding ${batchId} was refused by the database (${safeDbReason(writeError)}); a successful read confirms nothing changed.`);
    }
    throw new OperatorError(EXIT.REVIEW, `the void of ${batchId} reported success, but the batch is not VOID. Stop and review.`);
  }
  if (existsSync(batchDir(home, batchId))) appendJournal(batchDir(home, batchId), "VOIDED", reasonCode);
  field(io, "result", `VOID (final) · BATCH_VOIDED recorded by ${actor}`);
  if (writeError !== null) note(io, "the database reported an error, but the read-back shows the void was recorded");
  const live = (await readBatchCards(db, batchId)).filter((card) => card.lifecycle !== "RETIRED").length;
  if (live > 0) note(io, `${live} card(s) of this batch are not retired. Retire physical units that exist (reason BATCH_VOIDED); never print or issue them.`);
  next(io, `npm run operator:cleanup -- --batch ${batchId} --yes   (destroys the sealed activation inserts)`);
  return "VOIDED";
}
