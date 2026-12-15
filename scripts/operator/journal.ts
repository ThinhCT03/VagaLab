import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Append-only local journal per batch (journal.jsonl). It records what the tool attempted and
 * concluded, so an interrupted import is detected on the next run instead of being replayed.
 * Public information only: event names, assessments, counts and timestamps.
 *
 *   PLANNED → IMPORT_STARTED → IMPORTED → RECONCILED
 *                            ↘ IMPORT_FAILED (database refused, read-back confirmed nothing committed)
 *                            ↘ IMPORT_UNCERTAIN (outcome unknown: stop for review)
 *   ABSENT_CONFIRMED  a later reconcile read confirmed nothing was committed
 *   STOPPED           reconcile found INCOMPLETE, MISMATCH or VOID; or a completion was refused
 *   VOIDED            an operator recorded BATCH_VOIDED (slice 3C); final
 *   MATERIAL_REMOVED  sealed import material deleted after reconciliation
 *
 * A reviewed completion of an INCOMPLETE batch (slice 3C) journals IMPORT_STARTED, then IMPORTED
 * (committed), STOPPED (refused, nothing changed) or IMPORT_UNCERTAIN. Card events are not
 * journalled: operator_events in the database is their record.
 */
export const JOURNAL_EVENTS = [
  "PLANNED",
  "IMPORT_STARTED",
  "IMPORTED",
  "IMPORT_FAILED",
  "IMPORT_UNCERTAIN",
  "ABSENT_CONFIRMED",
  "STOPPED",
  "RECONCILED",
  "VOIDED",
  "MATERIAL_REMOVED",
] as const;
export type JournalEvent = (typeof JOURNAL_EVENTS)[number];
export type JournalEntry = { at: string; event: JournalEvent; detail?: string };

export const JOURNAL_FILE = "journal.jsonl";

export function appendJournal(batchDir: string, event: JournalEvent, detail?: string, now = new Date()): void {
  const entry: JournalEntry = detail === undefined ? { at: now.toISOString(), event } : { at: now.toISOString(), event, detail };
  appendFileSync(path.join(batchDir, JOURNAL_FILE), `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
}

export function readJournal(batchDir: string): JournalEntry[] {
  const file = path.join(batchDir, JOURNAL_FILE);
  if (!existsSync(file)) return [];
  const entries: JournalEntry[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (line.trim() === "") continue;
    let value: Partial<JournalEntry>;
    try {
      value = JSON.parse(line) as Partial<JournalEntry>;
    } catch {
      throw new OperatorError(EXIT.REVIEW, `journal ${file} is damaged; review it before continuing`);
    }
    if (typeof value.at !== "string" || !(JOURNAL_EVENTS as readonly string[]).includes(value.event ?? "")) {
      throw new OperatorError(EXIT.REVIEW, `journal ${file} has an unknown entry; review it before continuing`);
    }
    entries.push(value as JournalEntry);
  }
  return entries;
}

/** Last state-bearing event (MATERIAL_REMOVED is bookkeeping and does not change the state). */
export function journalState(batchDir: string): JournalEvent | null {
  const entries = readJournal(batchDir).filter((entry) => entry.event !== "MATERIAL_REMOVED");
  return entries.at(-1)?.event ?? null;
}
