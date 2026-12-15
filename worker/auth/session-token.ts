import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";

/**
 * Opaque session tokens (docs/SECURITY.md): 32 random bytes, sent to the browser only in an
 * HttpOnly cookie as unpadded base64url (43 characters). D1 stores SHA-256 of the raw bytes,
 * never the token. Nothing here logs or returns the token except to set the cookie.
 */
export const SESSION_TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type SessionToken = { value: string; hash: Uint8Array };

export function newSessionToken(): SessionToken {
  const raw = randomBytes(SESSION_TOKEN_BYTES);
  return { value: raw.toString("base64url"), hash: digest(raw) };
}

/** Digest of a presented cookie value, or null when it cannot be a token we issued. */
export function hashPresentedToken(value: string | null): Uint8Array | null {
  if (value === null || !TOKEN_PATTERN.test(value)) return null;
  const raw = Buffer.from(value, "base64url");
  // Reject non-canonical encodings (stray low bits in the last character).
  if (raw.byteLength !== SESSION_TOKEN_BYTES || raw.toString("base64url") !== value) return null;
  return digest(raw);
}

function digest(raw: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("sha256").update(raw).digest());
}
