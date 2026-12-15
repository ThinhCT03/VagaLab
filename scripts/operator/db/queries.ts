import { BATCH_STATES, type BatchState, CARD_LIFECYCLES, type CardLifecycle, type OperatorEventKind } from "../../../shared/card-state.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { type OperatorDb, type Statement, stmt, toBytes } from "./port.ts";

/**
 * Every SQL statement the operator tooling runs, with explicit column projections and bound
 * parameters. Nothing here updates operator columns directly: state changes are event inserts that
 * the migration 0002 triggers check and apply.
 */

export type ObservedBatchRow = {
  batchId: string;
  sku: string;
  hwRevision: string;
  purpose: string;
  plannedCount: number;
  manifestSha256: Uint8Array;
  state: BatchState;
};

export type ObservedCardRow = {
  cardId: string;
  lifecycle: string;
  status: string;
  pinScheme: string;
  pepperVersion: number;
  pinSalt: Uint8Array;
  pinHash: Uint8Array;
};

export type Observation =
  | { kind: "absent" }
  | { kind: "found"; batch: ObservedBatchRow; cards: ObservedCardRow[]; importRecorded: boolean; sessionCount: number };

/** A read that failed. Never to be treated as "absent". */
export class DbReadError extends OperatorError {
  constructor(what: string) {
    super(EXIT.REVIEW, `database read failed (${what}); the batch state is unknown. Nothing was changed. Check the isolated database, then run status again.`);
    this.name = "DbReadError";
  }
}

async function read<T>(what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof DbReadError) throw error;
    throw new DbReadError(what);
  }
}

function str(row: Record<string, unknown>, key: string, what: string): string {
  const value = row[key];
  if (typeof value !== "string") throw new DbReadError(`${what}: unexpected ${key}`);
  return value;
}

function int(row: Record<string, unknown>, key: string, what: string): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isInteger(value)) throw new DbReadError(`${what}: unexpected ${key}`);
  return value;
}

function blob(row: Record<string, unknown>, key: string, what: string): Uint8Array {
  const value = toBytes(row[key]);
  if (value === null) throw new DbReadError(`${what}: unexpected ${key}`);
  return value;
}

/**
 * Reads everything reconciliation compares, by requested batch ID. "absent" only when the batch
 * query itself succeeded and returned no row; any failure or malformed row throws DbReadError.
 */
export async function readObservation(db: OperatorDb, batchId: string): Promise<Observation> {
  return read("batch", async () => {
    const row = await db.first(
      `SELECT batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256, state
       FROM batches WHERE batch_id = ?1`,
      batchId,
    );
    if (row === null) return { kind: "absent" } as const;
    const state = str(row, "state", "batch");
    if (!(BATCH_STATES as readonly string[]).includes(state)) throw new DbReadError("batch: unexpected state");
    const batch: ObservedBatchRow = {
      batchId: str(row, "batch_id", "batch"),
      sku: str(row, "sku", "batch"),
      hwRevision: str(row, "hw_revision", "batch"),
      purpose: str(row, "purpose", "batch"),
      plannedCount: int(row, "planned_count", "batch"),
      manifestSha256: blob(row, "manifest_sha256", "batch"),
      state: state as BatchState,
    };
    const cardRows = await db.all(
      `SELECT card_id, lifecycle, status, pin_scheme, pepper_version, pin_salt, pin_hash
       FROM cards WHERE batch_id = ?1 ORDER BY card_id`,
      batchId,
    );
    const cards = cardRows.map((card) => ({
      cardId: str(card, "card_id", "cards"),
      lifecycle: str(card, "lifecycle", "cards"),
      status: str(card, "status", "cards"),
      pinScheme: str(card, "pin_scheme", "cards"),
      pepperVersion: int(card, "pepper_version", "cards"),
      pinSalt: blob(card, "pin_salt", "cards"),
      pinHash: blob(card, "pin_hash", "cards"),
    }));
    const counts = await db.first(
      `SELECT
         (SELECT count(*) FROM operator_events WHERE batch_id = ?1 AND card_id IS NULL AND kind = 'BATCH_IMPORTED') AS imported,
         (SELECT count(*) FROM sessions WHERE card_id IN (SELECT card_id FROM cards WHERE batch_id = ?1)) AS sessions`,
      batchId,
    );
    if (counts === null) throw new DbReadError("events");
    return {
      kind: "found",
      batch,
      cards,
      importRecorded: int(counts, "imported", "events") > 0,
      sessionCount: int(counts, "sessions", "sessions"),
    } as const;
  });
}

