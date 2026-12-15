import { Buffer } from "node:buffer";
import { createHash, createHmac } from "node:crypto";
import { URL_BASES } from "./args.ts";
import { readActivationInserts, readPlan } from "./artifacts.ts";
import { type OperatorDb, type SqlParam, type Statement, bytesEqual, bytesToHex, stmt, toBytes } from "./db/port.ts";
import { cardInsertStatement, importHeadStatements } from "./db/queries.ts";
import { EXIT, OperatorError } from "./errors.ts";
import type { Deriver } from "./plan.ts";

/**
 * SYNTHETIC cards for a future staging D1 (docs/STAGING.md "Synthetic cards on staging").
 *
 * The source is a RECONCILED batch in the local staging state, made by a staging operator home.
 * The output is one SQL file that replays exactly what the tooling did locally, through the same
 * guarded path the 0002 triggers enforce:
 *
 *   hardware revision (only if missing), batch row, every card (PROVISIONED, verifier and salt),
 *   then every operator event of the batch in its original order: BATCH_IMPORTED,
 *   BATCH_RECONCILED, QA_PASSED, CARD_ISSUED, …
 *
 * Plain INSERTs only, so a second run fails on the batch row instead of overwriting anything, and
 * every prefix of the file is a state the triggers accept: an interrupted apply leaves cards that
 * are at most less far along (never issued without their CARD_ISSUED). The file holds verifiers and
 * salts, never a PIN or the pepper; it is sensitive operational data and lives outside the
 * repository with mode 0600 until it is applied and deleted.
 */

export const STAGING_MAX_CARDS = 20;
export const STAGING_SQL_FORMAT = "vagalab-staging-sql-v1";

/** Event kinds a staging batch may carry. Voids and retirements never reach staging. */
const BATCH_EVENTS = ["BATCH_IMPORTED", "BATCH_RECONCILED"] as const;
const CARD_EVENTS = ["QA_PASSED", "QA_FAILED", "CARD_ISSUED", "CARD_QUARANTINED", "CARD_SUSPENDED", "CARD_UNSUSPENDED"] as const;

/**
 * A short, one-way tag of the pepper, so a SQL file, a home and an operator's notes can be matched
 * without ever showing the pepper. HMAC with a fixed label; 64 bits; reveals nothing usable.
 */
export function pepperFingerprint(pepper: Uint8Array): string {
  return createHmac("sha256", pepper).update("vagalab-pepper-fingerprint-v1").digest("hex").slice(0, 16);
}

function literal(value: SqlParam): string {
  if (value === null) return "NULL";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new OperatorError(EXIT.INTERNAL, "refusing a non-integer SQL value");
    return String(value);
  }
  if (typeof value === "string") {
    // Every string here is an ID, a code or a fixed label: control characters mean a bug.
    if (/[\u0000-\u001f\u007f]/.test(value)) throw new OperatorError(EXIT.INTERNAL, "refusing a control character in a SQL value");
    return `'${value.replaceAll("'", "''")}'`;
  }
  return `X'${bytesToHex(value)}'`;
}

/** One statement as a single line of SQL with its parameters inlined as literals. */
export function renderStatement(statement: Statement): string {
  const sql = statement.sql.replace(/\s+/g, " ").trim();
  const rendered = sql.replace(/\?(\d+)/g, (_match, index: string) => {
    const i = Number(index) - 1;
    if (i < 0 || i >= statement.params.length) throw new OperatorError(EXIT.INTERNAL, "SQL parameter out of range");
    return literal(statement.params[i] ?? null);
  });
  return `${rendered};`;
}

function eventStatement(event: SourceEvent, batchId: string): Statement {
  return stmt(
    "INSERT INTO operator_events (actor, kind, batch_id, card_id, reason_code) VALUES (?1, ?2, ?3, ?4, ?5)",
    event.actor,
    event.kind,
    batchId,
    event.cardId,
    event.reasonCode,
  );
}

// ---------------------------------------------------------------------------------------------
// Snapshot: what the staging copy must equal, compared without ever printing a verifier or salt.

