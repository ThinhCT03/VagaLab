import { openLocalD1 } from "./db/local-d1.ts";
import type { OperatorDb } from "./db/port.ts";
import { appliedMigrations } from "./db/queries.ts";
import { type StateRole, expectedMigrations, initState } from "./db/state.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { type RandomSource, secureRandom } from "./generate.ts";
import { type Io, consoleIo } from "./output.ts";
import type { EnvVars } from "./paths.ts";
import type { Deriver } from "./plan.ts";
import type { RehearsalTarget } from "./staging.ts";

/**
 * What commands need from the outside world. The CLI uses the real implementations; tests swap
 * the database opener (in-memory Node SQLite), the random source and, for speed only, the KDF.
 */
export type Runtime = {
  io: Io;
  env: EnvVars;
  cwd: string;
  rng: RandomSource;
  openDb(stateDir: string): Promise<OperatorDb>;
  initState(stateDir: string, role: StateRole): void;
  /** Test-only replacement for derivePinVerifier. Undefined in the CLI. */
  derive?: Deriver;
  /** Test-only fresh database for the staging-sql rehearsal. The CLI uses a new local D1. */
  stagingRehearsal?: () => RehearsalTarget;
};

export function defaultRuntime(): Runtime {
  return {
    io: consoleIo,
    env: process.env,
    cwd: process.cwd(),
    rng: secureRandom,
    openDb: openLocalD1,
    initState: (stateDir, role) => {
      initState(stateDir, role);
    },
  };
}

/** Opens the isolated database, requires exactly the repository's migrations, runs fn, closes. */
export async function withDb<T>(runtime: Runtime, stateDir: string, fn: (db: OperatorDb) => Promise<T>): Promise<T> {
  const db = await runtime.openDb(stateDir);
  try {
    let applied: string[];
    try {
      applied = await appliedMigrations(db);
    } catch {
      throw new OperatorError(EXIT.NOT_READY, `the isolated database at ${stateDir} has no migration record: run npm run operator:init`);
    }
    const expected = expectedMigrations();
    if (applied.length !== expected.length || applied.some((name, i) => name !== expected[i])) {
      throw new OperatorError(
        EXIT.NOT_READY,
        `the isolated database has migrations [${applied.join(", ")}], expected [${expected.join(", ")}]: run npm run operator:init`,
      );
    }
    return await fn(db);
  } finally {
    await db.close();
  }
}
