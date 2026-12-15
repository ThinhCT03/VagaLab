import { availableParallelism } from "node:os";
import { manifestSha256 } from "../../shared/manifest.ts";
import { PIN_SCHEME_V1, derivePinVerifier } from "../../worker/crypto/pin-verifier.ts";
import { URL_BASES, type UrlBaseName } from "./args.ts";
import { bytesToHex } from "./db/port.ts";
import { type RandomSource, type TakenLookup, generatePin, generateSalt, generateUniqueCardIds } from "./generate.ts";

/**
 * Builds a synthetic batch plan in memory: unique card IDs, PINs, salts, scrypt-v1 verifiers and
 * the manifest v1 hash. No file or database writes happen here.
 *
 * The KDF is the production derivePinVerifier, run with bounded concurrency (scrypt uses the libuv
 * thread pool; each derivation needs 16 MiB). `derive` can be replaced only through this module's
 * API, for fast unit tests; the CLI never passes a replacement.
 */
export type Deriver = (pin: string, salt: Uint8Array, pepper: Uint8Array) => Promise<Uint8Array>;

export type PlannedCard = { cardId: string; pin: string; salt: Uint8Array; verifier: Uint8Array };

export type PlanFile = {
  format: "vagalab-batch-plan-v1";
  purpose: "SYNTHETIC";
  notice: string;
  batchId: string;
  sku: string;
  hwRevision: string;
  count: number;
  cardIds: string[];
  manifestSha256: string;
  nfcUrlBase: string;
  pinScheme: string;
  pepperVersion: number;
  createdAt: string;
};

export type BatchPlan = { file: PlanFile; cards: PlannedCard[]; regenerated: number };

export const PLAN_NOTICE = "SYNTHETIC TEST BATCH - NOT FOR PRODUCTION MANUFACTURING";

export function defaultConcurrency(): number {
  return Math.max(1, Math.min(4, availableParallelism()));
}

export type PlanInput = {
  batchId: string;
  sku: string;
  hwRevision: string;
  count: number;
  urlBase: UrlBaseName;
  pepper: Uint8Array;
  pepperVersion: number;
};

export type PlanDeps = {
  rng: RandomSource;
  isTaken: TakenLookup;
  concurrency: number;
  derive?: Deriver;
  now?: () => Date;
};

/** Runs `fn` over `items` with at most `limit` in flight; results keep input order. */
export async function mapBounded<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await fn(items[index] as T, index);
    }
  });
  await Promise.all(workers);
  return results;
}

const compareAscii = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export async function buildPlan(input: PlanInput, deps: PlanDeps): Promise<BatchPlan> {
  const derive = deps.derive ?? derivePinVerifier;
  const { cardIds, regenerated } = await generateUniqueCardIds(input.count, deps.rng, deps.isTaken);
  const sorted = [...cardIds].sort(compareAscii);
  const credentials = sorted.map((cardId) => ({ cardId, pin: generatePin(deps.rng), salt: generateSalt(deps.rng) }));
  const cards = await mapBounded(credentials, deps.concurrency, async (card) => ({
    ...card,
    verifier: await derive(card.pin, card.salt, input.pepper),
  }));
  const hash = await manifestSha256({ batchId: input.batchId, sku: input.sku, hwRevision: input.hwRevision, cardIds: sorted });
  return {
    regenerated,
    cards,
    file: {
      format: "vagalab-batch-plan-v1",
      purpose: "SYNTHETIC",
      notice: PLAN_NOTICE,
      batchId: input.batchId,
      sku: input.sku,
      hwRevision: input.hwRevision,
      count: sorted.length,
      cardIds: sorted,
      manifestSha256: bytesToHex(hash),
      nfcUrlBase: URL_BASES[input.urlBase],
      pinScheme: PIN_SCHEME_V1,
      pepperVersion: input.pepperVersion,
      createdAt: (deps.now ?? (() => new Date()))().toISOString(),
    },
  };
}

export function nfcUrl(base: string, cardId: string): string {
  return `${base}/t/${cardId}`;
}
