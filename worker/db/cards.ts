import { CARD_MODES, CARD_STATUSES, type CardStatus } from "../../shared/card-state";
import type { BioProfile, OwnerCardDto, PublicResolution } from "../../shared/dto";
import {
  blob,
  DbShapeError,
  readEnum,
  readFlag,
  readInt,
  readNullableEnum,
  readNullableInt,
  readNullableText,
  readText,
  type RawRow,
} from "./d1";
import type { OwnerCardRow } from "./rows";

/**
 * Card configuration access (docs/DATABASE.md, "Write contract").
 *
 * Every owner statement names its columns, requires lifecycle = 'ISSUED' and a live session at the
 * card's current epoch inside the same statement, checks the expected revision and starting
 * state, and bumps revision. A statement that changes no row is diagnosed and reported; it is
 * never retried. Inputs are validated by the caller (slice 4 routes) before they reach SQL; the
 * schema's CHECK constraints are the second layer.
 */

/** The owner's session, as presented by the browser (token digest only) at request time. */
export type OwnerContext = { tokenHash: Uint8Array; cardId: string; now: number };

export type MutationError = "SESSION_REQUIRED" | "NOT_FOUND" | "SUSPENDED" | "REVISION_CONFLICT" | "INVALID_STATE";
export type MutationResult = { ok: true; revision: number; status: CardStatus } | { ok: false; error: MutationError };

/** ?1 token digest, ?2 now. A live session for this card at its current epoch. */
const LIVE_SESSION = `EXISTS (SELECT 1 FROM sessions s WHERE s.token_hash = ?1 AND s.card_id = cards.card_id
  AND s.auth_epoch = cards.auth_epoch AND s.expires_at > ?2)`;

const OWNER_COLUMNS = `card_id, revision, status, suspended, mode, target_url, bio_json, lost_phone, lost_note,
  tap_count, consent_version, consent_at, bank_consent_at`;

// ---------------------------------------------------------------------------------------------
// Public resolution (used by /t/{id} from slice 5)

/**
 * Projects only the current public fields of an ISSUED, unsuspended card: the destination while
 * ACTIVE, the recovery contact only while LOST. Every other card, including PROVISIONED,
 * QUARANTINED and RETIRED ones, is NOT_FOUND, indistinguishable from an unknown ID.
 */
export async function readResolution(db: D1Database, cardId: string): Promise<PublicResolution> {
  const row = await db
    .prepare(
      `SELECT card_id, revision, status, mode,
         CASE WHEN status = 'ACTIVE' AND mode = 'REDIRECT' THEN target_url END AS target_url,
         CASE WHEN status = 'ACTIVE' AND mode = 'BIO' THEN bio_json END AS bio_json,
         CASE WHEN status = 'LOST' THEN lost_phone END AS lost_phone,
         CASE WHEN status = 'LOST' THEN lost_note END AS lost_note
       FROM cards WHERE card_id = ?1 AND lifecycle = 'ISSUED' AND suspended = 0`,
    )
    .bind(cardId)
    .first<RawRow>();
  if (row === null) return { kind: "NOT_FOUND" };

  const id = readText(row, "card_id");
  const revision = readInt(row, "revision");
  const status = readEnum(row, "status", CARD_STATUSES);
  if (status === "UNCLAIMED") return { kind: "SETUP", cardId: id };
  if (status === "LOST") {
    return { kind: "LOST", cardId: id, revision, lostPhone: readText(row, "lost_phone"), lostNote: readNullableText(row, "lost_note") };
  }
  const mode = readEnum(row, "mode", CARD_MODES);
  if (mode === "REDIRECT") return { kind: "REDIRECT", cardId: id, revision, targetUrl: readText(row, "target_url") };
  return { kind: "BIO", cardId: id, revision, bio: parseBio(readText(row, "bio_json")) };
}

/**
 * Counts a successful ACTIVE or LOST resolution (waitUntil). Only for the revision that was
 * served, so a delayed increment after a wipe or edit changes nothing. No revision bump.
 */
