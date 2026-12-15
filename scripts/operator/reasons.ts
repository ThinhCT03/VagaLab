import { OPERATOR_EVENT_KINDS, type OperatorEventKind } from "../../shared/card-state.ts";
import { isValidReasonCode } from "../../shared/manufacturing.ts";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Reason codes the operator tooling accepts, per event kind (slice 3C). The database accepts any
 * well-formed code; the tooling narrows that to a reviewed list so a code can never carry a name,
 * a contact detail or free text by accident. SYNTHETIC_DRILL marks rehearsal events. Adding a
 * code is a reviewed change to this file and to docs/RUNBOOK.md, never a command-line option.
 *
 * Every CARD_QUARANTINED code is also a QA_FAILED code: a QUARANTINED card whose retest passed can
 * be held again only by a failed QA (migration 0002 allows quarantine only from PROVISIONED).
 */
export const REASON_CODES = {
  QA_FAILED: [
    "NFC_NO_READ",
    "NFC_WRONG_URL",
    "QR_UNREADABLE",
    "QR_WRONG_URL",
    "ID_MISMATCH",
    "INSERT_MISMATCH",
    "PCB_DAMAGE",
    "LED_FAULT",
    "WRITE_LOCK_FAILED",
    "DUPLICATE_UNIT",
    "INSERT_DAMAGED",
    "PACKAGING_DAMAGE",
    "HELD_FOR_REVIEW",
    "SYNTHETIC_DRILL",
  ],
  CARD_QUARANTINED: ["DUPLICATE_UNIT", "INSERT_DAMAGED", "INSERT_MISMATCH", "PACKAGING_DAMAGE", "HELD_FOR_REVIEW", "SYNTHETIC_DRILL"],
  CARD_SUSPENDED: ["ABUSE_REPORT", "SECURITY_REVIEW", "OWNER_REQUEST", "SYNTHETIC_DRILL"],
  CARD_UNSUSPENDED: ["REVIEW_CLEARED", "OWNER_VERIFIED", "SYNTHETIC_DRILL"],
  CARD_RETIRED: ["RETURNED", "DESTROYED", "LOST_IN_PRODUCTION", "QA_UNRECOVERABLE", "CREDENTIAL_EXPOSED", "BATCH_VOIDED", "SYNTHETIC_DRILL"],
  BATCH_VOIDED: ["IMPORT_INCOMPLETE", "IMPORT_MISMATCH", "IMPORT_UNCERTAIN", "PRINT_FAILED", "SUPPLIER_DEFECT", "SYNTHETIC_DRILL"],
} as const satisfies Partial<Record<OperatorEventKind, readonly string[]>>;

function allowedFor(kind: OperatorEventKind): readonly string[] {
  return (REASON_CODES as Partial<Record<OperatorEventKind, readonly string[]>>)[kind] ?? [];
}

/**
 * Validates --reason for an event kind: required exactly when the kind requires one (as
 * operator_event_kinds says), well-formed, and on the reviewed list. Returns null for kinds that
 * take no reason.
 */
export function parseReason(kind: OperatorEventKind, raw: string | undefined): string | null {
  const requires = OPERATOR_EVENT_KINDS[kind].requiresReason;
  if (!requires) {
    if (raw !== undefined) throw new OperatorError(EXIT.USAGE, `${kind} takes no --reason`);
    return null;
  }
  const allowed = allowedFor(kind);
  if (raw === undefined) throw new OperatorError(EXIT.USAGE, `${kind} requires --reason (one of: ${allowed.join(", ")})`);
  if (!isValidReasonCode(raw) || !allowed.includes(raw)) {
    throw new OperatorError(EXIT.USAGE, `--reason for ${kind} must be one of: ${allowed.join(", ")} (reason codes never carry names or free text)`);
  }
  return raw;
}
