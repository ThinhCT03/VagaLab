/**
 * Card and batch state vocabularies from docs/SPEC.md and docs/DATABASE.md. Pure data: importable
 * by the web app, the Worker and operator tooling. Migration 0002 enforces the same rules in the
 * database (CHECK constraints and triggers); this module is the readable copy for code and tests.
 */

/** Operator lifecycle. Only ISSUED cards resolve publicly or accept owner logins. */
export const CARD_LIFECYCLES = ["PROVISIONED", "ISSUED", "QUARANTINED", "RETIRED"] as const;
export type CardLifecycle = (typeof CARD_LIFECYCLES)[number];

/** Owner state. Meaningful only while the card is ISSUED. */
export const CARD_STATUSES = ["UNCLAIMED", "ACTIVE", "LOST"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export const CARD_MODES = ["REDIRECT", "BIO"] as const;
export type CardMode = (typeof CARD_MODES)[number];

export const BATCH_STATES = ["IMPORTED", "RECONCILED", "VOID"] as const;
export type BatchState = (typeof BATCH_STATES)[number];

/** Allowed operator lifecycle transitions. RETIRED is final; ISSUED never returns to PROVISIONED. */
export const LIFECYCLE_TRANSITIONS: Readonly<Record<CardLifecycle, readonly CardLifecycle[]>> = {
  PROVISIONED: ["ISSUED", "QUARANTINED", "RETIRED"],
  QUARANTINED: ["ISSUED", "RETIRED"],
  ISSUED: ["RETIRED"],
  RETIRED: [],
};

export const BATCH_TRANSITIONS: Readonly<Record<BatchState, readonly BatchState[]>> = {
  IMPORTED: ["RECONCILED", "VOID"],
  RECONCILED: ["VOID"],
  VOID: [],
};

export function canTransitionLifecycle(from: CardLifecycle, to: CardLifecycle): boolean {
  return LIFECYCLE_TRANSITIONS[from].includes(to);
}

export function canTransitionBatch(from: BatchState, to: BatchState): boolean {
  return BATCH_TRANSITIONS[from].includes(to);
}

/**
 * Operator event kinds (rows of operator_event_kinds in migration 0002). Every operator lifecycle
 * change is recorded by inserting one of these; the database applies it or refuses it.
 */
export const OPERATOR_EVENT_KINDS = {
  BATCH_IMPORTED: { target: "BATCH", requiresReason: false },
  BATCH_RECONCILED: { target: "BATCH", requiresReason: false },
  BATCH_VOIDED: { target: "BATCH", requiresReason: true },
  QA_PASSED: { target: "CARD", requiresReason: false },
  QA_FAILED: { target: "CARD", requiresReason: true },
  CARD_ISSUED: { target: "CARD", requiresReason: false },
  CARD_QUARANTINED: { target: "CARD", requiresReason: true },
  CARD_SUSPENDED: { target: "CARD", requiresReason: true },
  CARD_UNSUSPENDED: { target: "CARD", requiresReason: true },
  CARD_RETIRED: { target: "CARD", requiresReason: true },
} as const satisfies Record<string, { target: "BATCH" | "CARD"; requiresReason: boolean }>;
export type OperatorEventKind = keyof typeof OPERATOR_EVENT_KINDS;

/** Owner access (login, session, owner reads and writes) requires an ISSUED card. */
export function isOwnerAccessible(lifecycle: CardLifecycle): boolean {
  return lifecycle === "ISSUED";
}

/** Public resolution requires an ISSUED, unsuspended card. Everything else is a generic 404. */
export function isPubliclyResolvable(card: { lifecycle: CardLifecycle; suspended: boolean }): boolean {
  return card.lifecycle === "ISSUED" && !card.suspended;
}