export async function incrementTapCount(db: D1Database, cardId: string, servedRevision: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE cards SET tap_count = tap_count + 1
       WHERE card_id = ?1 AND revision = ?2 AND lifecycle = 'ISSUED' AND suspended = 0 AND status IN ('ACTIVE','LOST')`,
    )
    .bind(cardId, servedRevision)
    .run();
  return result.meta.changes === 1;
}

// ---------------------------------------------------------------------------------------------
// Owner reads

export async function readOwnerCard(db: D1Database, ctx: OwnerContext): Promise<OwnerCardDto | null> {
  const row = await db
    .prepare(`SELECT ${OWNER_COLUMNS} FROM cards WHERE card_id = ?3 AND lifecycle = 'ISSUED' AND ${LIVE_SESSION}`)
    .bind(blob(ctx.tokenHash), ctx.now, ctx.cardId)
    .first<RawRow>();
  return row === null ? null : toOwnerDto(readOwnerRow(row));
}

function readOwnerRow(row: RawRow): OwnerCardRow {
  return {
    cardId: readText(row, "card_id"),
    revision: readInt(row, "revision"),
    status: readEnum(row, "status", CARD_STATUSES),
    suspended: readFlag(row, "suspended"),
    mode: readNullableEnum(row, "mode", CARD_MODES),
    targetUrl: readNullableText(row, "target_url"),
    bioJson: readNullableText(row, "bio_json"),
    lostPhone: readNullableText(row, "lost_phone"),
    lostNote: readNullableText(row, "lost_note"),
    tapCount: readInt(row, "tap_count"),
    consentVersion: readNullableText(row, "consent_version"),
    consentAt: readNullableInt(row, "consent_at"),
    bankConsentAt: readNullableInt(row, "bank_consent_at"),
  };
}

/** Built field by field in API.md order: nothing from the row is passed through unnamed. */
function toOwnerDto(row: OwnerCardRow): OwnerCardDto {
  return {
    cardId: row.cardId,
    revision: row.revision,
    status: row.status,
    suspended: row.suspended,
    mode: row.mode,
    targetUrl: row.targetUrl,
    bio: row.bioJson === null ? null : parseBio(row.bioJson),
    lostPhone: row.lostPhone,
    lostNote: row.lostNote,
    tapCount: row.tapCount,
    consentVersion: row.consentVersion,
    consentAt: row.consentAt,
    bankConsentAt: row.bankConsentAt,
  };
}

// ---------------------------------------------------------------------------------------------
// Owner mutations

export type DestinationInput = {
  revision: number;
  consentVersion: string;
} & ({ mode: "REDIRECT"; targetUrl: string } | { mode: "BIO"; bio: BioProfile });

/**
 * SAVE from UNCLAIMED or ACTIVE, not while suspended. Replaces the whole destination (no merge),
 * keeps the first acceptance time per consent version, and keeps the bank consent time only while
 * the same bank account stays on the profile.
 */
export async function saveDestination(db: D1Database, ctx: OwnerContext, input: DestinationInput): Promise<MutationResult> {
  const targetUrl = input.mode === "REDIRECT" ? input.targetUrl : null;
  const bioJson = input.mode === "BIO" ? JSON.stringify(input.bio) : null;
  const vietQr = input.mode === "BIO" ? (input.bio.vietQr ?? null) : null;
  const statement = db
    .prepare(
      `UPDATE cards SET status = 'ACTIVE', mode = ?5, target_url = ?6, bio_json = ?7,
         consent_at = CASE WHEN consent_version IS ?8 THEN consent_at ELSE ?2 END,
         consent_version = ?8,
         bank_consent_at = CASE
           WHEN ?9 IS NULL THEN NULL
           WHEN bank_consent_at IS NOT NULL AND json_extract(bio_json, '$.vietQr.bankBin') IS ?9
             AND json_extract(bio_json, '$.vietQr.accountNo') IS ?10 THEN bank_consent_at
           ELSE ?2 END,
         revision = revision + 1, updated_at = ?2
       WHERE card_id = ?3 AND revision = ?4 AND lifecycle = 'ISSUED' AND suspended = 0
         AND status IN ('UNCLAIMED','ACTIVE') AND ${LIVE_SESSION}
       RETURNING revision, status`,
    )
    .bind(
      blob(ctx.tokenHash),
      ctx.now,
      ctx.cardId,
      input.revision,
      input.mode,
      targetUrl,
      bioJson,
      input.consentVersion,
      vietQr?.bankBin ?? null,
      vietQr?.accountNo ?? null,
    );
  return guarded(db, ctx, statement, { revision: input.revision, from: ["UNCLAIMED", "ACTIVE"], allowSuspended: false });
}

/** LOST_ON from ACTIVE or LOST, not while suspended. A replacement drops an omitted note. */
export async function enableLost(
  db: D1Database,
  ctx: OwnerContext,
  input: { revision: number; lostPhone: string; lostNote: string | null },
): Promise<MutationResult> {
  const statement = db
    .prepare(
      `UPDATE cards SET status = 'LOST', lost_phone = ?5, lost_note = ?6, revision = revision + 1, updated_at = ?2
       WHERE card_id = ?3 AND revision = ?4 AND lifecycle = 'ISSUED' AND suspended = 0
         AND status IN ('ACTIVE','LOST') AND ${LIVE_SESSION}
       RETURNING revision, status`,
    )
    .bind(blob(ctx.tokenHash), ctx.now, ctx.cardId, input.revision, input.lostPhone, input.lostNote);
  return guarded(db, ctx, statement, { revision: input.revision, from: ["ACTIVE", "LOST"], allowSuspended: false });
}

/** LOST_OFF from LOST, not while suspended. Clears phone and note atomically. */
export async function disableLost(db: D1Database, ctx: OwnerContext, input: { revision: number }): Promise<MutationResult> {
  const statement = db
    .prepare(
      `UPDATE cards SET status = 'ACTIVE', lost_phone = NULL, lost_note = NULL, revision = revision + 1, updated_at = ?2
       WHERE card_id = ?3 AND revision = ?4 AND lifecycle = 'ISSUED' AND suspended = 0
         AND status = 'LOST' AND ${LIVE_SESSION}
       RETURNING revision, status`,
    )
    .bind(blob(ctx.tokenHash), ctx.now, ctx.cardId, input.revision);
  return guarded(db, ctx, statement, { revision: input.revision, from: ["LOST"], allowSuspended: false });
}

/** The credential the caller verified the current PIN against (from readCredential). */
export type VerifiedCredential = { revision: number; authEpoch: number };

/**
 * Wipe: allowed while suspended and never lifts suspension. Clears all owner content, keeps the
 * PIN and ID, bumps auth_epoch and revision in the same guarded UPDATE, then removes only the
 * sessions of older epochs. Sessions fail at once even if that cleanup were delayed.
 */
export async function wipeCard(db: D1Database, ctx: OwnerContext, verified: VerifiedCredential): Promise<MutationResult> {
  const statement = db
    .prepare(
      `UPDATE cards SET status = 'UNCLAIMED', mode = NULL, target_url = NULL, bio_json = NULL,
         lost_phone = NULL, lost_note = NULL, consent_at = NULL, consent_version = NULL, bank_consent_at = NULL,
         tap_count = 0, auth_epoch = auth_epoch + 1, revision = revision + 1, updated_at = ?2
       WHERE card_id = ?3 AND revision = ?4 AND auth_epoch = ?5 AND lifecycle = 'ISSUED' AND ${LIVE_SESSION}
       RETURNING revision, status`,
    )
    .bind(blob(ctx.tokenHash), ctx.now, ctx.cardId, verified.revision, verified.authEpoch);
  return guardedWithSessionCleanup(db, ctx, statement, verified);
}

export type NewPin = { pinHash: Uint8Array; pinSalt: Uint8Array; pinScheme: string; pepperVersion: number };

/** Change PIN: allowed while suspended. New verifier and salt, epoch bump, older sessions removed. */
export async function changePin(
  db: D1Database,
  ctx: OwnerContext,
  verified: VerifiedCredential,
  pin: NewPin,
): Promise<MutationResult> {
  if (pin.pinHash.byteLength !== 32 || pin.pinSalt.byteLength !== 16) throw new TypeError("invalid PIN material");
  const statement = db
    .prepare(
      `UPDATE cards SET pin_hash = ?6, pin_salt = ?7, pin_scheme = ?8, pepper_version = ?9,
         auth_epoch = auth_epoch + 1, revision = revision + 1, updated_at = ?2
       WHERE card_id = ?3 AND revision = ?4 AND auth_epoch = ?5 AND lifecycle = 'ISSUED' AND ${LIVE_SESSION}
       RETURNING revision, status`,
    )
    .bind(
      blob(ctx.tokenHash),
      ctx.now,
      ctx.cardId,
      verified.revision,
      verified.authEpoch,
      blob(pin.pinHash),
      blob(pin.pinSalt),
      pin.pinScheme,
      pin.pepperVersion,
    );
  return guardedWithSessionCleanup(db, ctx, statement, verified);
}

// ---------------------------------------------------------------------------------------------
// Guarded execution and diagnosis

type Expectation = { revision: number; from: readonly CardStatus[]; allowSuspended: boolean };

async function guarded(
  db: D1Database,
  ctx: OwnerContext,
  statement: D1PreparedStatement,
  expected: Expectation,
): Promise<MutationResult> {
  const row = await statement.first<RawRow>();
  if (row !== null) return readMutationRow(row);
  return { ok: false, error: await diagnose(db, ctx, expected) };
}

async function guardedWithSessionCleanup(
  db: D1Database,
  ctx: OwnerContext,
  statement: D1PreparedStatement,
  verified: VerifiedCredential,
): Promise<MutationResult> {
  // One transaction. The DELETE removes only sessions below the card's current epoch, so it is
  // harmless when the guarded UPDATE changed nothing.
  const [updated] = await db.batch<RawRow>([
    statement,
    db
      .prepare("DELETE FROM sessions WHERE card_id = ?1 AND auth_epoch < (SELECT auth_epoch FROM cards WHERE card_id = ?1)")
      .bind(ctx.cardId),
  ]);
  const row = updated?.results[0];
  if (row) return readMutationRow(row);
  // Any state qualifies, suspended included. A changed epoch shows up as a dead session (the
  // session joins on the current epoch) or, after a re-login, as a revision conflict.
  return { ok: false, error: await diagnose(db, ctx, { revision: verified.revision, from: CARD_STATUSES, allowSuspended: true }) };
}

function readMutationRow(row: RawRow): MutationResult {
  return { ok: true, revision: readInt(row, "revision"), status: readEnum(row, "status", CARD_STATUSES) };
}

/**
 * Explains why a guarded statement changed nothing, from a fresh primary read. Order matters:
 * a missing or foreign session never reveals anything about the card.
 */
async function diagnose(db: D1Database, ctx: OwnerContext, expected: Expectation): Promise<MutationError> {
  const row = await db
    .prepare(
      `SELECT s.card_id, c.revision, c.status, c.suspended FROM sessions s
       JOIN cards c ON c.card_id = s.card_id AND c.auth_epoch = s.auth_epoch AND c.lifecycle = 'ISSUED'
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(blob(ctx.tokenHash), ctx.now)
    .first<RawRow>();
  if (row === null) return "SESSION_REQUIRED";
  if (readText(row, "card_id") !== ctx.cardId) return "NOT_FOUND";
  if (readFlag(row, "suspended") && !expected.allowSuspended) return "SUSPENDED";
  if (readInt(row, "revision") !== expected.revision) return "REVISION_CONFLICT";
  if (!expected.from.includes(readEnum(row, "status", CARD_STATUSES))) return "INVALID_STATE";
  // Everything matches now, so the row changed and changed back between the two reads.
  return "REVISION_CONFLICT";
}

// ---------------------------------------------------------------------------------------------
// Stored Bio

/** Stored Bio JSON was validated before it was written; a different shape is a storage fault. */
export function parseBio(json: string): BioProfile {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new DbShapeError("bio_json");
  }
  if (!isRecord(value) || typeof value.displayName !== "string" || !Array.isArray(value.links)) {
    throw new DbShapeError("bio_json");
  }
  const links = value.links.map((link) => {
    if (!isRecord(link) || typeof link.label !== "string" || typeof link.url !== "string") throw new DbShapeError("bio_json");
    return { label: link.label, url: link.url };
  });
  const bio: BioProfile = { displayName: value.displayName, links };
  if (value.role !== undefined) bio.role = requireString(value.role);
  if (value.bio !== undefined) bio.bio = requireString(value.bio);
  if (value.vietQr !== undefined) {
    const qr = value.vietQr;
    if (!isRecord(qr)) throw new DbShapeError("bio_json");
    bio.vietQr = { bankBin: requireString(qr.bankBin), accountNo: requireString(qr.accountNo), accountName: requireString(qr.accountName) };
  }
  return bio;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown): string {
  if (typeof value !== "string") throw new DbShapeError("bio_json");
  return value;
}
