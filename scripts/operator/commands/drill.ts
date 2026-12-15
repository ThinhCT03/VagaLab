import { type Flags, parseActor, parseBatchId, requireFlag, stringFlag } from "../args.ts";
import { batchDir } from "../artifacts.ts";
import { journalState } from "../journal.ts";
import { readCard, readObservation } from "../db/queries.ts";
import type { OperatorDb } from "../db/port.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { withFaults } from "../faults.ts";
import { requireHome } from "../home.ts";
import { importBatch } from "../import.ts";
import { applyCardAction, decide, describeCard } from "../lifecycle.ts";
import { type Io, field, heading, note } from "../output.ts";
import { DEV_SEED_STATE_DIR, isInside, resolveOperatorHome, resolveStateDir } from "../paths.ts";
import { type Runtime, withDb } from "../runtime.ts";
import { parseCardIds } from "./lifecycle.ts";
import { type PlanOptions, parsePlanOptions, planWithDb } from "./batch.ts";

/**
 * Failure drills (slice 3C) against the isolated synthetic database. Each drill creates the
 * failure on purpose, through the real import or event code with an injected fault, checks that
 * the tooling stopped in the expected state, and prints the recovery steps from docs/RUNBOOK.md.
 * The recovery itself is run by the operator with the normal commands. Drills never run against
 * the dev seed, and every batch they create stays in the database for good (rows are permanent).
 *
 *   incomplete-import  a new batch whose import stops after some cards, without BATCH_IMPORTED
 *   uncertain-import   a new batch whose import commits but reports an error
 *   uncertain-event    a failed QA (SYNTHETIC_DRILL) on an existing card that commits, after which
 *                      reads fail; it leaves the card held, never ready for issue
 */
export const DRILL_SCENARIOS = ["incomplete-import", "uncertain-import", "uncertain-event"] as const;
const DRILL_REASON = "SYNTHETIC_DRILL";
type Scenario = (typeof DRILL_SCENARIOS)[number];

function parseScenario(raw: string): Scenario {
  if (!(DRILL_SCENARIOS as readonly string[]).includes(raw)) {
    throw new OperatorError(EXIT.USAGE, `--scenario must be one of: ${DRILL_SCENARIOS.join(", ")}`);
  }
  return raw as Scenario;
}

function parseMissing(raw: string | undefined, count: number): number {
  if (raw === undefined) return Math.min(2, count);
  if (!/^(0|[1-9][0-9]{0,2})$/.test(raw) || Number(raw) > count) throw new OperatorError(EXIT.USAGE, `--missing must be a whole number from 0 to --count (${count})`);
  return Number(raw);
}

/** Runs fn, which must fail with exit 5 (stopped for review). Anything else means the drill failed. */
async function expectReview(what: string, fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof OperatorError && error.exitCode === EXIT.REVIEW) return error.message;
    throw error;
  }
  throw new OperatorError(EXIT.INTERNAL, `drill failed: ${what} did not stop for review`);
}

function steps(io: Io, lines: string[]): void {
  note(io, "recovery (docs/RUNBOOK.md):");
  lines.forEach((line, i) => note(io, `  ${i + 1}. ${line}`));
}

type ImportDrill = { scenario: "incomplete-import" | "uncertain-import"; options: PlanOptions; missing: number; actor: string };
type EventDrill = { scenario: "uncertain-event"; batchId: string; cardId: string; actor: string };

async function importDrill(runtime: Runtime, db: OperatorDb, home: string, drill: ImportDrill, stateDir: string): Promise<number> {
  const { io } = runtime;
  const { scenario, options, missing, actor } = drill;
  const plan = await planWithDb(runtime, db, options, home, false, stateDir);
  const batchId = plan.file.batchId;
  // Statements: hardware revision, batch, cards, BATCH_IMPORTED. The incomplete drill sends the
  // first two and all but `missing` cards, and never BATCH_IMPORTED.
  const faults = scenario === "incomplete-import" ? { truncateWriteTo: 2 + options.count - missing } : { commitThenFail: true };
  const message = await expectReview(`the ${scenario} drill`, () =>
    importBatch({ io, db: withFaults(db, faults), home }, { batchId, actor, dryRun: false, afterReview: false }),
  );
  const observation = await readObservation(db, batchId);
  const found = observation.kind === "found" ? observation : null;
  heading(io, `drill ${scenario}: ${batchId} stopped as expected`);
  field(io, "tool said", message.slice(0, 160));
  field(
    io,
    "database",
    found ? `${found.batch.state} · ${found.cards.length}/${options.count} cards · BATCH_IMPORTED ${found.importRecorded ? "recorded" : "missing"}` : "absent",
  );
  field(io, "local journal", journalState(batchDir(home, batchId)) ?? "missing");
  const b = `--batch ${batchId}`;
  if (scenario === "incomplete-import") {
    steps(io, [
      `npm run operator:status -- ${b}            → INCOMPLETE, exit 5; do not print`,
      `npm run operator:reconcile -- ${b}         → STOPPED (INCOMPLETE), exit 5`,
      `either complete from the same plan: npm run operator:complete -- ${b} --after-review, then npm run operator:reconcile -- ${b}`,
      `or void it: npm run operator:void -- ${b} --reason IMPORT_INCOMPLETE --yes`,
    ]);
  } else {
    steps(io, [
      `npm run operator:status -- ${b}            → COMMITTED with an uncertain journal, exit 5`,
      `npm run operator:import -- ${b}            → refused: never replayed`,
      `npm run operator:reconcile -- ${b} --after-review   → RECONCILED`,
    ]);
  }
  return EXIT.OK;
}

