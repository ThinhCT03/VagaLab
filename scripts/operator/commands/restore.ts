import { type Flags, boolFlag, stringFlag } from "../args.ts";
import { EXIT, OperatorError } from "../errors.ts";
import { resolveStateDir } from "../paths.ts";
import { rehearseRestore } from "../restore.ts";
import { type Runtime, withDb } from "../runtime.ts";

/**
 * rehearse-restore [--state <dir>] [--keep]: export the isolated database with wrangler d1 export,
 * restore it into a new temporary state and prove the copy is identical. The source is only read.
 */
export async function runRehearseRestore(runtime: Runtime, flags: Flags): Promise<number> {
  const stateDir = resolveStateDir(stringFlag(flags, "state"), runtime.cwd);
  // The source must be a migrated operator state before anything is copied.
  await withDb(runtime, stateDir, async () => undefined);
  const { problems } = await rehearseRestore({ io: runtime.io, openDb: runtime.openDb, keep: boolFlag(flags, "keep") }, stateDir);
  if (problems.length > 0) throw new OperatorError(EXIT.REVIEW, `the restore rehearsal found ${problems.length} problem(s); the backup path is not proven`);
  return EXIT.OK;
}
