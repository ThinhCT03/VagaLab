import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { decodeHexSecret } from "../../worker/crypto/pin-verifier.ts";
import { EXIT, OperatorError } from "./errors.ts";

/**
 * The operator home holds synthetic secrets and per-batch artifacts, outside the repository:
 *
 *   operator-home.json     marker: kind, version, purpose SYNTHETIC
 *   keys/pepper-v1.hex     synthetic PIN pepper (32 random bytes), never stored with D1
 *   keys/artifact-key.hex  AES-256-GCM key for sealed private artifacts (32 random bytes)
 *   batches/<batchId>/     plan, public manifest CSV, sealed files, journal
 *
 * Keys are generated once and never overwritten. A home is either local (the default) or a staging
 * home (`operator:init --target staging`, marker field target "staging"). A local home's keys are
 * local synthetic values and never leave the machine. A staging home is a separate, dedicated
 * directory whose pepper becomes the staging Worker's PIN_PEPPER_V1 (docs/STAGING.md), so its
 * cards can sign in on staging. Neither is ever used for production; production key custody is
 * out of scope.
 */
export const HOME_MARKER = "operator-home.json";
const HOME_KIND = "vagalab-operator-home";
export const PEPPER_FILE = path.join("keys", "pepper-v1.hex");
export const ARTIFACT_KEY_FILE = path.join("keys", "artifact-key.hex");
export const PEPPER_VERSION = 1;

/** local: the default synthetic home. staging: a dedicated home whose pepper is staging's. */
export type HomeTarget = "local" | "staging";
type HomeMarker = { kind: string; version: number; purpose: string; target?: "staging" };

function writeSecret(file: string): void {
  writeFileSync(file, `${randomBytes(32).toString("hex")}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
}

/**
 * Creates the home and its keys if missing. Returns what was created; never replaces a key. An
 * existing home keeps its target: a local home never becomes a staging home or the reverse, because
 * its pepper has already been used for the other kind of data.
 */
export function initHome(home: string, target: HomeTarget = "local"): { created: string[] } {
  const created: string[] = [];
  const marker = path.join(home, HOME_MARKER);
  if (existsSync(home) && !existsSync(marker) && readdirSync(home).length > 0) {
    throw new OperatorError(EXIT.REFUSED, `${home} exists and is not a VagaLab operator home; choose an empty directory.`);
  }
  if (existsSync(marker)) {
    const existing = homeTarget(home);
    if (existing !== target) {
      throw new OperatorError(EXIT.REFUSED, `${home} is a ${existing} operator home, not ${target}; use a separate, new directory for ${target}.`);
    }
  }
  mkdirSync(path.join(home, "keys"), { recursive: true, mode: 0o700 });
  mkdirSync(path.join(home, "batches"), { recursive: true, mode: 0o700 });
  if (!existsSync(marker)) {
    const content: HomeMarker = { kind: HOME_KIND, version: 1, purpose: "SYNTHETIC", ...(target === "staging" ? { target: "staging" as const } : {}) };
    writeFileSync(marker, `${JSON.stringify(content, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    created.push(HOME_MARKER);
  }
  for (const file of [PEPPER_FILE, ARTIFACT_KEY_FILE]) {
    if (!existsSync(path.join(home, file))) {
      writeSecret(path.join(home, file));
      created.push(file);
    }
  }
  requireHome(home);
  return { created };
}

export function requireHome(home: string): void {
  readHomeMarker(home);
}

/** The home's target; requires a valid home. */
export function homeTarget(home: string): HomeTarget {
  return readHomeMarker(home).target === "staging" ? "staging" : "local";
}

function readHomeMarker(home: string): HomeMarker {
  const marker = path.join(home, HOME_MARKER);
  if (!existsSync(marker)) {
    throw new OperatorError(EXIT.NOT_READY, `no operator home at ${home}: run npm run operator:init`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(marker, "utf8"));
  } catch {
    throw new OperatorError(EXIT.NOT_READY, `operator home marker at ${marker} is unreadable`);
  }
  const value = parsed as Partial<HomeMarker>;
  if (value.kind !== HOME_KIND || value.version !== 1 || value.purpose !== "SYNTHETIC" || (value.target !== undefined && value.target !== "staging")) {
    throw new OperatorError(EXIT.REFUSED, `${home} is not a synthetic operator home`);
  }
  return value as HomeMarker;
}

function readKey(home: string, file: string, label: string): Uint8Array {
  requireHome(home);
  const full = path.join(home, file);
  if (!existsSync(full)) throw new OperatorError(EXIT.NOT_READY, `${label} is missing: run npm run operator:init`);
  const key = decodeHexSecret(readFileSync(full, "utf8"));
  if (key === null || key.byteLength !== 32) throw new OperatorError(EXIT.NOT_READY, `${label} is malformed (expected 64 hex characters)`);
  return key;
}

export function loadPepper(home: string): Uint8Array {
  return readKey(home, PEPPER_FILE, "synthetic pepper");
}

export function loadArtifactKey(home: string): Uint8Array {
  return readKey(home, ARTIFACT_KEY_FILE, "artifact key");
}

export function batchesDir(home: string): string {
  return path.join(home, "batches");
}
