import { normalizeCardId } from "../../../shared/card-id.ts";
import { PILOT_BATCH_LIMIT } from "../../../shared/manufacturing.ts";
import { type Flags, boolFlag, parseActor, parseBatchId, requireFlag, stringFlag } from "../args.ts";
import { completeBatch } from "../complete.ts";
import { readBatchCards, readCard, readEvents, readObservation } from "../db/queries.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { requireHome } from "../home.ts";
import { CARD_ACTIONS, type CardAction, type CardActionResult, applyCardAction, describeCard } from "../lifecycle.ts";
import { field, heading, next, note } from "../output.ts";
import { resolveOperatorHome, resolveStateDir } from "../paths.ts";
import { parseReason } from "../reasons.ts";
import { type Runtime, withDb } from "../runtime.ts";
import { voidBatch } from "../void.ts";

/**
 * Commands for the manufacturing workflow (slice 3C): QA, issue, quarantine, suspend, unsuspend,
 * retire, void, completion of an incomplete import and a read-only card view. Every change is one
 * operator event per card or batch; see scripts/operator/lifecycle.ts for the decision rules.
 */

/** --card takes one ID or a comma-separated list (at most the pilot batch size), canonical or lowercase. */
export function parseCardIds(raw: string): string[] {
  const parts = raw.split(",").map((part) => part.trim());
  if (parts.length > PILOT_BATCH_LIMIT) throw new OperatorError(EXIT.USAGE, `--card takes at most ${PILOT_BATCH_LIMIT} IDs`);
  const ids: string[] = [];
  for (const part of parts) {
    const id = normalizeCardId(part);
    if (id === null) throw new OperatorError(EXIT.USAGE, `--card "${part.slice(0, 12)}" is not a card ID (six characters from 23456789ABCDEFGHJKLMNPQRSTUVWXYZ)`);
    if (ids.includes(id)) throw new OperatorError(EXIT.USAGE, `--card lists ${id} twice`);
    ids.push(id);
  }
  return ids;
}

const PERMANENT: ReadonlySet<CardAction> = new Set(["retire"]);

async function runCardCommand(runtime: Runtime, flags: Flags, action: CardAction): Promise<number> {
  const { io } = runtime;
  const kind = CARD_ACTIONS[action];
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const cardIds = parseCardIds(requireFlag(flags, "card"));
  const actor = parseActor(stringFlag(flags, "actor"));
  const reasonCode = parseReason(kind, stringFlag(flags, "reason"));
  const unconfirmed = PERMANENT.has(action) && !boolFlag(flags, "yes");
  const dryRun = boolFlag(flags, "dry-run") || unconfirmed;
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);

  return withDb(runtime, stateDir, async (db) => {
    heading(io, `${kind} · ${batchId} · ${cardIds.length} card${cardIds.length === 1 ? "" : "s"}${reasonCode ? ` · reason ${reasonCode}` : ""}${dryRun ? " · DRY RUN" : ""}`);
    field(io, "target", db.label);
    if (unconfirmed) note(io, "retirement is permanent (content wiped, PIN made unusable, ID never reused): add --yes to record it");
    const tally: Record<CardActionResult, number> = { APPLIED: 0, NO_CHANGE: 0, DRY_RUN: 0 };
    for (const cardId of cardIds) {
      tally[await applyCardAction({ io, db }, { action, batchId, cardId, actor, reasonCode, dryRun })]++;
    }
    field(io, "result", `${tally.APPLIED} recorded, ${tally.NO_CHANGE} unchanged${dryRun ? `, ${tally.DRY_RUN} checked (dry run)` : ""}`);
    if (action === "qa-pass" && tally.APPLIED > 0) next(io, `npm run operator:issue-card -- --batch ${batchId} --card <ID>`);
    return EXIT.OK;
  });
}

export async function runQa(runtime: Runtime, flags: Flags): Promise<number> {
  const result = requireFlag(flags, "result");
  if (result !== "pass" && result !== "fail") throw new OperatorError(EXIT.USAGE, "--result must be pass or fail");
  return runCardCommand(runtime, flags, result === "pass" ? "qa-pass" : "qa-fail");
}

