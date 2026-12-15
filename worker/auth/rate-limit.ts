import { createHmac } from "node:crypto";
import { reserveAttempt } from "../db/limits";

/**
 * PIN-check budget (docs/SECURITY.md): per fixed 15-minute window, at most 5 PIN checks per card
 * ID and 20 per source address, shared by login and every current-PIN recheck (change PIN now,
 * wipe later). Attempts count whether or not the PIN is right, unknown IDs included. The budget is
 * reserved before any credential read or KDF work. If the limiter cannot be reached the caller
 * fails closed with 503.
 */
export const PIN_CHECK_POLICY = {
  windowSeconds: 15 * 60,
  perCard: 5,
  perSource: 20,
} as const;

/**
 * Source address for limiting. Only CF-Connecting-IP is used: Cloudflare sets it at the edge and
 * replaces any client-supplied value, so it is the trusted platform metadata. X-Forwarded-For,
 * X-Real-IP and similar headers are never read. Without the header (local wrangler dev or tests
 * that omit it) every request shares the single bucket "unknown", which is stricter, never looser.
 * IPv6 addresses are limited per /64, the smallest block an end user normally controls.
 */
export function limiterSource(request: Request): string {
  const raw = request.headers.get("CF-Connecting-IP")?.trim() ?? "";
  if (isIpv4(raw)) return `v4:${raw.split(".").map(Number).join(".")}`;
  const v6 = ipv6Prefix64(raw);
  return v6 === null ? "unknown" : `v6:${v6}`;
}

function isIpv4(raw: string): boolean {
  const parts = raw.split(".");
  return parts.length === 4 && parts.every((p) => /^[0-9]{1,3}$/.test(p) && Number(p) <= 255);
}

/** The first four hextets of an IPv6 address, expanded and lowercased, or null if not IPv6. */
export function ipv6Prefix64(raw: string): string | null {
  if (!raw.includes(":") || !/^[0-9a-fA-F:.]+$/.test(raw)) return null;
  const halves = raw.toLowerCase().split("::");
  if (halves.length > 2) return null;
  const parse = (part: string | undefined) => (part ? part.split(":") : []);
  const head = parse(halves[0]);
  const tail = parse(halves[1]);
  // An embedded IPv4 tail (::ffff:1.2.3.4) counts as two hextets; only the first four matter.
  const groups = (list: string[]) => list.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const missing = 8 - groups(head) - groups(tail);
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const full = [...head, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => "0"), ...tail];
  const first = full.slice(0, 4);
  if (first.length < 4 || !first.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return first.map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** HMAC-SHA-256 under RATE_LIMIT_KEY, a key separate from the PIN pepper. */
export function bucketDigest(key: Uint8Array, label: string): Uint8Array {
  return new Uint8Array(createHmac("sha256", key).update(`vagalab-limit-v1|${label}`).digest());
}

export type PinCheckReservation = { allowed: true } | { allowed: false; retryAfter: number };

/**
 * Reserves one PIN check for this card ID and source. The source bucket goes first: a refused
 * source never touches the card's budget, so an exhausted address cannot keep burning a card's
 * attempts. A request that passes the source check and is then refused for the card has used one
 * source attempt, which is intended. Throws on database failure; callers answer 503.
 */
export async function reservePinCheck(
  db: D1Database,
  key: Uint8Array,
  input: { cardId: string; source: string; now: number },
): Promise<PinCheckReservation> {
  const window = { now: input.now, windowSeconds: PIN_CHECK_POLICY.windowSeconds };
  const source = await reserveAttempt(db, bucketDigest(key, `src|${input.source}`), { ...window, max: PIN_CHECK_POLICY.perSource });
  if (!source.allowed) return source;
  return reserveAttempt(db, bucketDigest(key, `card|${input.cardId}`), { ...window, max: PIN_CHECK_POLICY.perCard });
}
