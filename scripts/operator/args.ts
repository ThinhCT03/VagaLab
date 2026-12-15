import { PILOT_BATCH_LIMIT, isValidActorCode, isValidBatchId, isValidHwRevision, isValidSku } from "../../shared/manufacturing.ts";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Strict argument parsing. Every flag must be known to the command, may appear once and takes the
 * value type the command declares. Flags that would point the tool at anything other than the
 * isolated local database (--remote, --env, --preview) or at a non-synthetic purpose are refused
 * as policy, before any other check, by every command.
 */
export const COMMANDS = [
  "init",
  "plan",
  "import",
  "reconcile",
  "status",
  "list",
  "issue",
  "seed",
  "inserts",
  "cleanup",
  "reset",
  // Slice 3C: manufacturing workflow, drills and the restore rehearsal.
  "qa",
  "issue-card",
  "quarantine",
  "suspend",
  "unsuspend",
  "retire",
  "void",
  "complete",
  "cards",
  "drill",
  "rehearse-restore",
  "staging-sql",
] as const;
export type CommandName = (typeof COMMANDS)[number];

type FlagType = "string" | "boolean";
const COMMON_FLAGS: Record<string, FlagType> = { help: "boolean", state: "string" };
const PLAN_FLAGS: Record<string, FlagType> = {
  sku: "string",
  revision: "string",
  count: "string",
  batch: "string",
  "url-base": "string",
  concurrency: "string",
  purpose: "string",
};

/** Card events name the batch and one or more cards (comma-separated). */
const CARD_FLAGS: Record<string, FlagType> = { batch: "string", card: "string", actor: "string", "dry-run": "boolean" };

export const COMMAND_FLAGS: Record<CommandName, Record<string, FlagType>> = {
  init: { target: "string" },
  plan: { ...PLAN_FLAGS, "dry-run": "boolean" },
  import: { batch: "string", actor: "string", "dry-run": "boolean", "after-review": "boolean" },
  reconcile: { batch: "string", actor: "string", "dry-run": "boolean", "after-review": "boolean" },
  status: { batch: "string" },
  list: {},
  issue: { ...PLAN_FLAGS, actor: "string" },
  seed: { count: "string", actor: "string" },
  inserts: { batch: "string", "decrypt-to": "string" },
  cleanup: { batch: "string", yes: "boolean" },
  reset: { yes: "boolean" },
  qa: { ...CARD_FLAGS, result: "string", reason: "string" },
  "issue-card": CARD_FLAGS,
  quarantine: { ...CARD_FLAGS, reason: "string" },
  suspend: { ...CARD_FLAGS, reason: "string" },
  unsuspend: { ...CARD_FLAGS, reason: "string" },
  retire: { ...CARD_FLAGS, reason: "string", yes: "boolean" },
  void: { batch: "string", reason: "string", actor: "string", "dry-run": "boolean", yes: "boolean" },
  complete: { batch: "string", actor: "string", "dry-run": "boolean", "after-review": "boolean" },
  cards: { batch: "string", card: "string" },
  drill: { scenario: "string", count: "string", missing: "string", batch: "string", card: "string", actor: "string" },
  "rehearse-restore": { keep: "boolean" },
  "staging-sql": { batch: "string", out: "string", keep: "boolean" },
};

/** Flags that would select a remote or shared environment. Refused outright, never ignored. */
const REMOTE_FLAGS = new Set(["remote", "env", "preview", "account-id", "database-id"]);

export type Flags = ReadonlyMap<string, string | true>;

export type ParsedArgs = {
  command: CommandName | null;
  flags: Flags;
  help: boolean;
};

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const flags = new Map<string, string | true>();
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i] ?? "";
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    const name = (eq === -1 ? token.slice(2) : token.slice(2, eq)).toLowerCase();
    if (REMOTE_FLAGS.has(name)) {
      throw new OperatorError(EXIT.REFUSED, `--${name} is refused: operator tooling only targets the isolated local database.`);
    }
    if (!/^[a-z][a-z-]*$/.test(name)) throw new OperatorError(EXIT.USAGE, `invalid flag "${token.slice(0, 40)}"`);
    if (flags.has(name)) throw new OperatorError(EXIT.USAGE, `--${name} given more than once`);
    if (eq !== -1) {
      flags.set(name, token.slice(eq + 1));
    } else {
      const following = argv[i + 1];
      if (following !== undefined && !following.startsWith("--")) {
        flags.set(name, following);
        i++;
      } else {
        flags.set(name, true);
      }
    }
  }

  // Purpose is policy: refuse anything but SYNTHETIC before reporting other mistakes.
  const purpose = flags.get("purpose");
  if (purpose !== undefined && purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, "only purpose SYNTHETIC is allowed: production and prototype issuance are not authorized.");
  }

  const help = flags.get("help") === true || positionals[0] === "help";
  const name = positionals[0] === "help" ? positionals[1] : positionals[0];
  if (name === undefined) return { command: null, flags, help: true };
  if (!(COMMANDS as readonly string[]).includes(name)) throw new OperatorError(EXIT.USAGE, `unknown command "${name.slice(0, 40)}"`);
  const command = name as CommandName;
  const extra = positionals.slice(positionals[0] === "help" ? 2 : 1);
  if (extra.length > 0) throw new OperatorError(EXIT.USAGE, `unexpected argument "${(extra[0] ?? "").slice(0, 40)}"`);

  const allowed = { ...COMMON_FLAGS, ...COMMAND_FLAGS[command] };
  for (const [flag, value] of flags) {
    const type = allowed[flag];
    if (type === undefined) throw new OperatorError(EXIT.USAGE, `unknown option --${flag} for "${command}"`);
    if (type === "boolean" && value !== true) throw new OperatorError(EXIT.USAGE, `--${flag} takes no value`);
    if (type === "string" && value === true) throw new OperatorError(EXIT.USAGE, `--${flag} needs a value`);
  }
  return { command, flags, help };
}

