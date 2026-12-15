import { existsSync } from "node:fs";
import path from "node:path";
import {
  SYNTHETIC_BATCH_PREFIX,
  type Flags,
  boolFlag,
  parseActor,
  parseBatchId,
  parseConcurrency,
  parseCount,
  parseRevision,
  parseSku,
  parseUrlBase,
  requireFlag,
  stringFlag,
  type UrlBaseName,
} from "../args.ts";
import { localBatchIds, manifestCsvName, writeBatchArtifacts } from "../artifacts.ts";
import type { OperatorDb } from "../db/port.ts";
import { batchExists, syntheticBatchIds, takenCardIds } from "../db/queries.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { PEPPER_VERSION, batchesDir, loadArtifactKey, loadPepper, requireHome } from "../home.ts";
import { importBatch } from "../import.ts";
import { field, heading, next, shortHash } from "../output.ts";
import { resolveOperatorHome, resolveStateDir } from "../paths.ts";
import { type BatchPlan, buildPlan, defaultConcurrency } from "../plan.ts";
import { reconcileBatch } from "../reconcile.ts";
import { type Runtime, withDb } from "../runtime.ts";
import { requireSameTarget, urlBaseFor } from "../target.ts";

/** Next free B0-<n>, above every synthetic batch in the database and in local artifacts. */
async function nextBatchId(db: OperatorDb, home: string): Promise<string> {
  const ids = [...(await syntheticBatchIds(db)), ...localBatchIds(home)];
  const max = ids.reduce((acc, id) => Math.max(acc, Number(id.slice(SYNTHETIC_BATCH_PREFIX.length)) || 0), 0);
  return `${SYNTHETIC_BATCH_PREFIX}${max + 1}`;
}

export type PlanOptions = {
  sku: string;
  hwRevision: string;
  count: number;
  urlBase: UrlBaseName;
  /** Whether --url-base was given; a staging home defaults to the staging base. */
  urlBaseExplicit: boolean;
  concurrency: number;
  batchId: string | undefined;
};

/** Validates every planning argument before any file or database is touched. */
export function parsePlanOptions(flags: Flags): PlanOptions {
  const sku = parseSku(stringFlag(flags, "sku"));
  const requested = stringFlag(flags, "batch");
  return {
    sku,
    hwRevision: parseRevision(sku, stringFlag(flags, "revision")),
    count: parseCount(stringFlag(flags, "count")),
    urlBase: parseUrlBase(stringFlag(flags, "url-base")),
    urlBaseExplicit: stringFlag(flags, "url-base") !== undefined,
    concurrency: parseConcurrency(stringFlag(flags, "concurrency"), defaultConcurrency()),
    batchId: requested === undefined ? undefined : parseBatchId(requested),
  };
}

/** Plans a batch against an open database: checks uniqueness, derives, writes the artifacts. */
export async function planWithDb(
  runtime: Runtime,
  db: OperatorDb,
  options: PlanOptions,
  home: string,
  dryRun: boolean,
  stateDir: string,
): Promise<BatchPlan> {
  const { io } = runtime;
  const { sku, hwRevision, count, concurrency } = options;
  const target = requireSameTarget(home, stateDir);
  const urlBase = urlBaseFor(target, options.urlBase, options.urlBaseExplicit);
  const batchId = options.batchId ?? (await nextBatchId(db, home));
  if (await batchExists(db, batchId)) throw new OperatorError(EXIT.CONFLICT, `${batchId} already exists in the database; batch IDs are never reused`);
  if (existsSync(path.join(batchesDir(home), batchId))) {
    throw new OperatorError(EXIT.CONFLICT, `local artifacts for ${batchId} already exist; batch IDs are never reused`);
  }

  const pepper = loadPepper(home);
  const artifactKey = loadArtifactKey(home);
  const plan = await buildPlan(
    { batchId, sku, hwRevision, count, urlBase, pepper, pepperVersion: PEPPER_VERSION },
    { rng: runtime.rng, isTaken: (ids) => takenCardIds(db, ids), concurrency, ...(runtime.derive ? { derive: runtime.derive } : {}) },
  );

  heading(io, `plan ${batchId} · ${sku} rev ${hwRevision} · ${count} card${count === 1 ? "" : "s"}${dryRun ? " · DRY RUN" : ""}`);
  field(io, "card IDs", `${count} unique (${plan.regenerated} regenerated after collision)`);
  field(io, "PIN verifiers", `${plan.file.pinScheme}, synthetic pepper v${PEPPER_VERSION}, ${plan.cards.length}/${count} (concurrency ${concurrency})`);
  field(io, "manifest", `sha256 ${shortHash(plan.file.manifestSha256)}`);
  field(io, "test NFC URL", `${plan.file.nfcUrlBase}/t/<card ID>`);
  if (dryRun) {
    field(io, "dry run", "nothing written");
    return plan;
  }
  const dir = writeBatchArtifacts(home, plan, artifactKey);
  field(io, "artifacts", dir);
  field(io, "public manifest", manifestCsvName(batchId));
  field(io, "private files", "import material and activation inserts, sealed (AES-256-GCM)");
  return plan;
}

