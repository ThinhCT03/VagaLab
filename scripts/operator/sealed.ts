import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Sealed envelope v1 for private synthetic artifacts (import material, activation inserts).
 * AES-256-GCM, random 96-bit IV, 128-bit tag. The additional authenticated data binds the
 * format, purpose, batch and artifact kind, so a file cannot be swapped between batches or kinds,
 * and any change to the ciphertext, IV or tag fails closed with one generic message.
 */
export const SEALED_FORMAT = "vagalab-sealed-v1";
export type SealedKind = "import-material" | "activation-inserts";

export type SealedEnvelope = {
  format: typeof SEALED_FORMAT;
  purpose: "SYNTHETIC";
  notice: string;
  batchId: string;
  kind: SealedKind;
  iv: string;
  tag: string;
  ciphertext: string;
};

const NOTICE = "Synthetic test data, encrypted. Not for production manufacturing.";

function aad(batchId: string, kind: SealedKind): Buffer {
  return Buffer.from(`${SEALED_FORMAT}|SYNTHETIC|${batchId}|${kind}`, "utf8");
}

export function seal(key: Uint8Array, batchId: string, kind: SealedKind, plaintext: Uint8Array): SealedEnvelope {
  if (key.byteLength !== 32) throw new TypeError("artifact key must be 32 bytes");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(batchId, kind));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    format: SEALED_FORMAT,
    purpose: "SYNTHETIC",
    notice: NOTICE,
    batchId,
    kind,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

const OPEN_FAILED = "sealed artifact could not be opened (wrong key, batch or kind, or the file was altered)";

export function unseal(key: Uint8Array, envelope: unknown, batchId: string, kind: SealedKind): Uint8Array {
  const value = envelope as Partial<SealedEnvelope> | null;
  if (
    value === null ||
    typeof value !== "object" ||
    value.format !== SEALED_FORMAT ||
    value.purpose !== "SYNTHETIC" ||
    value.batchId !== batchId ||
    value.kind !== kind ||
    typeof value.iv !== "string" ||
    typeof value.tag !== "string" ||
    typeof value.ciphertext !== "string"
  ) {
    throw new OperatorError(EXIT.REVIEW, OPEN_FAILED);
  }
  try {
    const iv = Buffer.from(value.iv, "base64");
    const tag = Buffer.from(value.tag, "base64");
    if (iv.byteLength !== 12 || tag.byteLength !== 16) throw new Error("bad lengths");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad(batchId, kind));
    decipher.setAuthTag(tag);
    return new Uint8Array(Buffer.concat([decipher.update(Buffer.from(value.ciphertext, "base64")), decipher.final()]));
  } catch {
    throw new OperatorError(EXIT.REVIEW, OPEN_FAILED);
  }
}
