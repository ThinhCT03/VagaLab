/**
 * Exit codes and the one error type operator commands throw. Messages are written for the
 * operator's terminal: they may name batch IDs, card IDs, paths and assessment outcomes, and must
 * never contain a PIN, salt, verifier, pepper or key. Build messages from fixed text and public
 * identifiers only; never interpolate a caught error's message without passing it through
 * safeDbReason().
 */
export const EXIT = {
  OK: 0,
  /** Unexpected failure inside the tool. */
  INTERNAL: 1,
  /** Bad arguments or input values. */
  USAGE: 2,
  /** Refused by policy: remote target, non-synthetic purpose, protected path, repository path. */
  REFUSED: 3,
  /** Environment not ready: operator home or isolated database missing, migrations missing. */
  NOT_READY: 4,
  /** Stopped for operator review: incomplete, mismatched, void or uncertain batch, or a failed read. */
  REVIEW: 5,
  /** Conflict: batch already exists, replay refused, card ID collision. */
  CONFLICT: 6,
} as const;

export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

export class OperatorError extends Error {
  readonly exitCode: ExitCode;

  constructor(exitCode: ExitCode, message: string) {
    super(message);
    this.name = "OperatorError";
    this.exitCode = exitCode;
  }
}

/**
 * Database refusals the triggers in migration 0002 raise. Only these fixed phrases are ever shown;
 * any other database error is reported generically, so a driver message can never leak bound
 * values or internals into a terminal or log.
 */
const KNOWN_DB_REASONS = [
  "card ID already exists",
  "batches are created once, in the IMPORTED state",
  "batch is not open for new cards",
  "new cards start PROVISIONED in a batch",
  "batch event is not allowed in the current state",
  "card event is not allowed in the current state",
  "card does not belong to the named batch",
  "event requires a reason code",
  "event target does not match its kind",
  "retired cards are final",
  "void batches are final",
  "operator events are append-only",
  "cards are permanent",
  "batches are permanent",
  "UNIQUE constraint failed",
  "FOREIGN KEY constraint failed",
  "CHECK constraint failed",
] as const;

export function safeDbReason(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const known = KNOWN_DB_REASONS.find((reason) => message.includes(reason));
  return known ?? "database error (details withheld)";
}