function readyHome(runtime: Runtime): string {
  const home = resolveOperatorHome(runtime.env);
  requireHome(home);
  return home;
}

export async function runPlan(runtime: Runtime, flags: Flags): Promise<number> {
  const options = parsePlanOptions(flags);
  const dryRun = boolFlag(flags, "dry-run");
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = readyHome(runtime);
  requireSameTarget(home, stateDir);
  const plan = await withDb(runtime, stateDir, (db) => planWithDb(runtime, db, options, home, dryRun, stateDir));
  if (!dryRun) next(runtime.io, `npm run operator:import -- --batch ${plan.file.batchId}`);
  return EXIT.OK;
}

export async function runImport(runtime: Runtime, flags: Flags): Promise<number> {
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const actor = parseActor(stringFlag(flags, "actor"));
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = readyHome(runtime);
  requireSameTarget(home, stateDir);
  await withDb(runtime, stateDir, (db) =>
    importBatch({ io: runtime.io, db, home }, { batchId, actor, dryRun: boolFlag(flags, "dry-run"), afterReview: boolFlag(flags, "after-review") }),
  );
  return EXIT.OK;
}

export async function runReconcile(runtime: Runtime, flags: Flags): Promise<number> {
  const batchId = parseBatchId(requireFlag(flags, "batch"));
  const actor = parseActor(stringFlag(flags, "actor"));
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = readyHome(runtime);
  await withDb(runtime, stateDir, (db) =>
    reconcileBatch({ io: runtime.io, db, home }, { batchId, actor, dryRun: boolFlag(flags, "dry-run"), afterReview: boolFlag(flags, "after-review") }),
  );
  return EXIT.OK;
}

/**
 * plan → import → reconcile against one database. Stops at the first unexpected result (the
 * error propagates with its exit code); nothing is retried.
 */
export async function issueInto(runtime: Runtime, stateDir: string, home: string, options: PlanOptions, actor: string): Promise<string> {
  requireSameTarget(home, stateDir);
  return withDb(runtime, stateDir, async (db) => {
    const plan = await planWithDb(runtime, db, options, home, false, stateDir);
    const batchId = plan.file.batchId;
    const ctx = { io: runtime.io, db, home };
    await importBatch(ctx, { batchId, actor, dryRun: false, afterReview: false });
    await reconcileBatch(ctx, { batchId, actor, dryRun: false, afterReview: false });
    return batchId;
  });
}

export async function runIssue(runtime: Runtime, flags: Flags): Promise<number> {
  const options = parsePlanOptions(flags);
  const actor = parseActor(stringFlag(flags, "actor"));
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  const home = readyHome(runtime);
  const batchId = await issueInto(runtime, stateDir, home, options, actor);
  heading(runtime.io, `issue ${batchId} complete: batch RECONCILED, cards PROVISIONED/UNCLAIMED (not yet QA-checked or issued)`);
  next(runtime.io, `npm run operator:qa -- --batch ${batchId} --card <ID[,ID…]> --result pass`);
  return EXIT.OK;
}
