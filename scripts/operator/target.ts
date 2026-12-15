import { type UrlBaseName } from "./args.ts";
import { readStateMarker } from "./db/state.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { type HomeTarget, homeTarget } from "./home.ts";

/**
 * Local and staging synthetic data never mix (docs/STAGING.md):
 *
 *   - a staging operator home (its pepper is staging's PIN_PEPPER_V1) writes only into a state with
 *     role "staging", and a local home never does;
 *   - batches of a staging home carry the staging URL base, and no other home may use it.
 *
 * A state directory that does not exist yet, or a test database, counts as local.
 */
export function stateTarget(stateDir: string): HomeTarget {
  return readStateMarker(stateDir)?.role === "staging" ? "staging" : "local";
}

/** Refuses a home and a state of different targets, before any key is read or any row written. */
export function requireSameTarget(home: string, stateDir: string): HomeTarget {
  const target = homeTarget(home);
  const state = stateTarget(stateDir);
  if (target !== state) {
    throw new OperatorError(
      EXIT.REFUSED,
      target === "staging"
        ? `${home} is a staging operator home but ${stateDir} is not a staging state: pass --state with the staging state (default .wrangler/staging-operator-state).`
        : `${stateDir} is a staging state but ${home} is a local operator home: set VAGALAB_OPERATOR_HOME to the staging home.`,
    );
  }
  return target;
}

/** The URL base a new plan must use: staging homes always "staging", local homes never. */
export function urlBaseFor(target: HomeTarget, requested: UrlBaseName, explicit: boolean): UrlBaseName {
  if (target === "staging") {
    if (explicit && requested !== "staging") {
      throw new OperatorError(EXIT.USAGE, "a staging operator home plans only with --url-base staging (the default for it)");
    }
    return "staging";
  }
  if (requested === "staging") {
    throw new OperatorError(EXIT.USAGE, "--url-base staging is only for a staging operator home (operator:init --target staging)");
  }
  return requested;
}
