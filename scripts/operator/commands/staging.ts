import { existsSync, linkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { derivePinVerifier } from "../../../worker/crypto/pin-verifier.ts";
import { type Flags, boolFlag, parseBatchId, requireFlag, stringFlag } from "../args.ts";
import { readActivationInserts, readPlan } from "../artifacts.ts";
import { openLocalD1 } from "../db/local-d1.ts";
import { initState, runLocalWrangler, stateConfigPath } from "../db/state.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { homeTarget, loadArtifactKey, loadPepper, requireHome } from "../home.ts";
import { field, heading, next, note } from "../output.ts";
import { STAGING_STATE_DIR, resolveOperatorHome, resolveOutsideRepo, resolveStateDir } from "../paths.ts";
import { type Runtime, withDb } from "../runtime.ts";
import { type RehearsalTarget, STAGING_MAX_CARDS, type StagingSql, buildStagingSql, rehearseStagingSql } from "../staging.ts";
import { stateTarget } from "../target.ts";

/**
 * operator:staging-sql (docs/STAGING.md): renders one RECONCILED synthetic batch of the staging
 * state as SQL, proves it locally by applying it to a fresh, migrated local D1 twice (the second
 * apply must be refused) and comparing every card, event and credential, and only then publishes it
 * to the output path outside the repository. Nothing here contacts Cloudflare: Wrangler runs only with --local and without
 * credentials. Applying the file to the real staging D1 is a separate, manual operator step.
 */
export async function runStagingSql(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  if (homeTarget(home) !== "staging") {
    throw new OperatorError(EXIT.REFUSED, `${home} is a local operator home: staging SQL comes only from a staging home (operator:init --target staging)`);
  }
  const stateDir = resolveStateDir(stringFlag(flags, "state") ?? STAGING_STATE_DIR, runtime.cwd);
  if (stateTarget(stateDir) !== "staging") {
    throw new OperatorError(EXIT.REFUSED, `${stateDir} is not a staging state: staging SQL comes only from the state made by operator:init --target staging`);
  }
  const out = resolveOutsideRepo(requireFlag(flags, "out"), runtime.cwd);
  if (existsSync(out)) throw new OperatorError(EXIT.CONFLICT, `${out} already exists; refusing to overwrite`);
  if (!existsSync(path.dirname(out))) throw new OperatorError(EXIT.USAGE, `${path.dirname(out)} does not exist; create the folder first`);

  const pepper = loadPepper(home);
  const artifactKey = loadArtifactKey(home);
  const derive = runtime.derive ?? derivePinVerifier;
  const built = await withDb(runtime, stateDir, (db) => buildStagingSql({ db, home, batchId, pepper, artifactKey, derive }));
  const plan = await readPlan(home, batchId);
  const pins = new Map(readActivationInserts(home, plan, artifactKey).map((insert) => [insert.cardId, insert.pin]));

  heading(io, `staging SQL for ${batchId} rendered; rehearsing on a fresh local database (no file is usable yet)`);
  field(io, "body sha256", built.bodySha256);
  field(io, "cards", `${built.snapshot.cards.length} · ${Object.entries(built.lifecycles).map(([k, n]) => `${n} ${k}`).join(", ")}`);
  field(io, "events", `${built.snapshot.events.length} (replayed in order through the 0002 triggers)`);
  field(io, "pepper fingerprint", `${built.pepperFingerprint} (one-way tag; the pepper is not in the file)`);

  const outcome = await rehearseThenPublish(runtime, out, built, { pins, pepper, derive }, boolFlag(flags, "keep"));
  for (const warning of outcome.warnings) note(io, `warning: ${warning}`);
  if (outcome.conflict) throw new OperatorError(EXIT.CONFLICT, `${out} appeared during the rehearsal; it was left untouched and nothing was written`);
  if (!outcome.published) {
    for (const failure of outcome.failures.slice(0, 12)) note(io, `rehearsal: ${failure}`);
    throw new OperatorError(EXIT.REVIEW, `the local rehearsal did not pass; nothing was written to ${out}. Nothing was applied anywhere else.`);
  }
  field(io, "local rehearsal", "PASSED: applied to a fresh migrated local D1, identical cards, events and credentials; a second apply was refused");
  field(io, "file", `${out} (published only after the rehearsal passed)`);
  note(io, "the file holds PIN verifiers and salts: keep it outside the repository and any sync folder, apply it once, then delete it");
  note(io, "remote steps are untested and need the owner's approval (docs/STAGING.md)");
  if (outcome.warnings.length > 0) {
    throw new OperatorError(EXIT.REVIEW, `${out} passed the rehearsal and is ready, but cleanup left the items above; delete them by hand before going on`);
  }
  next(io, `npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --file "${out}"   (operator, staging only)`);
  return EXIT.OK;
}

type Outcome = { published: boolean; conflict: boolean; failures: string[]; warnings: string[] };

/**
 * The file is rendered into a private folder next to `out` (so publishing stays on one volume) under a
 * name that says it is unverified, rehearsed there, and only then hard-linked to `out`. A hard link is
 * atomic and fails if `out` exists, so `out` either does not exist or holds exactly the rehearsed bytes,
 * and an existing file is never replaced. Every failure path (the rehearsal database cannot be
 * prepared, the rehearsal reports problems or throws, its database cannot be removed, the file changed
 * meanwhile) publishes nothing. The private folder is always removed; if that fails, the leftover is
 * reported by path and the command does not exit 0.
 */
async function rehearseThenPublish(
  runtime: Runtime,
  out: string,
  built: StagingSql,
  credentials: Parameters<typeof rehearseStagingSql>[3],
  keep: boolean,
): Promise<Outcome> {
  const { io } = runtime;
  const outcome: Outcome = { published: false, conflict: false, failures: [], warnings: [] };
  const pendingDir = mkdtempSync(path.join(path.dirname(out), ".vagalab-staging-sql-unverified-"));
  const pending = path.join(pendingDir, PENDING_NAME);
  try {
    writeFileSync(pending, built.sql, { encoding: "utf8", mode: 0o600, flag: "wx" });

    let target: RehearsalTarget | undefined;
    try {
      target = (runtime.stagingRehearsal ?? localRehearsalTarget)();
    } catch (error) {
      outcome.failures.push(`the rehearsal database could not be prepared (${describeFailure(error)})`);
    }
    if (target) {
      try {
        const result = await rehearseStagingSql(target, pending, built, credentials);
        outcome.failures.push(...result.problems);
      } catch (error) {
        outcome.failures.push(`the rehearsal stopped before it finished (${describeFailure(error)})`);
      } finally {
        if (keep) {
          note(io, `rehearsal database kept at ${target.label} (synthetic verifiers: delete it when done)`);
        } else {
          try {
            target.dispose();
          } catch (error) {
            outcome.failures.push(`the rehearsal database at ${target.label} could not be removed (${describeFailure(error)}); delete it by hand: it holds synthetic verifiers`);
          }
        }
      }
    }

    if (outcome.failures.length === 0 && readFileSync(pending, "utf8") !== built.sql) {
      outcome.failures.push("the file changed during the rehearsal");
    }
    if (outcome.failures.length === 0) {
      try {
        linkSync(pending, out);
        outcome.published = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") outcome.conflict = true;
        else outcome.failures.push(`the file could not be published atomically (${describeFailure(error)}); use a folder on an NTFS (or other hard-link capable) volume`);
      }
    }
  } catch (error) {
    outcome.failures.push(`the file could not be prepared (${describeFailure(error)})`);
  } finally {
    try {
      rmSync(pendingDir, { recursive: true, force: true });
    } catch (error) {
      outcome.warnings.push(`${pendingDir} could not be removed (${describeFailure(error)}): delete it by hand and never apply anything in it`);
    }
  }
  return outcome;
}

const PENDING_NAME = "UNVERIFIED-do-not-apply.sql";

/** Operator errors carry reviewed messages; anything else is reported by type and code only. */
function describeFailure(error: unknown): string {
  if (error instanceof OperatorError) return error.message;
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return `unexpected ${error instanceof Error ? error.name : "failure"}${code ? ` ${code}` : ""}`;
}

/** A new temporary state outside the repository, migrated with the repository's migrations. */
function localRehearsalTarget(): RehearsalTarget {
  const dir = mkdtempSync(path.join(tmpdir(), "vagalab-staging-rehearsal-"));
  const stateDir = path.join(dir, "state");
  try {
    initState(stateDir, "staging");
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return {
    label: stateDir,
    async apply(file) {
      return runLocalWrangler(["d1", "execute", "DB", "--local", "--config", stateConfigPath(stateDir), "--persist-to", stateDir, "--file", file], stateDir).ok;
    },
    open: () => openLocalD1(stateDir),
    dispose: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export const STAGING_SQL_HELP = `staging-sql --batch B0-<n> --out <file outside the repository> [--state <staging state>] [--keep]
  Renders a RECONCILED synthetic batch of the staging state (at most ${STAGING_MAX_CARDS} cards, none retired) as
  one SQL file (verifiers and salts, never PINs or the pepper), applies it to a fresh local D1 twice to prove
  it, and only then publishes it to --out (never overwriting). If the rehearsal fails in any way, --out is not
  written. Needs a staging operator home. Never contacts Cloudflare.`;
