import { CARD_ID_ALPHABET } from "../../shared/card-id";
import type { OperatorEventKind } from "../../shared/card-state";
import { manifestSha256 } from "../../shared/manifest";
import type { SqlRunner } from "../support/sql-runner";
import verifierFixture from "./pin-verifier-v1.json";

/**
 * Synthetic card fixtures. Every card goes through the same path operator tooling will use:
 * hardware revision, batch with manifest hash, PROVISIONED cards, BATCH_IMPORTED, then operator
 * events. Credentials come from the precomputed scrypt-v1 fixture (test-only pepper), so no test
 * runs scrypt to seed a card. No production data, no real people.
 */

export const SYNTHETIC_SKU = "VL-SC1";
export const SYNTHETIC_HW_REVISION = "1.0";
export const FIXTURE_ACTOR = "op-test";

const [firstCase] = verifierFixture.cases;
if (!firstCase) throw new Error("pin-verifier fixture has no cases");

/** PIN 012345 with its salt and verifier under the fixture pepper. */
export const FIXTURE_CREDENTIAL = {
  pin: firstCase.pin,
  pepper: hexBytes(verifierFixture.pepperHex),
  salt: hexBytes(firstCase.saltHex),
  verifier: hexBytes(firstCase.verifierHex),
} as const;

let cardSequence = 0;
let batchSequence = 0;

/** Distinct valid card IDs, deterministic per test file. */
export function nextCardIds(count: number): string[] {
  return Array.from({ length: count }, () => {
    let n = ++cardSequence + 32 ** 5; // start with a non-"2" first symbol
    let id = "";
    for (let i = 0; i < 6; i++) {
      id = CARD_ID_ALPHABET[n % 32] + id;
      n = Math.floor(n / 32);
    }
    return id;
  });
}

export function nextBatchId(): string {
  return `B2026-${++batchSequence}`;
}

export async function ensureHardwareRevision(sql: SqlRunner): Promise<void> {
  // INSERT…SELECT inserts no row when it already exists, so the insert-once trigger never fires.
  await sql.run(
    `INSERT INTO hardware_revisions (sku, hw_revision, label)
     SELECT ?1, ?2, 'Synthetic test revision'
     WHERE NOT EXISTS (SELECT 1 FROM hardware_revisions WHERE sku = ?1 AND hw_revision = ?2)`,
    SYNTHETIC_SKU,
    SYNTHETIC_HW_REVISION,
  );
}

export type ProvisionOptions = {
  count?: number;
  cardIds?: string[];
  batchId?: string;
  /** Insert this many of the planned cards (default: all). Fewer leaves an incomplete import. */
  insertCount?: number;
  /** Record BATCH_IMPORTED after the inserts (default: true when every card was inserted). */
  recordImport?: boolean;
};

export async function provisionBatch(sql: SqlRunner, options: ProvisionOptions = {}): Promise<{ batchId: string; cardIds: string[] }> {
  const cardIds = options.cardIds ?? nextCardIds(options.count ?? 1);
  const batchId = options.batchId ?? nextBatchId();
  await ensureHardwareRevision(sql);
  const hash = await manifestSha256({ batchId, sku: SYNTHETIC_SKU, hwRevision: SYNTHETIC_HW_REVISION, cardIds });
  await sql.run(
    `INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256)
     VALUES (?1, ?2, ?3, 'SYNTHETIC', ?4, ?5)`,
    batchId,
    SYNTHETIC_SKU,
    SYNTHETIC_HW_REVISION,
    cardIds.length,
    hash,
  );
  const insertCount = options.insertCount ?? cardIds.length;
  for (const cardId of cardIds.slice(0, insertCount)) {
    await sql.run(
      "INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?1, ?2, ?3, ?4)",
      cardId,
      FIXTURE_CREDENTIAL.verifier,
      FIXTURE_CREDENTIAL.salt,
      batchId,
    );
  }
  if (options.recordImport ?? insertCount === cardIds.length) {
    await recordEvent(sql, { kind: "BATCH_IMPORTED", batchId });
  }
  return { batchId, cardIds };
}

export type EventInput = {
  kind: OperatorEventKind;
  cardId?: string;
  batchId?: string;
  reason?: string;
  actor?: string;
};

export async function recordEvent(sql: SqlRunner, event: EventInput): Promise<void> {
  await sql.run(
    "INSERT INTO operator_events (actor, kind, batch_id, card_id, reason_code) VALUES (?1, ?2, ?3, ?4, ?5)",
    event.actor ?? FIXTURE_ACTOR,
    event.kind,
    event.batchId ?? null,
    event.cardId ?? null,
    event.reason ?? null,
  );
}

/** A reconciled batch of PROVISIONED cards, ready for QA. */
export async function reconciledBatch(sql: SqlRunner, options: ProvisionOptions = {}) {
  const batch = await provisionBatch(sql, options);
  await recordEvent(sql, { kind: "BATCH_RECONCILED", batchId: batch.batchId });
  return batch;
}

/** ISSUED, UNCLAIMED cards with the fixture PIN. */
export async function issuedCards(sql: SqlRunner, count = 1) {
  const batch = await reconciledBatch(sql, { count });
  for (const cardId of batch.cardIds) {
    await recordEvent(sql, { kind: "QA_PASSED", cardId });
    await recordEvent(sql, { kind: "CARD_ISSUED", cardId });
  }
  return batch;
}

/** Owner-style activation of an ISSUED card as REDIRECT (what a SAVE leaves behind). */
export async function activateRedirect(sql: SqlRunner, cardId: string, targetUrl = "https://example.com/synthetic"): Promise<void> {
  await sql.run(
    `UPDATE cards SET status = 'ACTIVE', mode = 'REDIRECT', target_url = ?2, consent_at = 1767225600,
       consent_version = 'v1', revision = revision + 1 WHERE card_id = ?1`,
    cardId,
    targetUrl,
  );
}

/** A session row at the card's current epoch, as a successful login would leave it. */
export async function insertSession(sql: SqlRunner, cardId: string, tokenHash: Uint8Array, expiresAt: number): Promise<void> {
  await sql.run(
    `INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at)
     SELECT ?1, card_id, auth_epoch, ?3 FROM cards WHERE card_id = ?2`,
    tokenHash,
    cardId,
    expiresAt,
  );
}

/** Synthetic 32-byte token digest: a repeated byte, never a real token. */
export function syntheticTokenHash(seed: number): Uint8Array {
  return new Uint8Array(32).fill(seed & 0xff);
}

function hexBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}
