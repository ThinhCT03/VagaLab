import type { OperatorEventKind } from "../../shared/card-state.ts";
import type { OperatorDb } from "./db/port.ts";
import { type ObservedCard, cardEventStatement, readCard, readEvent } from "./db/queries.ts";
import { EXIT, OperatorError, safeDbReason } from "./errors.ts";
import { type Io, note } from "./output.ts";
import { REASON_CODES } from "./reasons.ts";

/**
 * Card lifecycle actions (slice 3C) over operator_events. Each action inserts exactly one event;
 * the migration 0002 triggers check and apply it. The tooling decides beforehand, from a fresh
 * read, whether the action applies, repeats something already true (no change, no event) or is an
 * invalid transition (refused, nothing written). After a write it reads the card back and decides
 * the outcome from what the database shows, never from the write's error alone:
 *
 *   newest event is ours ............ APPLIED (also when the write reported an error)
 *   write refused, no new event ..... refused by the database, exit 6
 *   read-back failed ................ UNCERTAIN, exit 5: nothing is retried; re-running later is
 *                                     safe, because an applied event turns the repeat into "no change"
 */
export const CARD_ACTIONS = {
  "qa-pass": "QA_PASSED",
  "qa-fail": "QA_FAILED",
  issue: "CARD_ISSUED",
  quarantine: "CARD_QUARANTINED",
  suspend: "CARD_SUSPENDED",
  unsuspend: "CARD_UNSUSPENDED",
  retire: "CARD_RETIRED",
} as const satisfies Record<string, OperatorEventKind>;
export type CardAction = keyof typeof CARD_ACTIONS;

export type Decision = { kind: "apply" } | { kind: "noop"; why: string } | { kind: "refuse"; why: string };

const apply: Decision = { kind: "apply" };
const noop = (why: string): Decision => ({ kind: "noop", why });
const refuse = (why: string): Decision => ({ kind: "refuse", why });

/** Refusal for quarantining a QUARANTINED card whose latest QA passed (see decide). */
export const QUARANTINED_PASSED =
  "the card is QUARANTINED but its latest QA result is PASSED, so it can still be issued. Quarantine cannot clear that pass (the database allows it only from PROVISIONED), and the pass has NOT been cleared";

/** The command that holds such a card instead: a failed QA, which only a fresh QA pass undoes. */
export function failedQaInstead(batchId: string, cardId: string, reasonCode: string | null): string {
  const reason = reasonCode !== null && (REASON_CODES.QA_FAILED as readonly string[]).includes(reasonCode) ? reasonCode : "<reason>";
  return `To hold it, record a failed QA with the reason: npm run operator:qa -- --batch ${batchId} --card ${cardId} --result fail --reason ${reason}`;
}

function qaState(card: ObservedCard): string {
  return card.qaResult === null ? "no QA recorded" : `QA ${card.qaResult}`;
}

/**
 * What an action would do to a card in its current state. Mirrors the events_card_preconditions
 * trigger, adds "no change" for repeats, and explains refusals. The trigger remains the authority.
 */
export function decide(action: CardAction, card: ObservedCard): Decision {
  if (card.lifecycle === "RETIRED") {
    return action === "retire" ? noop("already RETIRED (permanent)") : refuse("the card is RETIRED; retired cards are final");
  }
  const reconciled = card.batchState === "RECONCILED";
  switch (action) {
    case "qa-pass":
      if (card.lifecycle === "ISSUED") return refuse("the card is already ISSUED; QA is recorded only before issue");
      if (card.qaResult === "PASSED") return noop(`QA already PASSED (${card.lifecycle})`);
      if (!reconciled) return refuse(`QA requires a RECONCILED batch (batch is ${card.batchState})`);
      return apply;
    case "qa-fail":
      if (card.lifecycle === "ISSUED") return refuse("the card is ISSUED; an issued card is suspended or retired, not failed in QA");
      if (card.lifecycle === "QUARANTINED" && card.qaResult === "FAILED") return noop("QA already FAILED (QUARANTINED)");
      if (!reconciled) return refuse(`QA requires a RECONCILED batch (batch is ${card.batchState})`);
      return apply;
    case "issue":
      if (card.lifecycle === "ISSUED") return noop("already ISSUED");
      if (!reconciled) return refuse(`issue requires a RECONCILED batch (batch is ${card.batchState})`);
      if (card.qaResult !== "PASSED") return refuse(`issue requires a passed QA (${card.lifecycle}, ${qaState(card)})`);
      return apply;
    case "quarantine":
      // Migration 0002 accepts CARD_QUARANTINED only from PROVISIONED. A QUARANTINED card whose
      // retest passed is issuable, and quarantine cannot clear that pass: only a failed QA can.
      if (card.lifecycle === "QUARANTINED" && card.qaResult === "PASSED") return refuse(QUARANTINED_PASSED);
      if (card.lifecycle === "QUARANTINED") return noop(`already QUARANTINED (${qaState(card)}); issue stays blocked until a fresh QA pass`);
      if (card.lifecycle === "ISSUED") return refuse("the card is ISSUED; an issued card is suspended or retired, never quarantined");
      return apply;
    case "suspend":
      if (card.lifecycle !== "ISSUED") return refuse(`only ISSUED cards can be suspended (card is ${card.lifecycle})`);
      return card.suspended ? noop("already suspended") : apply;
    case "unsuspend":
      if (card.lifecycle !== "ISSUED") return refuse(`only ISSUED cards can be unsuspended (card is ${card.lifecycle})`);
      return card.suspended ? apply : noop("not suspended");
    case "retire":
      return apply;
  }
}

