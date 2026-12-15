import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openLocalD1 } from "../../../scripts/operator/db/local-d1.ts";
import { REPO_ROOT } from "../../../scripts/operator/paths.ts";

/**
 * Real processes, real local D1: runs the CLI with plain `node` (native TypeScript type
 * stripping, no loader), in temporary directories only. The preview and e2e databases are
 * snapshotted (names, sizes, modification times) before and after and must not change.
 */
const CLI = path.join(REPO_ROOT, "scripts", "operator", "cli.ts");
const PROTECTED = [path.join(REPO_ROOT, ".wrangler", "state"), path.join(REPO_ROOT, ".wrangler", "e2e-state")];

let scratch: string;
let home: string;
let state: string;
const transcript: string[] = [];

function snapshot(dir: string): string {
  if (!existsSync(dir)) return "absent";
  return readdirSync(dir, { recursive: true, withFileTypes: false })
    .map(String)
    .sort()
    .map((rel) => {
      const info = statSync(path.join(dir, rel));
      return `${rel}:${info.isDirectory() ? "d" : info.size}:${info.mtimeMs}`;
    })
    .join("\n");
}

function cli(...args: string[]) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, VAGALAB_OPERATOR_HOME: home, NODE_NO_WARNINGS: "1" },
    timeout: 180_000,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  transcript.push(output);
  return { status: result.status, output };
}

let before: string[] = [];
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "vagalab-operator-cli-"));
  home = path.join(scratch, "home");
  state = path.join(scratch, "state");
  before = PROTECTED.map(snapshot);
});

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe("operator CLI under direct Node execution", () => {
  it("imports shared/ and the scrypt-v1 verifier directly in Node", () => {
    const code = `
      const m = await import(${JSON.stringify(pathToFileURL(path.join(REPO_ROOT, "shared", "manifest.ts")).href)});
      const p = await import(${JSON.stringify(pathToFileURL(path.join(REPO_ROOT, "worker", "crypto", "pin-verifier.ts")).href)});
      const plan = { batchId: "B0-1", sku: "VL-SC1", hwRevision: "1.0", cardIds: ["7A7A7A"] };
      const hash = await m.manifestSha256(plan);
      const a = await m.assessImport(plan, { sku: "VL-SC1", hwRevision: "1.0", plannedCount: 1, manifestSha256: hash, state: "IMPORTED", importRecorded: true, cardIds: ["7A7A7A"] });
      console.log(a, p.PIN_SCHEME_V1);`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", cwd: REPO_ROOT });
    expect(result.stderr).not.toContain("ERR_MODULE_NOT_FOUND");
    expect(result.stdout.trim()).toBe("COMMITTED scrypt-v1");
  }, 30_000);

  it("prints help and refuses remote and protected targets", () => {
    expect(cli("--help")).toMatchObject({ status: 0 });
    const remote = cli("issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--remote");
    expect(remote.status).toBe(3);
    expect(remote.output).toContain("--remote is refused");
    expect(cli("list", "--state", ".wrangler/e2e-state").status).toBe(3);
    expect(cli("plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "101").status).toBe(2);
    expect(cli("list", "--state", state).status).toBe(4);
    expect(existsSync(state)).toBe(false);
  }, 60_000);

  it(
    "initialises, issues, reports and refuses replay on a real local D1",
    async () => {
      expect(cli("init", "--state", state)).toMatchObject({ status: 0 });
      expect(cli("init", "--state", state)).toMatchObject({ status: 0 }); // idempotent, keys kept

      const issue = cli("issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "2", "--state", state);
      expect(issue.status).toBe(0);
      expect(issue.output).toContain("RECONCILED · 2 cards PROVISIONED/UNCLAIMED");

      const status = cli("status", "--batch", "B0-1", "--state", state);
      expect(status.status).toBe(0);
      expect(status.output).toContain("assessment ........ RECONCILED");
      expect(cli("list", "--state", state).output).toContain("B0-1     VL-SC1 rev 1.0  SYNTHETIC  RECONCILED 2/2 cards, 2 PROVISIONED");
      expect(cli("import", "--batch", "B0-1", "--state", state).status).toBe(6);
      expect(cli("reconcile", "--batch", "B0-1", "--state", state).status).toBe(0);

      const db = await openLocalD1(state);
      try {
        expect(await db.all("SELECT batch_id, purpose, state, planned_count FROM batches")).toEqual([
          { batch_id: "B0-1", purpose: "SYNTHETIC", state: "RECONCILED", planned_count: 2 },
        ]);
        expect(await db.all("SELECT DISTINCT lifecycle, status, qa_result, issued_at FROM cards")).toEqual([
          { lifecycle: "PROVISIONED", status: "UNCLAIMED", qa_result: null, issued_at: null },
        ]);
        expect(await db.all("SELECT kind FROM operator_events ORDER BY event_id")).toEqual([{ kind: "BATCH_IMPORTED" }, { kind: "BATCH_RECONCILED" }]);
        expect(await db.first("SELECT count(*) AS n FROM sessions")).toEqual({ n: 0 });
      } finally {
        await db.close();
      }

      const target = path.join(scratch, "inserts.csv");
      const inserts = cli("inserts", "--batch", "B0-1", "--decrypt-to", target, "--state", state);
      expect(inserts.status).toBe(0);
      const pins = readFileSync(target, "utf8")
        .split("\n")
        .slice(2)
        .filter(Boolean)
        .map((line) => line.split(",")[1] ?? "");
      expect(pins).toHaveLength(2);
      for (const pin of pins) {
        expect(pin).toMatch(/^[0-9]{6}$/);
        for (const output of transcript) expect(output).not.toMatch(new RegExp(`(?<![0-9])${pin}(?![0-9])`));
      }

      expect(cli("reset", "--state", state).status).toBe(0);
      expect(existsSync(state)).toBe(true);
      expect(cli("reset", "--state", state, "--yes").status).toBe(0);
      expect(existsSync(state)).toBe(false);
    },
    240_000,
  );

  it("left the preview and browser test databases untouched", () => {
    expect(PROTECTED.map(snapshot)).toEqual(before);
  });
});