/** IDs among `cardIds` that exist in any batch and any lifecycle (retired IDs stay reserved). */
export async function takenCardIds(db: OperatorDb, cardIds: readonly string[]): Promise<Set<string>> {
  return read("card IDs", async () => {
    const taken = new Set<string>();
    // D1 allows at most 100 bound parameters per statement.
    for (let i = 0; i < cardIds.length; i += 50) {
      const chunk = cardIds.slice(i, i + 50);
      const placeholders = chunk.map((_, n) => `?${n + 1}`).join(", ");
      const rows = await db.all(`SELECT card_id FROM cards WHERE card_id IN (${placeholders})`, ...chunk);
      for (const row of rows) taken.add(str(row, "card_id", "cards"));
    }
    return taken;
  });
}

export async function batchExists(db: OperatorDb, batchId: string): Promise<boolean> {
  return read("batch", async () => (await db.first("SELECT 1 AS present FROM batches WHERE batch_id = ?1", batchId)) !== null);
}

/** Batch IDs in the synthetic namespace B0-<n>. */
export async function syntheticBatchIds(db: OperatorDb): Promise<string[]> {
  return read("batch list", async () => {
    const rows = await db.all("SELECT batch_id FROM batches WHERE batch_id LIKE 'B0-%' ORDER BY batch_id");
    return rows.map((row) => str(row, "batch_id", "batches"));
  });
}

export type BatchListRow = {
  batchId: string;
  sku: string;
  hwRevision: string;
  purpose: string;
  plannedCount: number;
  cardCount: number;
  state: string;
  provisioned: number;
  issued: number;
  quarantined: number;
  retired: number;
};

export async function listBatches(db: OperatorDb): Promise<BatchListRow[]> {
  return read("batch list", async () => {
    const rows = await db.all(
      `SELECT b.batch_id, b.sku, b.hw_revision, b.purpose, b.planned_count, b.state,
         (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id) AS card_count,
         (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id AND c.lifecycle = 'PROVISIONED') AS provisioned,
         (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id AND c.lifecycle = 'ISSUED') AS issued,
         (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id AND c.lifecycle = 'QUARANTINED') AS quarantined,
         (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id AND c.lifecycle = 'RETIRED') AS retired
       FROM batches b ORDER BY b.created_at, b.batch_id`,
    );
    return rows.map((row) => ({
      batchId: str(row, "batch_id", "batches"),
      sku: str(row, "sku", "batches"),
      hwRevision: str(row, "hw_revision", "batches"),
      purpose: str(row, "purpose", "batches"),
      plannedCount: int(row, "planned_count", "batches"),
      cardCount: int(row, "card_count", "batches"),
      state: str(row, "state", "batches"),
      provisioned: int(row, "provisioned", "batches"),
      issued: int(row, "issued", "batches"),
      quarantined: int(row, "quarantined", "batches"),
      retired: int(row, "retired", "batches"),
    }));
  });
}

export async function appliedMigrations(db: OperatorDb): Promise<string[]> {
  return read("d1_migrations", async () => {
    const rows = await db.all("SELECT name FROM d1_migrations ORDER BY id");
    return rows.map((row) => str(row, "name", "d1_migrations"));
  });
}

// ---------------------------------------------------------------------------------------------
// Card lifecycle (slice 3C). Read projections never include pin_hash or pin_salt.

export type ObservedCard = {
  cardId: string;
  batchId: string;
  purpose: string;
  batchState: BatchState;
  lifecycle: CardLifecycle;
  status: string;
  qaResult: "PASSED" | "FAILED" | null;
  suspended: boolean;
  issued: boolean;
  retired: boolean;
  authEpoch: number;
  revision: number;
  lastEventId: number | null;
};

function nullableInt(row: Record<string, unknown>, key: string, what: string): number | null {
  return row[key] === null ? null : int(row, key, what);
}

