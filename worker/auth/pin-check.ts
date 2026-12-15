import { derivePinVerifier, PIN_SCHEME_V1, verifyPin } from "../crypto/pin-verifier";
import type { CredentialRow } from "../db/rows";

/**
 * Checks a PIN against a credential read by readCredential, or against a fixed dummy verifier
 * when the card is unknown or not ISSUED. Both paths run the same scrypt-v1 work, so a response
 * does not reveal whether the ID exists through an obvious timing gap. The timing is similar, not
 * proven identical: the database read and branch costs still differ slightly (docs/SECURITY.md).
 *
 * Only pepper version 1 exists. A credential with another scheme or pepper version cannot be
 * checked with the configured key material, so the result is UNSUPPORTED (callers answer 503
 * after the same dummy work) and nothing is authorized.
 */
export type PinCheck = "MATCH" | "MISMATCH" | "UNSUPPORTED";

const DUMMY_SALT = new Uint8Array(16).fill(0x5a);
const DUMMY_PIN = "000000";

export async function checkPin(credential: CredentialRow | null, pin: string, peppers: { v1: Uint8Array }): Promise<PinCheck> {
  if (credential === null) {
    await dummyWork(pin, peppers.v1);
    return "MISMATCH";
  }
  if (credential.pinScheme !== PIN_SCHEME_V1 || credential.pepperVersion !== 1) {
    await dummyWork(pin, peppers.v1);
    return "UNSUPPORTED";
  }
  return (await verifyPin(pin, credential.pinSalt, peppers.v1, credential.pinHash)) ? "MATCH" : "MISMATCH";
}

async function dummyWork(pin: string, pepper: Uint8Array): Promise<void> {
  // Same KDF and HMAC as a real check; the result is discarded.
  await derivePinVerifier(/^[0-9]{6}$/.test(pin) ? pin : DUMMY_PIN, DUMMY_SALT, pepper);
}
