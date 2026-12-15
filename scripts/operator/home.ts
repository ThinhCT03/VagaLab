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
 * Keys are generated once and never overwritten. They are local synthetic values: they must never
 * be reused for staging or production, and production key custody is out of scope for slice 3B.
 */
export const HOME_MARKER = "operator-home.json";
const HOME_KIND = "vagalab-operator-home";
export const PEPPER_FILE = path.join("keys", "pepper-v1.hex");
export const ARTIFACT_KEY_FILE = path.join("keys", "artifact-key.hex");
export const PEPPER_VERSION = 1;

type HomeMarker = { kind: string; version: number; purpose: string };

function writeSecret(file: string): void {
  writeFileSync(file, `${randomBytes(32).toString("hex")}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
}

/** Creates the home and its keys if missing. Returns what was created; never replaces a key. */
export function initHome(home: string): { created: string[] } {
  const created: string[] = [];
  const marker = path.join(home, HOME_MARKER);
  if (existsSync(home) && !existsSync(marker) && readdirSync(home).length > 0) {
    throw new OperatorError(EXIT.REFUSED, `${home} exists and is not a VagaLab operator home; choose an empty directory.`);
  }
  mkdirSync(path.join(home, "keys"), { recursive: true, mode: 0o700 });
  mkdirSync(path.join(home, "batches"), { recursive: true, mode: 0o700 });
  if (!existsSync(marker)) {
    const content: HomeMarker = { kind: HOME_KIND, version: 1, purpose: "SYNTHETIC" };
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
  if (value.kind !== HOME_KIND || value.version !== 1 || value.purpose !== "SYNTHETIC") {
    throw new OperatorError(EXIT.REFUSED, `${home} is not a synthetic operator home`);
  }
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
