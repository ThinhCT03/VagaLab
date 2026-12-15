import { normalizeCardId } from "./card-id.ts";
import { isValidBatchId, isValidHwRevision, isValidSku } from "./manufacturing.ts";

/**
 * Batch manifest, canonical form v1 (docs/DATABASE.md, "Batch manifest").
 *
 * The manifest binds a batch's identity to its exact set of public card IDs. Its SHA-256 is stored
 * in batches.manifest_sha256 when the batch is created and recomputed from the database during
 * reconciliation. The text is ASCII (so its UTF-8 bytes are the same characters), every line ends
 * with a single LF (no CR, including after the last line), there is no BOM and no other whitespace:
 *
 *   vagalab-manifest-v1
 *   batch:<batch_id>
 *   sku:<sku>
 *   hw:<hw_revision>
 *   count:<number of card IDs, decimal, no leading zeroes>
 *   <card ID>            one line per card, sorted ascending by character code, no duplicates
 *
 * Card IDs and identifiers must already be in canonical form; this module refuses anything else
 * rather than normalizing it, so two tools can never hash different spellings of one batch.
 */
export const MANIFEST_VERSION = "vagalab-manifest-v1";

export type ManifestInput = {
  batchId: string;
  sku: string;
  hwRevision: string;
  cardIds: readonly string[];
};

export function canonicalManifest(input: ManifestInput): string {
  if (!isValidBatchId(input.batchId)) throw new TypeError("invalid batch ID");
  if (!isValidSku(input.sku)) throw new TypeError("invalid SKU");
  if (!isValidHwRevision(input.hwRevision)) throw new TypeError("invalid hardware revision");
  if (input.cardIds.length === 0) throw new TypeError("a manifest needs at least one card");
  for (const id of input.cardIds) {
    if (normalizeCardId(id) !== id) throw new TypeError("card IDs must be canonical");
  }
  const sorted = [...input.cardIds].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1]) throw new TypeError("duplicate card ID in manifest");
  }
  const lines = [
    MANIFEST_VERSION,
    `batch:${input.batchId}`,
    `sku:${input.sku}`,
    `hw:${input.hwRevision}`,
    `count:${sorted.length}`,
    ...sorted,
  ];
  return `${lines.join("\n")}\n`;
}

/** SHA-256 of the canonical manifest's UTF-8 bytes (Web Crypto: Node, workerd and browsers). */
export async function manifestSha256(input: ManifestInput): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(canonicalManifest(input));
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

/** What the database holds for a batch, read back after an import attempt. */
export type ObservedBatch = {
  sku: string;
  hwRevision: string;
  plannedCount: number;
  manifestSha256: Uint8Array;
  state: "IMPORTED" | "RECONCILED" | "VOID";
  /** True once the BATCH_IMPORTED event exists: the import's final statement committed. */
  importRecorded: boolean;
  cardIds: readonly string[];
};

/**
 * Outcome of comparing a planned batch with the database after an import attempt.
 * - ABSENT: nothing committed. The same plan may be imported again.
 * - INCOMPLETE: the batch row exists but the import did not finish. Stop: no printing or issuance
 *   is possible (the database refuses reconciliation). An operator reviews and either completes
 *   the missing rows from the same plan or voids the batch with a reason. Never automatic.
 * - MISMATCH: identity, count or manifest differs from the plan. Stop and review; never print.
 * - COMMITTED: everything matches and the import was recorded. Reconciliation may proceed.
 * - RECONCILED / VOID: already decided earlier. A replay is refused.
 */
export type ImportAssessment = "ABSENT" | "INCOMPLETE" | "MISMATCH" | "COMMITTED" | "RECONCILED" | "VOID";

export async function assessImport(plan: ManifestInput, observed: ObservedBatch | null): Promise<ImportAssessment> {
  if (observed === null) return "ABSENT";
  if (observed.state === "VOID") return "VOID";
  const expectedHash = await manifestSha256(plan);
  const identityMatches =
    observed.sku === plan.sku &&
    observed.hwRevision === plan.hwRevision &&
    observed.plannedCount === plan.cardIds.length &&
    bytesEqual(observed.manifestSha256, expectedHash);
  if (!identityMatches) return "MISMATCH";

  const planned = new Set(plan.cardIds);
  if (observed.cardIds.some((id) => !planned.has(id))) return "MISMATCH";
  if (observed.cardIds.length < plan.cardIds.length || !observed.importRecorded) return "INCOMPLETE";

  const observedHash = await manifestSha256({ ...plan, cardIds: observed.cardIds });
  if (!bytesEqual(observedHash, expectedHash)) return "MISMATCH";
  return observed.state === "RECONCILED" ? "RECONCILED" : "COMMITTED";
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
