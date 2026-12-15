import { blob, readInt, type RawRow } from "./d1";

/**
 * Fixed-window attempt counters in auth_limits (docs/SECURITY.md, "Authentication and sessions").
 * A bucket is an opaque 32-byte keyed digest; no raw card ID or IP address is stored.
 *
 * reserveAttempt is a single conditional upsert, so it is atomic in D1 and concurrent requests,
 * from one instance or many, can never take more than `max` attempts in a window:
 *   - no row, or the row's window has expired: start a new window with attempts = 1
 *   - live window below the cap: attempts + 1
 *   - live window at the cap: the WHERE clause refuses the update and RETURNING yields no row
 */

export type Reservation = { allowed: true } | { allowed: false; retryAfter: number };

export async function reserveAttempt(
  db: D1Database,
  bucket: Uint8Array,
  options: { now: number; max: number; windowSeconds: number },
): Promise<Reservation> {
  if (bucket.byteLength !== 32) throw new TypeError("bucket must be 32 bytes");
  const { now, max, windowSeconds } = options;
  const reserved = await db
    .prepare(
      `INSERT INTO auth_limits (bucket, attempts, expires_at) VALUES (?1, 1, ?2 + ?3)
       ON CONFLICT (bucket) DO UPDATE SET
         attempts = CASE WHEN auth_limits.expires_at <= ?2 THEN 1 ELSE auth_limits.attempts + 1 END,
         expires_at = CASE WHEN auth_limits.expires_at <= ?2 THEN ?2 + ?3 ELSE auth_limits.expires_at END
       WHERE auth_limits.expires_at <= ?2 OR auth_limits.attempts < ?4
       RETURNING attempts`,
    )
    .bind(blob(bucket), now, windowSeconds, max)
    .first<RawRow>();
  if (reserved !== null) return { allowed: true };
  // Refused: the live window's end tells the client when to retry.
  const row = await db.prepare("SELECT expires_at FROM auth_limits WHERE bucket = ?1").bind(blob(bucket)).first<RawRow>();
  const expiresAt = row === null ? now + 1 : readInt(row, "expires_at");
  return { allowed: false, retryAfter: Math.max(1, expiresAt - now) };
}

/** Deletes up to `limit` expired buckets. Returns how many were removed. */
export async function purgeExpiredLimits(db: D1Database, now: number, limit: number): Promise<number> {
  const result = await db
    .prepare("DELETE FROM auth_limits WHERE rowid IN (SELECT rowid FROM auth_limits WHERE expires_at <= ?1 LIMIT ?2)")
    .bind(now, limit)
    .run();
  return result.meta.changes;
}
