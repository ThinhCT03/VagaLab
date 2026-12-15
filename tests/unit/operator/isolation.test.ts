import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { main } from "../../../scripts/operator/cli.ts";
import { DATABASE_IDS, STATE_MARKER, initState, localWranglerEnv, requireState } from "../../../scripts/operator/db/state.ts";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
import { initHome } from "../../../scripts/operator/home.ts";
import { REPO_ROOT, resolveOperatorHome, resolveOutsideRepo, resolveStateDir } from "../../../scripts/operator/paths.ts";
import { withDb } from "../../../scripts/operator/runtime.ts";
import { memoryOperatorDb, removeTemp, tempHome, testRuntime } from "../../support/operator";

function exitOf(fn: () => unknown): number | "ok" {
  try {
    fn();
    return "ok";
  } catch (error) {
    if (error instanceof OperatorError) return error.exitCode;
    throw error;
  }
}

let scratch: string;
beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "vagalab-operator-iso-"));
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

describe("operator isolation", () => {
  const protectedPaths = [
    ".wrangler/state",
    ".wrangler/e2e-state",
    ".wrangler/state/v3",
    ".wrangler/e2e-state/v3/d1",
    "./.wrangler/./state",
    ".wrangler",
    ".",
    path.join(REPO_ROOT, ".wrangler", "state"),
  ];
  it.each(protectedPaths)("refuses the protected or overlapping state path %s before any IO", (raw) => {
    expect(exitOf(() => resolveStateDir(raw, REPO_ROOT))).toBe(EXIT.REFUSED);
  });

  it("refuses protected paths spelled from another working directory or in another case on Windows", () => {
    expect(exitOf(() => resolveStateDir("../.wrangler/state", path.join(REPO_ROOT, "scripts")))).toBe(EXIT.REFUSED);
    if (process.platform === "win32") expect(exitOf(() => resolveStateDir(".WRANGLER/E2E-STATE", REPO_ROOT))).toBe(EXIT.REFUSED);
  });

  it("accepts the default operator state, the dev seed state and temporary directories", () => {
    expect(resolveStateDir(undefined, REPO_ROOT)).toBe(path.join(REPO_ROOT, ".wrangler", "operator-state"));
    expect(resolveStateDir(".wrangler/dev-seed-state", REPO_ROOT)).toBe(path.join(REPO_ROOT, ".wrangler", "dev-seed-state"));
    expect(resolveStateDir(path.join(scratch, "state"), REPO_ROOT)).toBe(path.join(scratch, "state"));
  });

  it.each(["state", "e2e-state"])("every command refuses --state .wrangler/%s", async (name) => {
    const home = tempHome();
    try {
      const runtime = testRuntime(memoryOperatorDb(), home);
      const state = `.wrangler/${name}`;
      const commands = [
        ["init", "--state", state],
        ["plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--state", state],
        ["import", "--batch", "B0-1", "--state", state],
        ["reconcile", "--batch", "B0-1", "--state", state],
        ["status", "--batch", "B0-1", "--state", state],
        ["list", "--state", state],
        ["issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--state", state],
        ["reset", "--state", state, "--yes"],
        ["qa", "--batch", "B0-1", "--card", "7A7A7A", "--result", "pass", "--state", state],
        ["issue-card", "--batch", "B0-1", "--card", "7A7A7A", "--state", state],
        ["quarantine", "--batch", "B0-1", "--card", "7A7A7A", "--reason", "HELD_FOR_REVIEW", "--state", state],
        ["suspend", "--batch", "B0-1", "--card", "7A7A7A", "--reason", "ABUSE_REPORT", "--state", state],
        ["unsuspend", "--batch", "B0-1", "--card", "7A7A7A", "--reason", "REVIEW_CLEARED", "--state", state],
        ["retire", "--batch", "B0-1", "--card", "7A7A7A", "--reason", "DESTROYED", "--yes", "--state", state],
        ["void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes", "--state", state],
        ["complete", "--batch", "B0-1", "--after-review", "--state", state],
        ["cards", "--batch", "B0-1", "--state", state],
        ["drill", "--scenario", "uncertain-import", "--state", state],
        ["rehearse-restore", "--state", state],
      ];
      for (const argv of commands) expect(await main(argv, runtime), argv.join(" ")).toBe(EXIT.REFUSED);
    } finally {
      removeTemp(home);
    }
  });

  it("keeps the operator home and decrypted files outside the repository", () => {
    expect(exitOf(() => resolveOperatorHome({ VAGALAB_OPERATOR_HOME: path.join(REPO_ROOT, "tmp-home") }))).toBe(EXIT.REFUSED);
    expect(exitOf(() => resolveOperatorHome({ VAGALAB_OPERATOR_HOME: REPO_ROOT }))).toBe(EXIT.REFUSED);
    expect(exitOf(() => resolveOperatorHome({ VAGALAB_OPERATOR_HOME: "relative/home" }))).toBe(EXIT.USAGE);
    expect(resolveOperatorHome({ VAGALAB_OPERATOR_HOME: path.join(scratch, "home") })).toBe(path.join(scratch, "home"));
    expect(exitOf(() => resolveOutsideRepo("inserts.csv", REPO_ROOT))).toBe(EXIT.REFUSED);
    expect(resolveOutsideRepo(path.join(scratch, "x.csv"), REPO_ROOT)).toBe(path.join(scratch, "x.csv"));
  });

  it("requires an initialised state and never falls back to another database", async () => {
    const empty = path.join(scratch, "empty");
    expect(exitOf(() => requireState(empty))).toBe(EXIT.NOT_READY);
    mkdirSync(empty);
    expect(exitOf(() => requireState(empty))).toBe(EXIT.NOT_READY);
    writeFileSync(path.join(empty, STATE_MARKER), JSON.stringify({ kind: "vagalab-operator-state", version: 1, purpose: "SYNTHETIC", role: "operator" }));
    // Marker present but no database on disk: still refused, nothing is created.
    expect(exitOf(() => requireState(empty))).toBe(EXIT.NOT_READY);
    writeFileSync(path.join(empty, STATE_MARKER), JSON.stringify({ kind: "vagalab-operator-state", version: 1, purpose: "PRODUCTION", role: "operator" }));
    expect(exitOf(() => requireState(empty))).toBe(EXIT.REFUSED);

    const home = tempHome();
    try {
      const runtime = { ...testRuntime(memoryOperatorDb(), home), openDb: (await import("../../../scripts/operator/db/local-d1.ts")).openLocalD1 };
      expect(await main(["list", "--state", path.join(scratch, "missing")], runtime)).toBe(EXIT.NOT_READY);
    } finally {
      removeTemp(home);
    }
  });

  it("refuses to initialise over a foreign directory", () => {
    const foreign = path.join(scratch, "foreign");
    mkdirSync(foreign);
    writeFileSync(path.join(foreign, "something.txt"), "keep me");
    expect(exitOf(() => initState(foreign, "operator"))).toBe(EXIT.REFUSED);
    expect(exitOf(() => initHome(foreign))).toBe(EXIT.REFUSED);
    expect(readFileSync(path.join(foreign, "something.txt"), "utf8")).toBe("keep me");
  });

  it("refuses a database whose migrations differ from the repository's", async () => {
    const home = tempHome();
    try {
      const db = memoryOperatorDb();
      db.raw.exec("DELETE FROM d1_migrations WHERE name LIKE '0002%'");
      const runtime = testRuntime(db, home);
      const error = await withDb(runtime, "unused", async () => "ran").catch((e: unknown) => e);
      expect((error as OperatorError).exitCode).toBe(EXIT.NOT_READY);
      db.raw.exec("DROP TABLE d1_migrations");
      expect(await main(["list"], runtime)).toBe(EXIT.NOT_READY);
    } finally {
      removeTemp(home);
    }
  });

  it("gives child Wrangler processes no Cloudflare credentials", () => {
    const env = localWranglerEnv({ PATH: "x", CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_ACCOUNT_ID: "a", CF_API_KEY: "k" });
    expect(env).toMatchObject({ PATH: "x", CI: "1", WRANGLER_SEND_METRICS: "false" });
    expect(Object.keys(env).filter((key) => /^(CLOUDFLARE_|CF_)/.test(key))).toEqual([]);
  });

  it("uses a separate placeholder ID for the operator database and the preview's ID only for the dev seed", () => {
    const wrangler = readFileSync(path.join(REPO_ROOT, "wrangler.jsonc"), "utf8");
    expect(wrangler).toContain(`"database_id": "${DATABASE_IDS["dev-seed"]}"`);
    expect(DATABASE_IDS.operator).not.toBe(DATABASE_IDS["dev-seed"]);
  });

  it("refuses to reset a directory without the operator marker", async () => {
    const home = tempHome();
    try {
      const runtime = testRuntime(memoryOperatorDb(), home);
      const foreign = path.join(scratch, "foreign-state");
      mkdirSync(foreign);
      expect(await main(["reset", "--state", foreign, "--yes"], runtime)).toBe(EXIT.NOT_READY);
    } finally {
      removeTemp(home);
    }
  });
});
