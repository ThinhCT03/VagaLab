import type { SessionDto } from "../../shared/dto";
import { readSession } from "../db/sessions";
import { readSessionCookie } from "./cookie";
import { hashPresentedToken } from "./session-token";

/** Unix seconds. One clock read per request, passed to every statement. */
export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export type PresentedSession =
  /** No cookie, or a value that cannot be a token we issued. */
  | { kind: "NONE"; hadCookie: boolean }
  /** A well-formed token that matches no live session (expired, revoked or older epoch). */
  | { kind: "STALE"; tokenHash: Uint8Array }
  | { kind: "LIVE"; tokenHash: Uint8Array; session: SessionDto };

/**
 * The session the browser presents, checked against D1 on every call: the row must exist, be
 * unexpired, and match its card's current auth_epoch while the card is ISSUED. Throws on database
 * failure; callers answer 503.
 */
export async function presentedSession(db: D1Database, request: Request, now: number): Promise<PresentedSession> {
  const cookie = readSessionCookie(request);
  const tokenHash = hashPresentedToken(cookie);
  if (tokenHash === null) return { kind: "NONE", hadCookie: cookie !== null };
  const session = await readSession(db, tokenHash, now);
  return session === null ? { kind: "STALE", tokenHash } : { kind: "LIVE", tokenHash, session };
}