export function stringFlag(flags: Flags, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === "string" ? value : undefined;
}

export function boolFlag(flags: Flags, name: string): boolean {
  return flags.get(name) === true;
}

export function requireFlag(flags: Flags, name: string): string {
  const value = stringFlag(flags, name);
  if (value === undefined || value === "") throw new OperatorError(EXIT.USAGE, `--${name} is required`);
  return value;
}

/** Products the synthetic tooling may plan, with the immutable hardware revision label it records. */
export const SYNTHETIC_PRODUCTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "VL-SC1": { "1.0": "Signature NFC Card rev 1.0 (synthetic local)" },
};

export function parseSku(raw: string | undefined): string {
  if (raw === undefined) throw new OperatorError(EXIT.USAGE, "--sku is required (supported: VL-SC1)");
  if (!isValidSku(raw)) throw new OperatorError(EXIT.USAGE, "--sku must look like VL-SC1");
  if (!SYNTHETIC_PRODUCTS[raw]) throw new OperatorError(EXIT.USAGE, `unsupported SKU ${raw} (supported: ${Object.keys(SYNTHETIC_PRODUCTS).join(", ")})`);
  return raw;
}

export function parseRevision(sku: string, raw: string | undefined): string {
  if (raw === undefined) throw new OperatorError(EXIT.USAGE, "--revision is required (supported: 1.0)");
  if (!isValidHwRevision(raw)) throw new OperatorError(EXIT.USAGE, "--revision must look like 1.0");
  const revisions = SYNTHETIC_PRODUCTS[sku] ?? {};
  if (!revisions[raw]) throw new OperatorError(EXIT.USAGE, `unsupported revision ${raw} for ${sku} (supported: ${Object.keys(revisions).join(", ")})`);
  return raw;
}

/** Quantity: a plain decimal integer from 1 to the pilot limit. No signs, exponents or leading zeroes. */
export function parseCount(raw: string | undefined): number {
  if (raw === undefined) throw new OperatorError(EXIT.USAGE, `--count is required (1–${PILOT_BATCH_LIMIT})`);
  if (!/^[1-9][0-9]{0,5}$/.test(raw)) throw new OperatorError(EXIT.USAGE, `--count must be a whole number from 1 to ${PILOT_BATCH_LIMIT}`);
  const count = Number(raw);
  if (count > PILOT_BATCH_LIMIT) throw new OperatorError(EXIT.USAGE, `--count ${count} exceeds the pilot limit of ${PILOT_BATCH_LIMIT} cards per batch`);
  return count;
}

export const MAX_CONCURRENCY = 8;

export function parseConcurrency(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  if (!/^[1-9]$/.test(raw) || Number(raw) > MAX_CONCURRENCY) {
    throw new OperatorError(EXIT.USAGE, `--concurrency must be from 1 to ${MAX_CONCURRENCY}`);
  }
  return Number(raw);
}

/**
 * Synthetic batches live in the reserved namespace B0-<n> ("year 0"), so a synthetic batch ID can
 * never be mistaken for a production one (B<year>-<n>).
 */
export const SYNTHETIC_BATCH_PREFIX = "B0-";

export function isSyntheticBatchId(value: string): boolean {
  return isValidBatchId(value) && value.startsWith(SYNTHETIC_BATCH_PREFIX) && /^B0-[1-9][0-9]*$/.test(value);
}

export function parseBatchId(raw: string | undefined): string {
  if (raw === undefined) throw new OperatorError(EXIT.USAGE, "--batch is required");
  if (!isValidBatchId(raw)) throw new OperatorError(EXIT.USAGE, "--batch must look like B0-1");
  if (!isSyntheticBatchId(raw)) {
    throw new OperatorError(EXIT.REFUSED, `${raw} is outside the synthetic namespace B0-<n>; production batch IDs are not authorized.`);
  }
  return raw;
}

export const DEFAULT_ACTOR = "op-synthetic";

export function parseActor(raw: string | undefined): string {
  if (raw === undefined) return DEFAULT_ACTOR;
  if (!isValidActorCode(raw)) throw new OperatorError(EXIT.USAGE, "--actor must be an operator code such as op-01 (never a name or email address)");
  return raw;
}

export const URL_BASES = {
  /** Reserved .invalid TLD: can never resolve, unmistakably not vagalab.vn. */
  invalid: "https://synthetic.vagalab.invalid",
  /** The local preview, for scanning test cards against `npm run preview`. */
  local: "http://localhost:8787",
  /**
   * The proposed staging origin (docs/STAGING.md decision S1). Only batches of a staging operator
   * home may use it, and they must. It must equal APP_ORIGIN in wrangler.staging.jsonc (tested).
   * Never the production origin: production URLs are never used for synthetic batches.
   */
  staging: "https://staging.vagalab.vn",
} as const;
export type UrlBaseName = keyof typeof URL_BASES;

export function parseUrlBase(raw: string | undefined): UrlBaseName {
  if (raw === undefined) return "invalid";
  if (raw === "invalid" || raw === "local" || raw === "staging") return raw;
  throw new OperatorError(EXIT.USAGE, "--url-base must be invalid, local or staging (production URLs are never used for synthetic batches)");
}
