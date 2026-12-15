#!/usr/bin/env node
/**
 * VagaLab synthetic operator CLI (slices 3B and 3C). Local development tooling only: it plans,
 * imports and reconciles SYNTHETIC card batches in an isolated local D1, and records the
 * manufacturing workflow (QA, issue, quarantine, suspend, retire, void) as operator events there.
 * It is never part of the website or the Worker bundle and never targets a remote database.
 *
 *   node scripts/operator/cli.ts <command> [options]     (Node ≥ 22.18 runs this TypeScript directly)
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type CommandName, type Flags, parseArgs } from "./args.ts";
import { runImport, runIssue, runPlan, runReconcile } from "./commands/batch.ts";
import { runCleanup, runInserts } from "./commands/files.ts";
import { runDrill } from "./commands/drill.ts";
import { runList, runStatus } from "./commands/inspect.ts";
import {
  runCards,
  runComplete,
  runIssueCard,
  runQa,
  runQuarantine,
  runRetire,
  runSuspend,
  runUnsuspend,
  runVoid,
} from "./commands/lifecycle.ts";
import { runRehearseRestore } from "./commands/restore.ts";
import { runInit, runReset, runSeed } from "./commands/setup.ts";
import { STAGING_SQL_HELP, runStagingSql } from "./commands/staging.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { type Runtime, defaultRuntime } from "./runtime.ts";

const HANDLERS: Record<CommandName, (runtime: Runtime, flags: Flags) => Promise<number>> = {
  init: runInit,
  plan: runPlan,
  import: runImport,
  reconcile: runReconcile,
  status: runStatus,
  list: runList,
  issue: runIssue,
  seed: runSeed,
  inserts: runInserts,
  cleanup: runCleanup,
  reset: runReset,
  qa: runQa,
  "issue-card": runIssueCard,
  quarantine: runQuarantine,
  suspend: runSuspend,
  unsuspend: runUnsuspend,
  retire: runRetire,
  void: runVoid,
  complete: runComplete,
  cards: runCards,
  drill: runDrill,
  "rehearse-restore": runRehearseRestore,
  "staging-sql": runStagingSql,
};

const GENERAL_HELP = `VagaLab synthetic operator CLI · local only · purpose SYNTHETIC

Usage: npm run operator -- <command> [options]      (or the npm aliases below)

Commands
  init        Create the operator home and the isolated local database, apply migrations   operator:init
  plan        Plan a batch: card IDs, PINs, verifiers, manifest, sealed artifacts           operator:plan
  import      Import a planned batch atomically, then verify it                             operator:import
  reconcile   Verify a committed batch and record BATCH_RECONCILED                          operator:reconcile
  status      Compare a batch's local plan with the database (read-only)                    operator:status
  list        List batches in the isolated database                                         operator:list
  issue       plan + import + reconcile in one go; stops at the first problem               issue:synthetic
  seed        Optional dev seed in .wrangler/dev-seed-state for npm run preview:seed        operator:seed
  inserts     Decrypt activation inserts (card ID, PIN) to a file outside the repo          operator:inserts
  cleanup     Delete a batch's local artifacts (database rows are permanent)                operator:cleanup
  reset       Delete an isolated database directory                                         operator:reset

Manufacturing workflow (one operator event per card; repeats report "no change")
  qa          Record QA_PASSED or QA_FAILED for cards of a reconciled batch                 operator:qa
  issue-card  Record CARD_ISSUED for cards with a passed QA                                 operator:issue-card
  quarantine  Record CARD_QUARANTINED for PROVISIONED cards                                 operator:quarantine
  suspend     Record CARD_SUSPENDED for ISSUED cards (sessions end)                         operator:suspend
  unsuspend   Record CARD_UNSUSPENDED for suspended cards                                   operator:unsuspend
  retire      Record CARD_RETIRED: permanent, needs --yes                                   operator:retire
  void        Record BATCH_VOIDED for a batch without issued cards: final, needs --yes      operator:void
  complete    Complete an INCOMPLETE import from its own plan (after review)                operator:complete
  cards       Show a batch's cards, or one card's event history (read-only)                 operator:cards
  drill       Rehearse a failure: incomplete-import, uncertain-import, uncertain-event      operator:drill
  rehearse-restore  Export with wrangler d1 export, restore into a temporary state, compare operator:rehearse-restore

Common options
  --state <dir>   Isolated database directory (default .wrangler/operator-state).
                  .wrangler/state and .wrangler/e2e-state are always refused.
  --help          Help for a command, e.g. npm run operator -- plan --help

Environment
  VAGALAB_OPERATOR_HOME   Operator home outside the repository (default ~/.vagalab-operator/synthetic)

Refused everywhere: --remote, --env, --preview, any --purpose other than SYNTHETIC,
batch IDs outside B0-<n>. Exit codes: 0 ok · 1 internal · 2 usage · 3 refused by policy ·
4 not ready · 5 stopped for review · 6 conflict. Guide: docs/OPERATOR.md`;

const COMMAND_HELP: Record<CommandName, string> = {
  init: "init [--state <dir>] [--target local|staging]\n  Creates the operator home (marker, synthetic pepper, artifact key) and the isolated database,\n  then applies every migration with wrangler --local. Safe to repeat: keys are never replaced.\n  --target staging makes a dedicated staging home (VAGALAB_OPERATOR_HOME required) whose pepper is the\n  staging PIN_PEPPER_V1, with a staging state (default .wrangler/staging-operator-state).",
  plan:
    "plan --sku VL-SC1 --revision 1.0 --count <1-100> [--batch B0-<n>] [--url-base invalid|local|staging]\n     [--concurrency 1-8] [--dry-run] [--state <dir>]\n  Generates unique card IDs, six-digit PINs, salts and scrypt-v1 verifiers, the manifest v1 hash,\n  the public manufacturing CSV and sealed private files. Writes nothing to the database.\n  --batch defaults to the next free B0-<n>. --url-base invalid (default) uses\n  https://synthetic.vagalab.invalid; local uses http://localhost:8787. --dry-run writes nothing.",
  import:
    "import --batch B0-<n> [--actor op-…] [--dry-run] [--after-review] [--state <dir>]\n  Imports a planned batch in one atomic database batch and verifies the read-back.\n  --after-review is required to try again after an import that committed nothing.",
  reconcile:
    "reconcile --batch B0-<n> [--actor op-…] [--dry-run] [--after-review] [--state <dir>]\n  Records BATCH_RECONCILED only for a confirmed COMMITTED batch. Stops on ABSENT, INCOMPLETE,\n  MISMATCH, VOID or a failed read. --after-review is required if the import outcome was uncertain.",
  status: "status --batch B0-<n> [--state <dir>]\n  Read-only comparison of the local plan, journal and database. Exit 0 when consistent, 5 to review.",
  list: "list [--state <dir>]\n  Batches in the isolated database plus local plans that are not in it.",
  issue:
    "issue --sku VL-SC1 --revision 1.0 --count <1-100> [--batch B0-<n>] [--url-base invalid|local|staging]\n      [--concurrency 1-8] [--actor op-…] [--state <dir>]\n  plan → import → reconcile. Ends with the batch RECONCILED and every card PROVISIONED/UNCLAIMED.",
  seed: "seed [--count <1-100>] [--actor op-…]\n  Creates .wrangler/dev-seed-state with one reconciled VL-SC1 batch (default 3 cards).\n  Preview it with npm run preview:seed (port 8788).",
  inserts: "inserts --batch B0-<n> --decrypt-to <file outside the repository> [--state <dir>]\n  Writes the synthetic card ID/PIN list of a RECONCILED batch to a new file (mode 0600). Refuses a VOID batch\n  and leaves RETIRED cards out. Prints only the path and counts.",
  cleanup: "cleanup --batch B0-<n> [--yes]\n  Without --yes lists the files; with --yes deletes the batch's local artifacts.",
  reset: "reset [--state <dir>] [--yes]\n  Without --yes describes; with --yes deletes the isolated database directory (marker required).",
  qa:
    "qa --batch B0-<n> --card <ID[,ID…]> --result pass|fail [--reason CODE] [--actor op-…] [--dry-run] [--state <dir>]\n  QA_PASSED or QA_FAILED (fail needs --reason, e.g. NFC_NO_READ). Requires a RECONCILED batch.\n  A failure quarantines the card; a later pass on a quarantined card allows issue again.",
  "issue-card":
    "issue-card --batch B0-<n> --card <ID[,ID…]> [--actor op-…] [--dry-run] [--state <dir>]\n  CARD_ISSUED for cards with a passed QA in a RECONCILED batch. Only ISSUED cards resolve or log in.",
  quarantine: "quarantine --batch B0-<n> --card <ID[,ID…]> --reason CODE [--actor op-…] [--dry-run] [--state <dir>]\n  CARD_QUARANTINED for PROVISIONED cards; clears any QA pass. A QUARANTINED card whose retest\n  passed is refused (exit 6): hold it with qa --result fail --reason CODE instead.",
  suspend: "suspend --batch B0-<n> --card <ID[,ID…]> --reason CODE [--actor op-…] [--dry-run] [--state <dir>]\n  CARD_SUSPENDED for ISSUED cards: epoch and revision bump, sessions removed.",
  unsuspend: "unsuspend --batch B0-<n> --card <ID[,ID…]> --reason CODE [--actor op-…] [--dry-run] [--state <dir>]\n  CARD_UNSUSPENDED for suspended ISSUED cards.",
  retire:
    "retire --batch B0-<n> --card <ID[,ID…]> --reason CODE [--yes] [--actor op-…] [--dry-run] [--state <dir>]\n  CARD_RETIRED: owner content wiped, verifier and salt replaced, sessions removed, ID never reused.\n  Permanent. Without --yes it only describes.",
  void:
    "void --batch B0-<n> --reason CODE [--yes] [--actor op-…] [--dry-run] [--state <dir>]\n  BATCH_VOIDED for a batch none of whose cards was ever issued. Final. Without --yes it only describes.",
  complete:
    "complete --batch B0-<n> --after-review [--actor op-…] [--dry-run] [--state <dir>]\n  Inserts the missing planned cards (and BATCH_IMPORTED) of an INCOMPLETE batch from its own plan\n  and sealed import material, atomically. Then reconcile as usual.",
  cards: "cards --batch B0-<n> [--card <ID>] [--state <dir>]\n  Read-only: every card's lifecycle, QA and suspension, or one card's event history.",
  drill:
    "drill --scenario incomplete-import [--count N] [--missing K] | uncertain-import [--count N]\n      | uncertain-event --batch B0-<n> --card <ID>   [--actor op-…] [--state <dir>]\n  Creates the failure on purpose with an injected fault, checks the tool stopped as expected and\n  prints the recovery steps. Never against the dev seed. Drill batches stay in the database.\n  uncertain-event records a failed QA (SYNTHETIC_DRILL) on a PROVISIONED card without QA, so the\n  card is left held, never ready for issue.",
  "staging-sql": STAGING_SQL_HELP,
  "rehearse-restore":
    "rehearse-restore [--state <dir>] [--keep]\n  Exports the isolated database with wrangler d1 export --local (from a copy), restores it into a\n  new temporary state, compares every table and the schema, probes the triggers and deletes the\n  temporary directory unless --keep. The source is only read.",
};

export async function main(argv: readonly string[], runtime: Runtime = defaultRuntime()): Promise<number> {
  const { io } = runtime;
  try {
    const parsed = parseArgs(argv);
    if (parsed.command === null) {
      io.out(GENERAL_HELP);
      return EXIT.OK;
    }
    if (parsed.help) {
      io.out(`Usage: npm run operator -- ${COMMAND_HELP[parsed.command]}`);
      return EXIT.OK;
    }
    return await HANDLERS[parsed.command](runtime, parsed.flags);
  } catch (error) {
    if (error instanceof OperatorError) {
      io.err(`error: ${error.message}`);
      return error.exitCode;
    }
    // Unexpected failure: report its type only; messages and stacks could carry internal values.
    const code = (error as NodeJS.ErrnoException | null)?.code;
    io.err(`error: unexpected ${error instanceof Error ? error.name : "failure"}${code ? ` (${code})` : ""}; nothing further was attempted.`);
    if (runtime.env.VAGALAB_OPERATOR_DEBUG === "1" && error instanceof Error) io.err(error.stack ?? "");
    return EXIT.INTERNAL;
  }
}

const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = await main(process.argv.slice(2));
}
