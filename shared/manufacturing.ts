/**
 * Manufacturing identifiers. Each validator accepts exactly what the matching CHECK constraint in
 * migration 0002 accepts, so tooling rejects a bad value before SQL does. Operator codes and
 * reason codes are opaque tokens: never a name, an email address or free text.
 */

/** Largest batch the pilot tooling may plan. The database allows up to 10 000; tooling enforces this. */
export const PILOT_BATCH_LIMIT = 100;

const SKU_PATTERN = /^VL-[A-Z0-9]{1,13}$/;
const HW_REVISION_PATTERN = /^[0-9]+\.[0-9]+$/;
const BATCH_ID_PATTERN = /^B[0-9]+-[0-9]+$/;
const ACTOR_PATTERN = /^op-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REASON_PATTERN = /^[A-Z][A-Z0-9_]*[A-Z0-9]$/;

/** Product SKU such as VL-SC1: "VL-" then 1–13 uppercase letters or digits. */
export function isValidSku(value: unknown): value is string {
  return typeof value === "string" && SKU_PATTERN.test(value);
}

/** Board revision such as 1.0: digits, one dot, digits; 3–7 characters. */
export function isValidHwRevision(value: unknown): value is string {
  return typeof value === "string" && value.length >= 3 && value.length <= 7 && HW_REVISION_PATTERN.test(value);
}

/** Batch ID such as B2026-01: "B", digits, one hyphen, digits; 4–16 characters. */
export function isValidBatchId(value: unknown): value is string {
  return typeof value === "string" && value.length >= 4 && value.length <= 16 && BATCH_ID_PATTERN.test(value);
}

/** Operator code such as op-01: "op-" then lowercase letters, digits and single inner hyphens; 4–16 characters. */
export function isValidActorCode(value: unknown): value is string {
  return typeof value === "string" && value.length >= 4 && value.length <= 16 && ACTOR_PATTERN.test(value);
}

/** Reason code such as NFC_NO_READ: uppercase letters, digits and underscores; 2–32 characters. */
export function isValidReasonCode(value: unknown): value is string {
  return typeof value === "string" && value.length >= 2 && value.length <= 32 && REASON_PATTERN.test(value);
}
