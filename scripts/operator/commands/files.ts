import { existsSync, rmSync, writeFileSync } from "node:fs";
import { type Flags, boolFlag, parseBatchId, requireFlag, stringFlag } from "../args.ts";
import { artifactFiles, batchDir, readActivationInserts, readPlan } from "../artifacts.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { readObservation } from "../db/queries.ts";
import { loadArtifactKey, requireHome } from "../home.ts";
import { field, heading, note } from "../output.ts";
import { resolveOperatorHome, resolveOutsideRepo, resolveStateDir } from "../paths.ts";
import { PLAN_NOTICE } from "../plan.ts";
import { type Runtime, withDb } from "../runtime.ts";

/**
 * Which cards of a batch may still have their insert decrypted, decided from the database (never
 * from local files alone): the batch must be SYNTHETIC and RECONCILED, never VOID, and only cards
 * that exist and are not RETIRED qualify. A retired card's PIN is dead and its ID is never reused,
 * and a void batch must never reach a print queue, so neither is written out.
 */
export async function printableInsertIds(
  db: Parameters<typeof readObservation>[0],
  batchId: string,
): Promise<{ printable: Set<string>; retired: number }> {
  const observation = await readObservation(db, batchId);
  if (observation.kind === "absent") {
    throw new OperatorError(EXIT.NOT_READY, `${batchId} is not in the isolated database: import and reconcile it before decrypting inserts`);
  }
  const { batch, cards } = observation;
  if (batch.purpose !== "SYNTHETIC") throw new OperatorError(EXIT.REFUSED, `${batchId} is not a SYNTHETIC batch; refusing`);
  if (batch.state === "VOID") {
    throw new OperatorError(EXIT.REFUSED, `${batchId} is VOID: its activation inserts must never be printed or handed out, so they are not decrypted`);
  }
  if (batch.state !== "RECONCILED") {
    throw new OperatorError(EXIT.REVIEW, `${batchId} is ${batch.state}, not RECONCILED: reconcile it before decrypting inserts`);
  }
  const printable = new Set(cards.filter((card) => card.lifecycle !== "RETIRED").map((card) => card.cardId));
  const retired = cards.length - printable.size;
  if (printable.size === 0) throw new OperatorError(EXIT.REFUSED, `every card of ${batchId} is RETIRED: nothing may be decrypted`);
  return { printable, retired };
}

/**
 * Explicitly decrypts the synthetic activation inserts (card ID, PIN) of a reconciled, non-void
 * batch to a new file outside the repository, for hands-on testing. Retired cards are left out.
 * Prints only the path and counts, never a PIN. Delete the file after use.
 */
export async function runInserts(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const target = resolveOutsideRepo(requireFlag(flags, "decrypt-to"), runtime.cwd);
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const plan = await readPlan(home, batchId);
  const { printable, retired } = await withDb(runtime, stateDir, (db) => printableInsertIds(db, batchId));
  const inserts = readActivationInserts(home, plan, loadArtifactKey(home)).filter((card) => printable.has(card.cardId));
  const lines = [`# ${PLAN_NOTICE} · ${batchId} · delete this file after use`, "card_id,pin", ...inserts.map((card) => `${card.cardId},${card.pin}`)];
  try {
    writeFileSync(target, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new OperatorError(EXIT.CONFLICT, `${target} already exists; refusing to overwrite`);
    throw new OperatorError(EXIT.NOT_READY, `could not write ${target}`);
  }
  heading(io, `activation inserts for ${batchId} decrypted`);
  field(io, "file", target);
  field(io, "cards", inserts.length);
  if (retired > 0) field(io, "left out", `${retired} RETIRED card${retired === 1 ? "" : "s"} (PIN no longer valid, never to be printed)`);
  note(io, "contains synthetic PINs: keep it out of Git, chats and print queues, and delete it after use");
  return EXIT.OK;
}

/** Removes a batch's local artifacts. Database rows are permanent by design and are not touched. */
export async function runCleanup(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const dir = batchDir(home, batchId);
  if (!existsSync(dir)) throw new OperatorError(EXIT.NOT_READY, `no local artifacts for ${batchId}`);
  heading(io, `cleanup ${batchId}`);
  field(io, "directory", dir);
  field(io, "files", artifactFiles(home, batchId).join(", "));
  if (!boolFlag(flags, "yes")) {
    note(io, "dry run: add --yes to delete these local files. Database rows stay (cards and batches are permanent).");
    return EXIT.OK;
  }
  rmSync(dir, { recursive: true, force: true });
  field(io, "deleted", "local artifacts (database rows unchanged)");
  return EXIT.OK;
}
