import { Buffer } from "node:buffer";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeCardId } from "../../shared/card-id.ts";
import { manifestSha256 } from "../../shared/manifest.ts";
import { PIN_SCHEME_V1 } from "../../worker/crypto/pin-verifier.ts";
import { SYNTHETIC_PRODUCTS, URL_BASES, isSyntheticBatchId } from "./args.ts";
import { bytesToHex, hexToBytes } from "./db/port.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { batchesDir } from "./home.ts";
import { JOURNAL_FILE, appendJournal } from "./journal.ts";
import { type BatchPlan, PLAN_NOTICE, type PlanFile, nfcUrl } from "./plan.ts";
import { type SealedKind, seal, unseal } from "./sealed.ts";

/**
 * Per-batch artifacts in <operator home>/batches/<batchId>/ (never inside the repository):
 *
 *   plan.json                                      public: identity, card IDs, manifest hash
 *   SYNTHETIC-<batch>-manufacturing-manifest.csv   public: purpose, batch, SKU, revision, ID, test URL
 *   import-material.sealed.json                    private, sealed: card ID, salt, verifier
 *   activation-inserts.sealed.json                 private, sealed: card ID, PIN
 *   journal.jsonl                                  public: what the tool did
 *
 * Files are created with flag "wx" (never overwritten) and mode 0600.
 */
export const PLAN_FILE = "plan.json";
export const IMPORT_MATERIAL_FILE = "import-material.sealed.json";
export const INSERTS_FILE = "activation-inserts.sealed.json";
export const manifestCsvName = (batchId: string) => `SYNTHETIC-${batchId}-manufacturing-manifest.csv`;

export function batchDir(home: string, batchId: string): string {
  if (!isSyntheticBatchId(batchId)) throw new OperatorError(EXIT.REFUSED, "not a synthetic batch ID");
  return path.join(batchesDir(home), batchId);
}

/** Synthetic batch IDs that have a local artifact directory. */
export function localBatchIds(home: string): string[] {
  const dir = batchesDir(home);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => isSyntheticBatchId(name));
}

function writePrivate(file: string, content: string): void {
  writeFileSync(file, content, { encoding: "utf8", mode: 0o600, flag: "wx" });
}

export function manifestCsv(plan: PlanFile): string {
  const rows = plan.cardIds.map((cardId) =>
    ["SYNTHETIC", plan.batchId, plan.sku, plan.hwRevision, cardId, nfcUrl(plan.nfcUrlBase, cardId)].join(","),
  );
  return `${["purpose", "batch_id", "sku", "hw_revision", "card_id", "nfc_url"].join(",")}\n${rows.join("\n")}\n`;
}

type MaterialPayload = { cards: { cardId: string; salt: string; verifier: string }[] };
type InsertsPayload = { notice: string; batchId: string; cards: { cardId: string; pin: string }[] };

function sealJson(key: Uint8Array, batchId: string, kind: SealedKind, value: unknown): string {
  return `${JSON.stringify(seal(key, batchId, kind, Buffer.from(JSON.stringify(value), "utf8")), null, 2)}\n`;
}

/**
 * Writes every artifact of a new plan, then the PLANNED journal entry last. A directory that
 * already exists means the batch ID is taken locally: refused, nothing is touched. If a write
 * fails part-way, the directory this call created is removed so no half plan remains.
 */
