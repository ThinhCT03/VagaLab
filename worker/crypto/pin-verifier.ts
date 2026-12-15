import { Buffer } from "node:buffer";
import { createHmac, scrypt, timingSafeEqual } from "node:crypto";
import { isValidPinFormat } from "../../shared/pin.ts";

/**
 * scrypt-v1 PIN verifier from docs/SECURITY.md:
 *   verifier = HMAC-SHA-256(pepper, scrypt(pin, salt, N=16384, r=8, p=5, dkLen=32))
 * One implementation for operator minting, login and rotation. Runs in Node and in workerd (nodejs_compat).
 * Server-only: never import from src/.
 */
export const PIN_SCHEME_V1 = "scrypt-v1";

export const SCRYPT_V1 = {
  N: 16384,
  r: 8,
  p: 5,
  keyLength: 32,
  saltLength: 16,
  /** 128 * N * r = 16 MiB working set; leave headroom above the Node default. */
  maxmem: 64 * 1024 * 1024,
} as const;

/** Minimum pepper size: 32 random bytes, configured as 64 hex characters. */
export const PEPPER_MIN_BYTES = 32;

const HEX_PATTERN = /^(?:[0-9a-f]{2})+$/;

/** Decodes a hex secret. Returns null when malformed or shorter than the minimum, so callers fail closed. */
export function decodeHexSecret(value: unknown, minBytes = PEPPER_MIN_BYTES): Uint8Array | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().toLowerCase();
  if (!HEX_PATTERN.test(hex) || hex.length / 2 < minBytes) return null;
  return new Uint8Array(Buffer.from(hex, "hex"));
}

function scryptAsync(password: Uint8Array, salt: Uint8Array): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      SCRYPT_V1.keyLength,
      { N: SCRYPT_V1.N, r: SCRYPT_V1.r, p: SCRYPT_V1.p, maxmem: SCRYPT_V1.maxmem },
      (error, derived) => (error ? reject(error) : resolve(new Uint8Array(derived))),
    );
  });
}

/** Derives the 32-byte stored verifier. Throws on invalid input; never logs the PIN or secrets. */
export async function derivePinVerifier(pin: string, salt: Uint8Array, pepper: Uint8Array): Promise<Uint8Array> {
  if (!isValidPinFormat(pin)) throw new TypeError("PIN must be six ASCII digits");
  if (salt.byteLength !== SCRYPT_V1.saltLength) throw new TypeError("salt must be 16 bytes");
  if (pepper.byteLength < PEPPER_MIN_BYTES) throw new TypeError("pepper is too short");

  const stretched = await scryptAsync(new TextEncoder().encode(pin), salt);
  return new Uint8Array(createHmac("sha256", pepper).update(stretched).digest());
}

/** Recomputes the verifier and compares in constant time. Malformed PINs return false after equal work. */
export async function verifyPin(
  pin: string,
  salt: Uint8Array,
  pepper: Uint8Array,
  expected: Uint8Array,
): Promise<boolean> {
  const formatOk = isValidPinFormat(pin);
  // Keep timing similar for malformed input by deriving from a fixed dummy PIN.
  const actual = await derivePinVerifier(formatOk ? pin : "000000", salt, pepper);
  if (expected.byteLength !== actual.byteLength) return false;
  return timingSafeEqual(actual, expected) && formatOk;
}