type SourceEvent = { actor: string; kind: string; cardId: string | null; reasonCode: string | null };

export type BatchSnapshot = {
  batch: { sku: string; hwRevision: string; purpose: string; plannedCount: number; manifest: string; state: string; label: string };
  cards: {
    cardId: string;
    lifecycle: string;
    status: string;
    qaResult: string | null;
    suspended: number;
    issued: number;
    retired: number;
    authEpoch: number;
    revision: number;
    pinScheme: string;
    pepperVersion: number;
    pinHash: string;
    pinSalt: string;
    tapCount: number;
    mode: string | null;
    targetUrl: string | null;
  }[];
  events: SourceEvent[];
};

const text = (row: Record<string, unknown>, key: string): string => {
  const value = row[key];
  if (typeof value !== "string") throw new OperatorError(EXIT.REVIEW, `database read failed (unexpected ${key}); nothing was written`);
  return value;
};
const textOrNull = (row: Record<string, unknown>, key: string): string | null => (row[key] === null ? null : text(row, key));
const int = (row: Record<string, unknown>, key: string): number => {
  const value = row[key];
  if (typeof value !== "number" || !Number.isInteger(value)) throw new OperatorError(EXIT.REVIEW, `database read failed (unexpected ${key}); nothing was written`);
  return value;
};
const hex = (row: Record<string, unknown>, key: string): string => {
  const bytes = toBytes(row[key]);
  if (bytes === null) throw new OperatorError(EXIT.REVIEW, `database read failed (unexpected ${key}); nothing was written`);
  return bytesToHex(bytes);
};

/** Everything about one batch that staging must reproduce. null when the batch does not exist. */
export async function snapshotBatch(db: OperatorDb, batchId: string): Promise<BatchSnapshot | null> {
  const batch = await db.first(
    `SELECT b.sku, b.hw_revision, b.purpose, b.planned_count, b.manifest_sha256, b.state, h.label
     FROM batches b JOIN hardware_revisions h ON h.sku = b.sku AND h.hw_revision = b.hw_revision
     WHERE b.batch_id = ?1`,
    batchId,
  );
  if (batch === null) return null;
  const cards = await db.all(
    `SELECT card_id, lifecycle, status, qa_result, suspended, issued_at IS NOT NULL AS issued,
       retired_at IS NOT NULL AS retired, auth_epoch, revision, pin_scheme, pepper_version, pin_hash,
       pin_salt, tap_count, mode, target_url
     FROM cards WHERE batch_id = ?1 ORDER BY card_id`,
    batchId,
  );
  const events = await db.all(
    "SELECT actor, kind, card_id, reason_code FROM operator_events WHERE batch_id = ?1 ORDER BY event_id",
    batchId,
  );
  return {
    batch: {
      sku: text(batch, "sku"),
      hwRevision: text(batch, "hw_revision"),
      purpose: text(batch, "purpose"),
      plannedCount: int(batch, "planned_count"),
      manifest: hex(batch, "manifest_sha256"),
      state: text(batch, "state"),
      label: text(batch, "label"),
    },
    cards: cards.map((row) => ({
      cardId: text(row, "card_id"),
      lifecycle: text(row, "lifecycle"),
      status: text(row, "status"),
      qaResult: textOrNull(row, "qa_result"),
      suspended: int(row, "suspended"),
      issued: int(row, "issued"),
      retired: int(row, "retired"),
      authEpoch: int(row, "auth_epoch"),
      revision: int(row, "revision"),
      pinScheme: text(row, "pin_scheme"),
      pepperVersion: int(row, "pepper_version"),
      pinHash: hex(row, "pin_hash"),
      pinSalt: hex(row, "pin_salt"),
      tapCount: int(row, "tap_count"),
      mode: textOrNull(row, "mode"),
      targetUrl: textOrNull(row, "target_url"),
    })),
    events: events.map((row) => ({
      actor: text(row, "actor"),
      kind: text(row, "kind"),
      cardId: textOrNull(row, "card_id"),
      reasonCode: textOrNull(row, "reason_code"),
    })),
  };
}

