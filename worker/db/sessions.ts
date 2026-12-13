import type { SessionDto } from "../../shared/dto";
import { blob, readInt, readText } from "./d1";

/**
 * Sessions store only a SHA-256 digest of the token. A session is valid only while its card is
 * ISSUED and still at the epoch the session was created for: a wipe, PIN change, suspension or
 * retirement bumps the epoch and every older session stops matching at once, before cleanup runs.
 */

export type NewSession = {
  tokenHash: Uint8Array;
  cardId: string;
  /** The epoch the PIN was verified against (from readCredential). */
  authEpoch: number;
  expiresAt: number;
  /** Digest of a session the browser presented, replaced only if the new one is created. */
  replaceTokenHash?: Uint8Array;
};

/**
 * INSERT…SELECT guarded by lifecycle and the verified epoch: inserts nothing (returns false) when
 * the card changed since the PIN check. The database trigger sessions_issued_card refuses any
 * other insert path.
 */
export async function createSession(db: D1Database, session: NewSession): Promise<boolean> {
  const insert = db
    .prepare(
      `INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at)
       SELECT ?1, card_id, auth_epoch, ?2 FROM cards
       WHERE card_id = ?3 AND auth_epoch = ?4 AND lifecycle = 'ISSUED'`,
    )
    .bind(blob(session.tokenHash), session.expiresAt, session.cardId, session.authEpoch);
  if (!session.replaceTokenHash) {
    const result = await insert.run();
    return result.meta.changes === 1;
  }
  // Same transaction: the old session goes only if the new one now exists.
  const [inserted] = await db.batch([
    insert,
    db
      .prepare("DELETE FROM sessions WHERE token_hash = ?1 AND EXISTS (SELECT 1 FROM sessions WHERE token_hash = ?2)")
      .bind(blob(session.replaceTokenHash), blob(session.tokenHash)),
  ]);
  return inserted?.meta.changes === 1;
}

/** The live session for a token digest, joined to its card's current epoch and lifecycle. */
export async function readSession(db: D1Database, tokenHash: Uint8Array, now: number): Promise<SessionDto | null> {
  const row = await db
    .prepare(
      `SELECT s.card_id, s.expires_at FROM sessions s
       JOIN cards c ON c.card_id = s.card_id AND c.auth_epoch = s.auth_epoch AND c.lifecycle = 'ISSUED'
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(blob(tokenHash), now)
    .first<Record<string, unknown>>();
  if (row === null) return null;
  return { cardId: readText(row, "card_id"), expiresAt: readInt(row, "expires_at") };
}

/** Logout: deletes exactly the presented session. Idempotent. */
export async function revokeSession(db: D1Database, tokenHash: Uint8Array): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(blob(tokenHash)).run();
}

/** Deletes up to `limit` expired sessions. Returns how many were removed, for cleanup-lag monitoring. */
export async function purgeExpiredSessions(db: D1Database, now: number, limit: number): Promise<number> {
  const result = await db
    .prepare("DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE expires_at <= ?1 LIMIT ?2)")
    .bind(now, limit)
    .run();
  return result.meta.changes;
}
