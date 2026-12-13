import { readBytes, readFlag, readInt, readText } from "./d1";
import type { CredentialRow } from "./rows";

/**
 * The only module that selects pin_hash and pin_salt. Login and current-PIN rechecks read here,
 * verify with worker/crypto/pin-verifier, then pass the same authEpoch and revision to the guarded
 * mutation, so a PIN checked against an older credential can never authorize a write.
 *
 * Cards that are not ISSUED (PROVISIONED, QUARANTINED, RETIRED) return null, exactly like an
 * unknown ID, so a caller cannot tell an unissued card from an absent one.
 */
export async function readCredential(db: D1Database, cardId: string): Promise<CredentialRow | null> {
  const row = await db
    .prepare(
      `SELECT card_id, pin_hash, pin_salt, pin_scheme, pepper_version, auth_epoch, revision, suspended
       FROM cards WHERE card_id = ?1 AND lifecycle = 'ISSUED'`,
    )
    .bind(cardId)
    .first<Record<string, unknown>>();
  if (row === null) return null;
  return {
    cardId: readText(row, "card_id"),
    pinHash: readBytes(row, "pin_hash", 32),
    pinSalt: readBytes(row, "pin_salt", 16),
    pinScheme: readText(row, "pin_scheme"),
    pepperVersion: readInt(row, "pepper_version"),
    authEpoch: readInt(row, "auth_epoch"),
    revision: readInt(row, "revision"),
    suspended: readFlag(row, "suspended"),
  };
}
