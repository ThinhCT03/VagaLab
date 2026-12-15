import { purgeExpiredLimits } from "../db/limits";
import { purgeExpiredSessions } from "../db/sessions";

/** Expired sessions and limiter buckets, removed in bounded batches (docs/SECURITY.md: hourly). */
export const PURGE_BATCH = 500;
export const PURGE_MAX_BATCHES = 20;

export async function purgeExpired(db: D1Database, now: number): Promise<{ sessions: number; limits: number }> {
  let sessions = 0;
  let limits = 0;
  for (let i = 0; i < PURGE_MAX_BATCHES; i++) {
    const removed = await purgeExpiredSessions(db, now, PURGE_BATCH);
    sessions += removed;
    if (removed < PURGE_BATCH) break;
  }
  for (let i = 0; i < PURGE_MAX_BATCHES; i++) {
    const removed = await purgeExpiredLimits(db, now, PURGE_BATCH);
    limits += removed;
    if (removed < PURGE_BATCH) break;
  }
  return { sessions, limits };
}