export const runIssueCard = (runtime: Runtime, flags: Flags) => runCardCommand(runtime, flags, "issue");
export const runQuarantine = (runtime: Runtime, flags: Flags) => runCardCommand(runtime, flags, "quarantine");
export const runSuspend = (runtime: Runtime, flags: Flags) => runCardCommand(runtime, flags, "suspend");
export const runUnsuspend = (runtime: Runtime, flags: Flags) => runCardCommand(runtime, flags, "unsuspend");
export const runRetire = (runtime: Runtime, flags: Flags) => runCardCommand(runtime, flags, "retire");

export async function runVoid(runtime: Runtime, flags: Flags): Promise<number> {
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const actor = parseActor(stringFlag(flags, "actor"));
  const reasonCode = parseReason("BATCH_VOIDED", stringFlag(flags, "reason")) ?? "";
  const dryRun = boolFlag(flags, "dry-run") || !boolFlag(flags, "yes");
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  await withDb(runtime, stateDir, (db) => voidBatch({ io: runtime.io, db, home }, { batchId, actor, reasonCode, dryRun }));
  return EXIT.OK;
}

export async function runComplete(runtime: Runtime, flags: Flags): Promise<number> {
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const actor = parseActor(stringFlag(flags, "actor"));
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  await withDb(runtime, stateDir, (db) =>
    completeBatch({ io: runtime.io, db, home }, { batchId, actor, dryRun: boolFlag(flags, "dry-run"), afterReview: boolFlag(flags, "after-review") }),
  );
  return EXIT.OK;
}

const isoTime = (unix: number) => new Date(unix * 1000).toISOString().replace(".000Z", "Z");

/** Read-only: a batch's cards, or one card with its event history. No credential column is read. */
export async function runCards(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const rawCard = stringFlag(flags, "card");
  const cardIds = rawCard === undefined ? null : parseCardIds(rawCard);
  if (cardIds !== null && cardIds.length !== 1) throw new OperatorError(EXIT.USAGE, "cards --card takes one ID");
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);

  return withDb(runtime, stateDir, async (db) => {
    const observation = await readObservation(db, batchId);
    if (observation.kind === "absent") throw new OperatorError(EXIT.NOT_READY, `no batch ${batchId} in the database (read succeeded, no row)`);
    const { batch } = observation;
    if (batch.purpose !== "SYNTHETIC") {
      throw new OperatorError(EXIT.REFUSED, `${batchId} has purpose ${batch.purpose.slice(0, 16)}, not SYNTHETIC: this tooling never touches it.`);
    }
    heading(io, `cards ${batchId} · ${batch.sku} rev ${batch.hwRevision} · batch ${batch.state}`);
    field(io, "target", db.label);
    const cardId = cardIds?.[0];
    if (cardId === undefined) {
      const cards = await readBatchCards(db, batchId);
      field(io, "cards", `${cards.length}/${batch.plannedCount}`);
      for (const card of cards) note(io, `${card.cardId}  ${describeCard(card)}${card.retired && card.issued ? " · was issued" : ""}`);
      for (const event of await readEvents(db, { batchId, cardId: null })) {
        note(io, `batch event ${event.eventId}  ${isoTime(event.at)}  ${event.kind}  ${event.actor}${event.reasonCode ? `  ${event.reasonCode}` : ""}`);
      }
      return EXIT.OK;
    }
    const card = await readCard(db, cardId);
    if (card === null || card.batchId !== batchId) throw new OperatorError(EXIT.USAGE, `no card ${cardId} in batch ${batchId}`);
    field(io, "card", `${card.cardId} · ${describeCard(card)}`);
    field(io, "epoch / revision", `${card.authEpoch} / ${card.revision}`);
    for (const event of await readEvents(db, { batchId, cardId })) {
      note(io, `event ${event.eventId}  ${isoTime(event.at)}  ${event.kind}  ${event.actor}${event.reasonCode ? `  ${event.reasonCode}` : ""}`);
    }
    return EXIT.OK;
  });
}
