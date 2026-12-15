import { randomBytes, randomInt } from "node:crypto";
import { CARD_ID_ALPHABET, CARD_ID_LENGTH } from "../../shared/card-id.ts";
import { SCRYPT_V1 } from "../../worker/crypto/pin-verifier.ts";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Cryptographically secure identifiers and synthetic credentials (docs/SECURITY.md, "Issuance").
 * Card IDs: each symbol is one random byte masked to 5 bits. 256 is a multiple of 32, so the
 * alphabet is drawn uniformly without rejection. PINs: uniform over 000000–999999, kept as
 * six-character strings so leading zeroes survive. Salts: 16 independent random bytes per card.
 *
 * RandomSource exists so tests can force collisions and leading-zero PINs; the CLI always uses
 * secureRandom.
 */
export type RandomSource = {
  bytes(length: number): Uint8Array;
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
};

export const secureRandom: RandomSource = {
  bytes: (length) => new Uint8Array(randomBytes(length)),
  int: (maxExclusive) => randomInt(0, maxExclusive),
};

export function generateCardId(rng: RandomSource): string {
  const bytes = rng.bytes(CARD_ID_LENGTH);
  let id = "";
  for (let i = 0; i < CARD_ID_LENGTH; i++) id += CARD_ID_ALPHABET[(bytes[i] ?? 0) & 31];
  return id;
}

export function generatePin(rng: RandomSource): string {
  return String(rng.int(1_000_000)).padStart(6, "0");
}

export function generateSalt(rng: RandomSource): Uint8Array {
  const salt = rng.bytes(SCRYPT_V1.saltLength);
  if (salt.byteLength !== SCRYPT_V1.saltLength) throw new Error("random source returned a short salt");
  return salt;
}

/** Returns which of the given IDs already exist anywhere in the database (any lifecycle). */
export type TakenLookup = (cardIds: readonly string[]) => Promise<ReadonlySet<string>>;

export const MAX_COLLISION_ROUNDS = 10;

/**
 * Generates `count` distinct card IDs that the database does not hold, including retired ones.
 * Duplicates inside the batch and IDs already taken are regenerated; after MAX_COLLISION_ROUNDS
 * rounds that still collide the plan is refused rather than looping.
 */
export async function generateUniqueCardIds(
  count: number,
  rng: RandomSource,
  isTaken: TakenLookup,
): Promise<{ cardIds: string[]; regenerated: number }> {
  const accepted = new Set<string>();
  let regenerated = 0;
  for (let round = 0; round < MAX_COLLISION_ROUNDS; round++) {
    const candidates: string[] = [];
    let attempts = 0;
    while (accepted.size + candidates.length < count) {
      if (++attempts > count * 20) break;
      const id = generateCardId(rng);
      if (accepted.has(id) || candidates.includes(id)) {
        regenerated++;
        continue;
      }
      candidates.push(id);
    }
    const taken = candidates.length > 0 ? await isTaken(candidates) : new Set<string>();
    for (const id of candidates) {
      if (taken.has(id)) regenerated++;
      else accepted.add(id);
    }
    if (accepted.size === count) return { cardIds: [...accepted], regenerated };
  }
  throw new OperatorError(EXIT.CONFLICT, `could not generate ${count} unused card IDs after ${MAX_COLLISION_ROUNDS} rounds; nothing was written`);
}