function enumValue<T extends string>(row: Record<string, unknown>, key: string, allowed: readonly T[], what: string): T {
  const value = str(row, key, what);
  if (!(allowed as readonly string[]).includes(value)) throw new DbReadError(`${what}: unexpected ${key}`);
  return value as T;
}

const CARD_PROJECTION = `c.card_id, c.batch_id, b.purpose, b.state AS batch_state, c.lifecycle, c.status, c.qa_result,
  c.suspended, c.issued_at IS NOT NULL AS issued, c.retired_at IS NOT NULL AS retired, c.auth_epoch, c.revision,
  c.last_event_id`;

function toObservedCard(row: Record<string, unknown>): ObservedCard {
  const qa = row.qa_result;
  if (qa !== null && qa !== "PASSED" && qa !== "FAILED") throw new DbReadError("card: unexpected qa_result");
  return {
    cardId: str(row, "card_id", "card"),
    batchId: str(row, "batch_id", "card"),
    purpose: str(row, "purpose", "card"),
    batchState: enumValue(row, "batch_state", BATCH_STATES, "card"),
    lifecycle: enumValue(row, "lifecycle", CARD_LIFECYCLES, "card"),
    status: str(row, "status", "card"),
    qaResult: qa,
    suspended: int(row, "suspended", "card") === 1,
    issued: int(row, "issued", "card") === 1,
    retired: int(row, "retired", "card") === 1,
    authEpoch: int(row, "auth_epoch", "card"),
    revision: int(row, "revision", "card"),
    lastEventId: nullableInt(row, "last_event_id", "card"),
  };
}

/** One card with its batch's purpose and state. null only when the query succeeded with no row. */
export async function readCard(db: OperatorDb, cardId: string): Promise<ObservedCard | null> {
  return read("card", async () => {
    const row = await db.first(`SELECT ${CARD_PROJECTION} FROM cards c JOIN batches b ON b.batch_id = c.batch_id WHERE c.card_id = ?1`, cardId);
    return row === null ? null : toObservedCard(row);
  });
}

export async function readBatchCards(db: OperatorDb, batchId: string): Promise<ObservedCard[]> {
  return read("cards", async () => {
    const rows = await db.all(
      `SELECT ${CARD_PROJECTION} FROM cards c JOIN batches b ON b.batch_id = c.batch_id WHERE c.batch_id = ?1 ORDER BY c.card_id`,
      batchId,
    );
    return rows.map(toObservedCard);
  });
}

export type EventRow = { eventId: number; at: number; actor: string; kind: string; cardId: string | null; reasonCode: string | null };

function toEventRow(row: Record<string, unknown>): EventRow {
  return {
    eventId: int(row, "event_id", "event"),
    at: int(row, "at", "event"),
    actor: str(row, "actor", "event"),
    kind: str(row, "kind", "event"),
    cardId: row.card_id === null ? null : str(row, "card_id", "event"),
    reasonCode: row.reason_code === null ? null : str(row, "reason_code", "event"),
  };
}

export async function readEvent(db: OperatorDb, eventId: number): Promise<EventRow | null> {
  return read("event", async () => {
    const row = await db.first("SELECT event_id, at, actor, kind, card_id, reason_code FROM operator_events WHERE event_id = ?1", eventId);
    return row === null ? null : toEventRow(row);
  });
}

/** A card's events (cardId given) or a batch's own events (cardId null), oldest first. */
export async function readEvents(db: OperatorDb, target: { batchId: string; cardId: string | null }): Promise<EventRow[]> {
  return read("events", async () => {
    const rows =
      target.cardId === null
        ? await db.all(
            "SELECT event_id, at, actor, kind, card_id, reason_code FROM operator_events WHERE batch_id = ?1 AND card_id IS NULL ORDER BY event_id",
            target.batchId,
          )
        : await db.all("SELECT event_id, at, actor, kind, card_id, reason_code FROM operator_events WHERE card_id = ?1 ORDER BY event_id", target.cardId);
    return rows.map(toEventRow);
  });
}

