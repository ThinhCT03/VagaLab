import { rmSync } from "node:fs";
import { type Flags, boolFlag, parseActor, stringFlag } from "../args.ts";
import { readStateMarker } from "../db/state.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { initHome } from "../home.ts";
import { field, heading, next, note } from "../output.ts";
import { DEV_SEED_STATE_DIR, OPERATOR_HOME_ENV, STAGING_STATE_DIR, resolveOperatorHome, resolveStateDir } from "../paths.ts";
import { type Runtime, withDb } from "../runtime.ts";
import { issueInto, parsePlanOptions } from "./batch.ts";

/**
 * Creates the operator home and the isolated database (idempotent; never replaces a key).
 * `--target staging` prepares a dedicated staging home and a staging-role state instead
 * (docs/STAGING.md): it needs an explicit VAGALAB_OPERATOR_HOME, and defaults the state to
 * .wrangler/staging-operator-state. Everything stays local.
 */
export async function runInit(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const target = stringFlag(flags, "target") ?? "local";
  if (target !== "local" && target !== "staging") throw new OperatorError(EXIT.USAGE, "--target must be local or staging");
  if (target === "staging" && runtime.env[OPERATOR_HOME_ENV] === undefined) {
    throw new OperatorError(EXIT.USAGE, `--target staging needs ${OPERATOR_HOME_ENV} set to a dedicated, new staging home outside the repository`);
  }
  const stateDir = resolveStateDir(stringFlag(flags, "state") ?? (target === "staging" ? STAGING_STATE_DIR : undefined), runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  const { created } = initHome(home, target);
  runtime.initState(stateDir, target === "staging" ? "staging" : "operator");
  await withDb(runtime, stateDir, async () => undefined);
  heading(io, `operator environment ready (local only${target === "staging" ? ", target staging" : ""})`);
  field(io, "operator home", home);
  field(io, "created", created.length > 0 ? created.join(", ") : "nothing new (keys kept)");
  field(io, "isolated DB", stateDir);
  field(io, "migrations", "all applied locally (--local --persist-to)");
  if (target === "staging") {
    note(io, "this home's pepper is the staging PIN_PEPPER_V1: never copy it elsewhere, print it or pass it as an argument");
    next(io, `npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 5 --state ${stateDir}`);
  } else {
    next(io, "npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 10");
  }
  return EXIT.OK;
}

/**
 * Optional development seed: a separate state (.wrangler/dev-seed-state) holding one reconciled
 * synthetic batch, for `npm run preview:seed`. Never the normal preview database.
 */
export async function runSeed(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  if (stringFlag(flags, "state") !== undefined) {
    throw new OperatorError(EXIT.USAGE, "seed always uses .wrangler/dev-seed-state; --state is not accepted");
  }
  const options = parsePlanOptions(new Map([["sku", "VL-SC1"], ["revision", "1.0"], ["count", stringFlag(flags, "count") ?? "3"]]));
  const actor = parseActor(stringFlag(flags, "actor"));
  const stateDir = resolveStateDir(DEV_SEED_STATE_DIR, runtime.cwd);
  const home = resolveOperatorHome(runtime.env);
  initHome(home);
  runtime.initState(stateDir, "dev-seed");
  const batchId = await issueInto(runtime, stateDir, home, options, actor);
  heading(io, `dev seed ready: ${batchId} in ${stateDir}`);
  note(io, "cards stay PROVISIONED, so /t/<id> still answers 404 by design");
  next(io, "npm run build && npm run preview:seed   (port 8788; the normal preview on 8787 is untouched)");
  return EXIT.OK;
}

/** Deletes an isolated state directory, only if it carries the operator marker. */
export async function runReset(runtime: Runtime, flags: Flags): Promise<number> {
  const { io } = runtime;
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const marker = readStateMarker(stateDir);
  if (marker === null) throw new OperatorError(EXIT.NOT_READY, `${stateDir} is not an operator state; nothing to reset`);
  heading(io, `reset ${marker.role} database ${stateDir}`);
  if (!boolFlag(flags, "yes")) {
    note(io, "dry run: the whole directory (database and generated config) would be deleted. Add --yes to delete.");
    note(io, "local artifacts in the operator home are kept; remove them per batch with operator:cleanup.");
    return EXIT.OK;
  }
  rmSync(stateDir, { recursive: true, force: true });
  field(io, "deleted", stateDir);
  return EXIT.OK;
}