/** Differences between two snapshots, as field names and card IDs only (never values of secrets). */
export function compareSnapshots(expected: BatchSnapshot, actual: BatchSnapshot | null): string[] {
  if (actual === null) return ["batch missing"];
  const problems: string[] = [];
  for (const key of Object.keys(expected.batch) as (keyof BatchSnapshot["batch"])[]) {
    if (expected.batch[key] !== actual.batch[key]) problems.push(`batch ${key} differs`);
  }
  const actualCards = new Map(actual.cards.map((card) => [card.cardId, card]));
  if (actual.cards.length !== expected.cards.length) problems.push(`card count ${actual.cards.length}, expected ${expected.cards.length}`);
  for (const card of expected.cards) {
    const other = actualCards.get(card.cardId);
    if (!other) {
      problems.push(`card ${card.cardId} missing`);
      continue;
    }
    for (const key of Object.keys(card) as (keyof typeof card)[]) {
      if (card[key] !== other[key]) problems.push(`card ${card.cardId} ${key} differs`);
    }
  }
  if (JSON.stringify(expected.events) !== JSON.stringify(actual.events)) problems.push("operator event sequence differs");
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Building the file

export type StagingSql = {
  batchId: string;
  sql: string;
  statements: string[];
  bodySha256: string;
  pepperFingerprint: string;
  snapshot: BatchSnapshot;
  lifecycles: Record<string, number>;
};

export type StagingSource = {
  db: OperatorDb;
  home: string;
  batchId: string;
  pepper: Uint8Array;
  artifactKey: Uint8Array;
  derive: Deriver;
};

function refuse(code: number, message: string): never {
  throw new OperatorError(code as (typeof EXIT)[keyof typeof EXIT], message);
}

/**
 * Checks the batch end to end and renders the SQL. Every refusal happens before anything is
 * written. The credential check derives each card's verifier from its sealed insert and the
 * home's pepper, so a file that passes can only contain cards that sign in with that pepper.
 */
export async function buildStagingSql(source: StagingSource): Promise<StagingSql> {
  const { db, home, batchId, pepper, artifactKey, derive } = source;
  const snapshot = await snapshotBatch(db, batchId);
  if (snapshot === null) refuse(EXIT.NOT_READY, `${batchId} is not in the staging state: issue and reconcile it there first`);
  const { batch, cards, events } = snapshot;

  if (batch.purpose !== "SYNTHETIC") refuse(EXIT.REFUSED, `${batchId} is not a SYNTHETIC batch; only synthetic cards ever go to staging`);
  if (batch.state === "VOID") refuse(EXIT.REFUSED, `${batchId} is VOID: a void batch never goes to staging`);
  if (batch.state !== "RECONCILED") refuse(EXIT.REVIEW, `${batchId} is ${batch.state}, not RECONCILED: an incomplete or uncertain import never goes to staging`);
  if (cards.length !== batch.plannedCount) refuse(EXIT.REVIEW, `${batchId} has ${cards.length} of ${batch.plannedCount} planned cards: incomplete`);
  if (cards.length > STAGING_MAX_CARDS) refuse(EXIT.REFUSED, `${batchId} has ${cards.length} cards; staging takes at most ${STAGING_MAX_CARDS} per batch`);
  const retired = cards.filter((card) => card.lifecycle === "RETIRED" || card.retired === 1);
  if (retired.length > 0) refuse(EXIT.REFUSED, `${batchId} has ${retired.length} RETIRED card(s) (${retired.map((c) => c.cardId).join(", ")}): issue a new batch for staging`);
  const used = cards.filter((card) => card.status !== "UNCLAIMED" || card.mode !== null || card.targetUrl !== null || card.tapCount !== 0);
  if (used.length > 0) refuse(EXIT.REVIEW, `${batchId} has owner data on ${used.length} card(s): staging cards must be unclaimed`);

  const batchEvents = events.filter((event) => event.cardId === null);
  if (batchEvents.length !== 2 || batchEvents[0]?.kind !== "BATCH_IMPORTED" || batchEvents[1]?.kind !== "BATCH_RECONCILED") {
    refuse(EXIT.REVIEW, `${batchId} does not have exactly one import and one reconciliation as its batch events`);
  }
  if (events[0]?.kind !== "BATCH_IMPORTED" || events[1]?.kind !== "BATCH_RECONCILED") {
    refuse(EXIT.REVIEW, `${batchId}: card events before the reconciliation; review the batch`);
  }
  const unexpected = events.filter((event) =>
    event.cardId === null ? !(BATCH_EVENTS as readonly string[]).includes(event.kind) : !(CARD_EVENTS as readonly string[]).includes(event.kind),
  );
  if (unexpected.length > 0) refuse(EXIT.REFUSED, `${batchId} has events that never go to staging: ${[...new Set(unexpected.map((e) => e.kind))].join(", ")}`);

  // The local plan: same cards and manifest, the staging URL base, scheme-v1 with pepper version 1.
  const plan = await readPlan(home, batchId);
  if (plan.nfcUrlBase !== URL_BASES.staging) {
    refuse(EXIT.REFUSED, `${batchId} was planned for ${plan.nfcUrlBase}, not the staging origin ${URL_BASES.staging}: its manifest would point tags elsewhere`);
  }
  const planIds = [...plan.cardIds].sort();
  if (JSON.stringify(planIds) !== JSON.stringify(cards.map((card) => card.cardId))) refuse(EXIT.REVIEW, `${batchId}: database cards differ from the local plan`);
  if (plan.manifestSha256 !== batch.manifest) refuse(EXIT.REVIEW, `${batchId}: manifest hash differs from the local plan`);
  if (cards.some((card) => card.pinScheme !== plan.pinScheme || card.pepperVersion !== plan.pepperVersion)) {
    refuse(EXIT.REVIEW, `${batchId}: a card's PIN scheme or pepper version differs from the plan`);
  }

  // Credentials: every verifier must derive from its insert's PIN with this home's pepper.
  let inserts: { cardId: string; pin: string }[];
  try {
    inserts = readActivationInserts(home, plan, artifactKey);
  } catch {
    refuse(EXIT.NOT_READY, `the sealed activation inserts of ${batchId} are missing or unreadable, so its credentials cannot be checked; issue a new batch`);
  }
  const pins = new Map(inserts.map((insert) => [insert.cardId, insert.pin]));
  const drift: string[] = [];
  for (const card of cards) {
    const pin = pins.get(card.cardId);
    const derived = pin === undefined ? null : await derive(pin, Buffer.from(card.pinSalt, "hex"), pepper);
    if (derived === null || !bytesEqual(derived, Buffer.from(card.pinHash, "hex"))) drift.push(card.cardId);
  }
  if (drift.length > 0) {
    refuse(EXIT.REVIEW, `credentials of ${drift.length} card(s) (${drift.join(", ")}) do not match this home's pepper: they would not sign in on staging`);
  }

  const statements: Statement[] = [
    ...importHeadStatements({
      batchId,
      sku: batch.sku,
      hwRevision: batch.hwRevision,
      hwLabel: batch.label,
      manifestSha256: Buffer.from(batch.manifest, "hex"),
      pinScheme: plan.pinScheme,
      pepperVersion: plan.pepperVersion,
      actor: "unused",
      cards: cards.map((card) => ({ cardId: card.cardId, salt: new Uint8Array(0), verifier: new Uint8Array(0) })),
    }),
    ...cards.map((card) =>
      cardInsertStatement(
        { batchId, pinScheme: card.pinScheme, pepperVersion: card.pepperVersion },
        { cardId: card.cardId, salt: Buffer.from(card.pinSalt, "hex"), verifier: Buffer.from(card.pinHash, "hex") },
      ),
    ),
    ...events.map((event) => eventStatement(event, batchId)),
  ];
  const lines = statements.map(renderStatement);
  const body = `${lines.join("\n")}\n`;
  const bodySha256 = createHash("sha256").update(body).digest("hex");
  const fingerprint = pepperFingerprint(pepper);
  const lifecycles: Record<string, number> = {};
  for (const card of cards) lifecycles[card.lifecycle] = (lifecycles[card.lifecycle] ?? 0) + 1;
  const header = [
    `-- ${STAGING_SQL_FORMAT} · SYNTHETIC · ${batchId} · ${cards.length} cards · ${events.length} events`,
    `-- pepper fingerprint ${fingerprint} (one-way tag of the staging home's pepper; the pepper itself is not in this file)`,
    `-- body sha256 ${bodySha256}`,
    "-- Contains PIN verifiers and salts: sensitive. Keep outside the repository, apply once, then delete.",
    "-- Apply only to the staging D1 (docs/STAGING.md). Plain INSERTs: a second apply fails and changes nothing.",
  ];
  return { batchId, sql: `${header.join("\n")}\n${body}`, statements: lines, bodySha256, pepperFingerprint: fingerprint, snapshot, lifecycles };
}

/** Header fields of a written file, for the rehearsal and for re-checking a file later. */
export function readStagingHeader(sql: string): { batchId: string; fingerprint: string; bodySha256: string; bodyOk: boolean } | null {
  const lines = sql.split("\n");
  const first = /^-- vagalab-staging-sql-v1 · SYNTHETIC · (B0-\d+) · /.exec(lines[0] ?? "");
  const fp = /^-- pepper fingerprint ([0-9a-f]{16}) /.exec(lines[1] ?? "");
  const sha = /^-- body sha256 ([0-9a-f]{64})$/.exec(lines[2] ?? "");
  if (!first || !fp || !sha) return null;
  const body = lines.filter((line) => !line.startsWith("--")).join("\n");
  const bodyOk = createHash("sha256").update(body).digest("hex") === sha[1];
  return { batchId: first[1] ?? "", fingerprint: fp[1] ?? "", bodySha256: sha[1] ?? "", bodyOk };
}

// ---------------------------------------------------------------------------------------------
// Rehearsal: apply the file to a fresh, migrated local database twice and compare.

/** A fresh database with every migration and no rows, that a SQL file can be applied to. */
export type RehearsalTarget = {
  label: string;
  /** Applies the file; false if the database refused it (nothing is retried). */
  apply(file: string): Promise<boolean>;
  open(): Promise<OperatorDb>;
  dispose(): void;
};

export async function rehearseStagingSql(
  target: RehearsalTarget,
  file: string,
  expected: StagingSql,
  credentials: { pins: Map<string, string>; pepper: Uint8Array; derive: Deriver },
): Promise<{ problems: string[]; replayRefused: boolean }> {
  const problems: string[] = [];
  if (!(await target.apply(file))) return { problems: ["the fresh database refused the file"], replayRefused: false };
  const check = async (label: string) => {
    const db = await target.open();
    try {
      const snapshot = await snapshotBatch(db, expected.batchId);
      problems.push(...compareSnapshots(expected.snapshot, snapshot).map((problem) => `${label}: ${problem}`));
      const others = await db.first("SELECT count(*) AS n FROM batches WHERE batch_id <> ?1", expected.batchId);
      if (others?.n !== 0) problems.push(`${label}: unexpected other batches`);
      for (const card of snapshot?.cards ?? []) {
        const pin = credentials.pins.get(card.cardId);
        const derived = pin === undefined ? null : await credentials.derive(pin, Buffer.from(card.pinSalt, "hex"), credentials.pepper);
        if (derived === null || !bytesEqual(derived, Buffer.from(card.pinHash, "hex"))) problems.push(`${label}: card ${card.cardId} would not sign in`);
      }
    } finally {
      await db.close();
    }
  };
  await check("after apply");
  const replayAccepted = await target.apply(file);
  if (replayAccepted) problems.push("a second apply was accepted");
  await check("after a refused second apply");
  return { problems, replayRefused: !replayAccepted };
}