/** The batch's newest own event and how many of its cards were ever issued. */
export async function readBatchControl(db: OperatorDb, batchId: string): Promise<{ lastEventId: number | null; everIssued: number } | null> {
  return read("batch", async () => {
    const row = await db.first(
      `SELECT last_event_id, (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id AND c.issued_at IS NOT NULL) AS ever_issued
       FROM batches b WHERE b.batch_id = ?1`,
      batchId,
    );
    return row === null ? null : { lastEventId: nullableInt(row, "last_event_id", "batch"), everIssued: int(row, "ever_issued", "batch") };
  });
}

/**
 * A card event. Batch and card are both named, so the events_card_in_batch trigger also checks
 * membership. The migration 0002 triggers decide whether it applies; nothing else changes a card.
 */
export function cardEventStatement(input: { kind: OperatorEventKind; batchId: string; cardId: string; actor: string; reasonCode: string | null }): Statement {
  return stmt(
    "INSERT INTO operator_events (actor, kind, batch_id, card_id, reason_code) VALUES (?1, ?2, ?3, ?4, ?5)",
    input.actor,
    input.kind,
    input.batchId,
    input.cardId,
    input.reasonCode,
  );
}

export function voidStatement(batchId: string, actor: string, reasonCode: string): Statement {
  return stmt("INSERT INTO operator_events (actor, kind, batch_id, reason_code) VALUES (?1, 'BATCH_VOIDED', ?2, ?3)", actor, batchId, reasonCode);
}

// ---------------------------------------------------------------------------------------------
// Import

export type ImportCard = { cardId: string; salt: Uint8Array; verifier: Uint8Array };
export type ImportInput = {
  batchId: string;
  sku: string;
  hwRevision: string;
  hwLabel: string;
  manifestSha256: Uint8Array;
  pinScheme: string;
  pepperVersion: number;
  actor: string;
  cards: readonly ImportCard[];
};

/**
 * The import, in the order docs/DATABASE.md prescribes: hardware revision (only if missing),
 * batch, cards, then BATCH_IMPORTED last. Run as one atomic batch. Purpose is the literal
 * 'SYNTHETIC': this tooling has no code path that writes any other purpose. Plain INSERTs only:
 * no OR REPLACE, OR IGNORE or upsert, so a conflict fails instead of overwriting.
 */
export function importStatements(input: ImportInput): Statement[] {
  return [...importHeadStatements(input), ...input.cards.map((card) => cardInsertStatement(input, card)), importedEventStatement(input.batchId, input.actor)];
}

/** Hardware revision (only if missing) and the batch row, whose planned count is every card of the plan. */
export function importHeadStatements(input: ImportInput): Statement[] {
  return [
    stmt(
      `INSERT INTO hardware_revisions (sku, hw_revision, label)
       SELECT ?1, ?2, ?3
       WHERE NOT EXISTS (SELECT 1 FROM hardware_revisions WHERE sku = ?1 AND hw_revision = ?2)`,
      input.sku,
      input.hwRevision,
      input.hwLabel,
    ),
    stmt(
      `INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256)
       VALUES (?1, ?2, ?3, 'SYNTHETIC', ?4, ?5)`,
      input.batchId,
      input.sku,
      input.hwRevision,
      input.cards.length,
      input.manifestSha256,
    ),
  ];
}

/** One PROVISIONED card of the batch: scheme and pepper version from the plan. */
export function cardInsertStatement(input: Pick<ImportInput, "batchId" | "pinScheme" | "pepperVersion">, card: ImportCard): Statement {
  return stmt(
    `INSERT INTO cards (card_id, pin_hash, pin_salt, pin_scheme, pepper_version, batch_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
    card.cardId,
    card.verifier,
    card.salt,
    input.pinScheme,
    input.pepperVersion,
    input.batchId,
  );
}

/** Seals the batch: the database accepts it only once every planned card exists. */
export function importedEventStatement(batchId: string, actor: string): Statement {
  return stmt("INSERT INTO operator_events (actor, kind, batch_id) VALUES (?1, 'BATCH_IMPORTED', ?2)", actor, batchId);
}

export function reconcileStatement(batchId: string, actor: string): Statement {
  return stmt("INSERT INTO operator_events (actor, kind, batch_id) VALUES (?1, 'BATCH_RECONCILED', ?2)", actor, batchId);
}