export function writeBatchArtifacts(home: string, plan: BatchPlan, artifactKey: Uint8Array): string {
  const dir = batchDir(home, plan.file.batchId);
  try {
    mkdirSync(dir, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new OperatorError(EXIT.CONFLICT, `local artifacts for ${plan.file.batchId} already exist; batch IDs are never reused`);
    }
    throw error;
  }
  try {
    const material: MaterialPayload = {
      cards: plan.cards.map((card) => ({ cardId: card.cardId, salt: bytesToHex(card.salt), verifier: bytesToHex(card.verifier) })),
    };
    const inserts: InsertsPayload = {
      notice: PLAN_NOTICE,
      batchId: plan.file.batchId,
      cards: plan.cards.map((card) => ({ cardId: card.cardId, pin: card.pin })),
    };
    writePrivate(path.join(dir, PLAN_FILE), `${JSON.stringify(plan.file, null, 2)}\n`);
    writePrivate(path.join(dir, manifestCsvName(plan.file.batchId)), manifestCsv(plan.file));
    writePrivate(path.join(dir, IMPORT_MATERIAL_FILE), sealJson(artifactKey, plan.file.batchId, "import-material", material));
    writePrivate(path.join(dir, INSERTS_FILE), sealJson(artifactKey, plan.file.batchId, "activation-inserts", inserts));
    appendJournal(dir, "PLANNED", `${plan.file.count} cards`);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

const PLAN_INVALID = (batchId: string) => `plan.json for ${batchId} failed validation; it may have been edited. Stop and review.`;

/** Reads plan.json and checks every field, including that the manifest hash still matches. */
export async function readPlan(home: string, batchId: string): Promise<PlanFile> {
  const file = path.join(batchDir(home, batchId), PLAN_FILE);
  if (!existsSync(file)) throw new OperatorError(EXIT.NOT_READY, `no local plan for ${batchId}; plan it first with npm run operator:plan`);
  let value: Partial<PlanFile>;
  try {
    value = JSON.parse(readFileSync(file, "utf8")) as Partial<PlanFile>;
  } catch {
    throw new OperatorError(EXIT.REVIEW, PLAN_INVALID(batchId));
  }
  const cardIds = Array.isArray(value.cardIds) ? value.cardIds : [];
  const valid =
    value.format === "vagalab-batch-plan-v1" &&
    value.purpose === "SYNTHETIC" &&
    value.notice === PLAN_NOTICE &&
    value.batchId === batchId &&
    typeof value.sku === "string" &&
    typeof value.hwRevision === "string" &&
    Boolean(SYNTHETIC_PRODUCTS[value.sku]?.[value.hwRevision]) &&
    value.count === cardIds.length &&
    cardIds.length > 0 &&
    cardIds.every((id) => typeof id === "string" && normalizeCardId(id) === id) &&
    typeof value.manifestSha256 === "string" &&
    (Object.values(URL_BASES) as string[]).includes(value.nfcUrlBase ?? "") &&
    value.pinScheme === PIN_SCHEME_V1 &&
    value.pepperVersion === 1 &&
    typeof value.createdAt === "string";
  if (!valid) throw new OperatorError(EXIT.REVIEW, PLAN_INVALID(batchId));
  const plan = value as PlanFile;
  let recomputed: string;
  try {
    recomputed = bytesToHex(await manifestSha256({ batchId, sku: plan.sku, hwRevision: plan.hwRevision, cardIds: plan.cardIds }));
  } catch {
    throw new OperatorError(EXIT.REVIEW, PLAN_INVALID(batchId));
  }
  if (recomputed !== plan.manifestSha256) throw new OperatorError(EXIT.REVIEW, `${PLAN_INVALID(batchId)} (manifest hash differs)`);
  return plan;
}

export type MaterialCard = { cardId: string; salt: Uint8Array; verifier: Uint8Array };

export function hasImportMaterial(home: string, batchId: string): boolean {
  return existsSync(path.join(batchDir(home, batchId), IMPORT_MATERIAL_FILE));
}

function readSealed(home: string, batchId: string, file: string, kind: SealedKind, key: Uint8Array): unknown {
  const full = path.join(batchDir(home, batchId), file);
  if (!existsSync(full)) throw new OperatorError(EXIT.NOT_READY, `${file} for ${batchId} is missing`);
  let envelope: unknown;
  try {
    envelope = JSON.parse(readFileSync(full, "utf8"));
  } catch {
    throw new OperatorError(EXIT.REVIEW, `${file} for ${batchId} is unreadable`);
  }
  try {
    return JSON.parse(Buffer.from(unseal(key, envelope, batchId, kind)).toString("utf8"));
  } catch (error) {
    if (error instanceof OperatorError) throw error;
    throw new OperatorError(EXIT.REVIEW, `${file} for ${batchId} has unexpected content`);
  }
}

/** Unseals the import material and checks it covers exactly the plan's card IDs. */
export function readImportMaterial(home: string, plan: PlanFile, key: Uint8Array): MaterialCard[] {
  const payload = readSealed(home, plan.batchId, IMPORT_MATERIAL_FILE, "import-material", key) as Partial<MaterialPayload>;
  const cards = Array.isArray(payload.cards) ? payload.cards : [];
  const invalid = () => new OperatorError(EXIT.REVIEW, `import material for ${plan.batchId} does not match its plan`);
  const out: MaterialCard[] = [];
  for (const card of cards) {
    if (typeof card?.cardId !== "string" || typeof card.salt !== "string" || typeof card.verifier !== "string") throw invalid();
    let salt: Uint8Array;
    let verifier: Uint8Array;
    try {
      salt = hexToBytes(card.salt);
      verifier = hexToBytes(card.verifier);
    } catch {
      throw invalid();
    }
    if (salt.byteLength !== 16 || verifier.byteLength !== 32) throw invalid();
    out.push({ cardId: card.cardId, salt, verifier });
  }
  const ids = out.map((card) => card.cardId).sort();
  if (ids.length !== plan.cardIds.length || ids.some((id, i) => id !== plan.cardIds[i])) throw invalid();
  return out;
}

/** Unseals activation inserts. Only the explicit `inserts --decrypt-to` command and tests call this. */
export function readActivationInserts(home: string, plan: PlanFile, key: Uint8Array): { cardId: string; pin: string }[] {
  const payload = readSealed(home, plan.batchId, INSERTS_FILE, "activation-inserts", key) as Partial<InsertsPayload>;
  const cards = Array.isArray(payload.cards) ? payload.cards : [];
  const valid =
    payload.batchId === plan.batchId &&
    cards.length === plan.cardIds.length &&
    cards.every((card) => typeof card?.cardId === "string" && typeof card.pin === "string" && /^[0-9]{6}$/.test(card.pin));
  if (!valid) throw new OperatorError(EXIT.REVIEW, `activation inserts for ${plan.batchId} do not match its plan`);
  return cards.map((card) => ({ cardId: card.cardId, pin: card.pin }));
}

export function removeImportMaterial(home: string, batchId: string): boolean {
  const file = path.join(batchDir(home, batchId), IMPORT_MATERIAL_FILE);
  if (!existsSync(file)) return false;
  unlinkSync(file);
  return true;
}

export function artifactFiles(home: string, batchId: string): string[] {
  const dir = batchDir(home, batchId);
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

export { JOURNAL_FILE };