/**
 * The uncertain-event drill records QA_FAILED (reason SYNTHETIC_DRILL), never a pass: the event it
 * leaves behind holds the card (QUARANTINED, QA FAILED), so a drill can never make a card that had
 * no physical QA ready for issue. Only a fresh QA pass after real checks releases it again.
 */
async function eventDrill(runtime: Runtime, db: OperatorDb, drill: EventDrill): Promise<number> {
  const { io } = runtime;
  const { batchId, cardId, actor } = drill;
  const before = await readCard(db, cardId);
  if (before === null) throw new OperatorError(EXIT.USAGE, `no card ${cardId} in the database`);
  if (before.batchId !== batchId) throw new OperatorError(EXIT.USAGE, `card ${cardId} belongs to batch ${before.batchId}, not ${batchId}`);
  if (before.purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, `${batchId} has purpose ${before.purpose.slice(0, 16)}, not SYNTHETIC: this tooling never touches it.`);
  }
  if (before.lifecycle !== "PROVISIONED" || before.qaResult !== null || before.batchState !== "RECONCILED") {
    throw new OperatorError(
      EXIT.CONFLICT,
      `the uncertain-event drill needs a PROVISIONED card without QA in a RECONCILED batch; ${cardId} is ${describeCard(before)} in a ${before.batchState} batch. Nothing was recorded.`,
    );
  }

  heading(io, `drill uncertain-event: QA_FAILED (${DRILL_REASON}) for ${cardId} with a lost acknowledgement and failed reads`);
  const faulty = withFaults(db, { commitThenFail: true, failReadsAfterWrite: true });
  const message = await expectReview("the uncertain-event drill", () =>
    applyCardAction({ io, db: faulty }, { action: "qa-fail", batchId, cardId, actor, reasonCode: DRILL_REASON, dryRun: false }),
  );
  field(io, "tool said", message.slice(0, 160));

  // The real database, without faults: the drill must have left the card held, never issuable.
  const after = await readCard(db, cardId);
  if (after === null || after.qaResult === "PASSED" || decide("issue", after).kind === "apply") {
    throw new OperatorError(EXIT.INTERNAL, `drill failed: ${cardId} is not held after the drill (${after === null ? "missing" : describeCard(after)}); review it before any issue`);
  }
  field(io, "card now", `${describeCard(after)} · held: issue-card is refused until a fresh QA pass after real checks`);
  steps(io, [
    `npm run operator:cards -- --batch ${batchId} --card ${cardId}   → shows whether QA_FAILED (${DRILL_REASON}) was recorded`,
    `npm run operator:qa -- --batch ${batchId} --card ${cardId} --result fail --reason ${DRILL_REASON}   → "no change" if it was, recorded once if not`,
    `release the card only after its physical checks pass: operator:qa --result pass, then operator:issue-card (or retire it)`,
  ]);
  return EXIT.OK;
}

function parseDrill(flags: Flags): ImportDrill | EventDrill {
  const scenario = parseScenario(requireFlag(flags, "scenario"));
  const actor = parseActor(stringFlag(flags, "actor"));
  if (scenario === "uncertain-event") {
    if (flags.has("count") || flags.has("missing")) throw new OperatorError(EXIT.USAGE, "--count and --missing are only for the import drills");
    const batchId = parseBatchId(requireFlag(flags, "batch"));
    const cardIds = parseCardIds(requireFlag(flags, "card"));
    if (cardIds.length !== 1) throw new OperatorError(EXIT.USAGE, "the uncertain-event drill takes exactly one --card");
    return { scenario, batchId, cardId: cardIds[0] ?? "", actor };
  }
  if (flags.has("card")) throw new OperatorError(EXIT.USAGE, "--card is only for the uncertain-event drill");
  if (scenario === "uncertain-import" && flags.has("missing")) throw new OperatorError(EXIT.USAGE, "--missing is only for the incomplete-import drill");
  const batch = stringFlag(flags, "batch");
  const options = parsePlanOptions(
    new Map([["sku", "VL-SC1"], ["revision", "1.0"], ["count", stringFlag(flags, "count") ?? "5"], ...(batch === undefined ? [] : [["batch", batch] as [string, string]])]),
  );
  const missing = scenario === "incomplete-import" ? parseMissing(stringFlag(flags, "missing"), options.count) : 0;
  return { scenario, options, missing, actor };
}

export async function runDrill(runtime: Runtime, flags: Flags): Promise<number> {
  const drill = parseDrill(flags);
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  if (isInside(stateDir, DEV_SEED_STATE_DIR) || isInside(DEV_SEED_STATE_DIR, stateDir)) {
    throw new OperatorError(EXIT.REFUSED, "drills never run against the dev seed database; use the operator state or a temporary one");
  }
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  return withDb(runtime, stateDir, (db) => (drill.scenario === "uncertain-event" ? eventDrill(runtime, db, drill) : importDrill(runtime, db, home, drill, stateDir)));
}