export function describeCard(card: ObservedCard): string {
  const flags = [card.lifecycle, qaState(card)];
  if (card.lifecycle === "ISSUED") flags.push(card.suspended ? "suspended" : "not suspended", `owner ${card.status}`);
  return flags.join(" · ");
}

export type CardActionOptions = {
  action: CardAction;
  batchId: string;
  cardId: string;
  actor: string;
  reasonCode: string | null;
  dryRun: boolean;
};
export type CardActionResult = "APPLIED" | "NO_CHANGE" | "DRY_RUN";

const uncertain = (cardId: string, kind: string) =>
  new OperatorError(
    EXIT.REVIEW,
    `${cardId}: the outcome of ${kind} is UNCERTAIN (the read-back failed). Nothing is retried. Check with operator:cards, then run the same command again: if the event was recorded it reports "no change".`,
  );

/** Reads, decides, writes one event, reads back. Throws OperatorError for every non-success. */
export async function applyCardAction(ctx: { io: Io; db: OperatorDb }, options: CardActionOptions): Promise<CardActionResult> {
  const { io, db } = ctx;
  const { action, batchId, cardId, actor, reasonCode } = options;
  const kind = CARD_ACTIONS[action];

  const before = await readCard(db, cardId);
  if (before === null) throw new OperatorError(EXIT.USAGE, `no card ${cardId} in the database`);
  if (before.batchId !== batchId) throw new OperatorError(EXIT.USAGE, `card ${cardId} belongs to batch ${before.batchId}, not ${batchId}`);
  if (before.purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, `${batchId} has purpose ${before.purpose.slice(0, 16)}, not SYNTHETIC: this tooling never touches it.`);
  }

  const decision = decide(action, before);
  if (decision.kind === "noop") {
    note(io, `${cardId}  ${kind}: no change, ${decision.why}; nothing recorded`);
    return "NO_CHANGE";
  }
  if (decision.kind === "refuse") {
    const instead = decision.why === QUARANTINED_PASSED ? ` ${failedQaInstead(batchId, cardId, reasonCode)}` : "";
    throw new OperatorError(EXIT.CONFLICT, `${cardId}: ${kind} refused: ${decision.why}. Nothing was recorded.${instead}`);
  }
  if (options.dryRun) {
    note(io, `${cardId}  ${kind}: would be recorded (${describeCard(before)}); dry run, nothing written`);
    return "DRY_RUN";
  }

  let writeError: unknown = null;
  try {
    await db.batch([cardEventStatement({ kind, batchId, cardId, actor, reasonCode })]);
  } catch (error) {
    writeError = error;
  }

  let after: ObservedCard | null;
  let recorded: Awaited<ReturnType<typeof readEvent>> = null;
  try {
    after = await readCard(db, cardId);
    if (after !== null && after.lastEventId !== null && after.lastEventId !== before.lastEventId) recorded = await readEvent(db, after.lastEventId);
  } catch {
    throw uncertain(cardId, kind);
  }

  if (after !== null && recorded !== null && recorded.kind === kind && recorded.actor === actor && recorded.cardId === cardId) {
    note(io, `${cardId}  ${kind} recorded (event ${recorded.eventId}) · ${describeCard(after)}`);
    if (writeError !== null) note(io, `${cardId}  the database reported an error, but the read-back shows the event was recorded`);
    return "APPLIED";
  }
  if (writeError !== null) {
    throw new OperatorError(
      EXIT.CONFLICT,
      `${cardId}: ${kind} was refused by the database (${safeDbReason(writeError)}); a successful read confirms nothing changed.`,
    );
  }
  throw new OperatorError(EXIT.REVIEW, `${cardId}: the write of ${kind} reported success, but the read-back shows no such event. Stop and review.`);
}
