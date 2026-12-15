import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * Where operator data lives, and which places it must never touch.
 *
 * - The isolated D1 state (default .wrangler/operator-state) holds the synthetic database only.
 * - The operator home (default ~/.vagalab-operator/synthetic, outside the repository) holds the
 *   synthetic pepper, the artifact key and per-batch artifacts. It is never inside the repository.
 * - The preview database (.wrangler/state) and the browser test database (.wrangler/e2e-state) are
 *   protected: a state path equal to, inside or containing either is refused before any IO.
 */
export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
export const DEFAULT_STATE_DIR = path.join(REPO_ROOT, ".wrangler", "operator-state");
export const DEV_SEED_STATE_DIR = path.join(REPO_ROOT, ".wrangler", "dev-seed-state");
/** Local source of batches prepared for a future staging D1 (role staging); default of init --target staging. */
export const STAGING_STATE_DIR = path.join(REPO_ROOT, ".wrangler", "staging-operator-state");
export const PROTECTED_STATE_DIRS = [
  path.join(REPO_ROOT, ".wrangler", "state"),
  path.join(REPO_ROOT, ".wrangler", "e2e-state"),
] as const;
export const OPERATOR_HOME_ENV = "VAGALAB_OPERATOR_HOME";

/** Plain environment map (not NodeJS.ProcessEnv, which the Worker types augment with secrets). */
export type EnvVars = Readonly<Record<string, string | undefined>>;

/** True when child is parent or lies inside it. Case-insensitive on Windows, like the file system. */
export function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** Resolves symlinks for paths that exist, so a link cannot smuggle a protected directory in. */
function canonical(p: string): string {
  const resolved = path.resolve(p);
  try {
    return existsSync(resolved) ? realpathSync.native(resolved) : resolved;
  } catch {
    return resolved;
  }
}

export function resolveStateDir(raw: string | undefined, cwd = process.cwd()): string {
  const target = path.resolve(cwd, raw ?? DEFAULT_STATE_DIR);
  const candidates = [target, canonical(target)];
  for (const protectedDir of PROTECTED_STATE_DIRS) {
    for (const protectedPath of [protectedDir, canonical(protectedDir)]) {
      for (const candidate of candidates) {
        if (isInside(candidate, protectedPath) || isInside(protectedPath, candidate)) {
          throw new OperatorError(
            EXIT.REFUSED,
            `refusing state directory ${target}: it overlaps a protected database (${path.relative(REPO_ROOT, protectedDir)}).`,
          );
        }
      }
    }
  }
  if (path.parse(target).root === target) throw new OperatorError(EXIT.REFUSED, "refusing a file system root as state directory");
  return target;
}

export function resolveOperatorHome(env: EnvVars = process.env): string {
  const raw = env[OPERATOR_HOME_ENV];
  if (raw !== undefined && !path.isAbsolute(raw)) {
    throw new OperatorError(EXIT.USAGE, `${OPERATOR_HOME_ENV} must be an absolute path`);
  }
  const home = path.resolve(raw ?? path.join(homedir(), ".vagalab-operator", "synthetic"));
  if (isInside(home, REPO_ROOT) || isInside(canonical(home), canonical(REPO_ROOT))) {
    throw new OperatorError(EXIT.REFUSED, "the operator home must be outside the repository: private artifacts never live in Git's working tree.");
  }
  if (path.parse(home).root === home) throw new OperatorError(EXIT.REFUSED, "refusing a file system root as operator home");
  return home;
}

/** A file the operator asked for (decrypted inserts) must also stay outside the repository. */
export function resolveOutsideRepo(raw: string, cwd = process.cwd()): string {
  const target = path.resolve(cwd, raw);
  const parent = path.dirname(target);
  if (isInside(target, REPO_ROOT) || isInside(canonical(parent), canonical(REPO_ROOT))) {
    throw new OperatorError(EXIT.REFUSED, "refusing to write private data inside the repository");
  }
  return target;
}
