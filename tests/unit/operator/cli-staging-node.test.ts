import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../../../scripts/operator/paths.ts";

/**
 * operator:staging-sql end to end on real local D1, through the CLI under plain node, in temporary
 * directories only. The "staging D1" is the tool's own fresh local rehearsal database: nothing
 * here contacts Cloudflare, and the repository's local databases are never touched.
 */
const CLI = path.join(REPO_ROOT, "scripts", "operator", "cli.ts");
const PROTECTED = ["state", "e2e-state", "operator-state", "dev-seed-state", "staging-operator-state"].map((name) => path.join(REPO_ROOT, ".wrangler", name));

let scratch: string;
let home: string;
let state: string;
const transcript: string[] = [];

function snapshot(dir: string): string {
  return existsSync(dir) ? `${statSync(dir).mtimeMs}:${readdirSync(dir).length}` : "absent";
}
const before = PROTECTED.map(snapshot);
const rehearsalDirs = () => readdirSync(tmpdir()).filter((name) => name.startsWith("vagalab-staging-rehearsal-"));

function cli(...args: string[]) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: { ...process.env, VAGALAB_OPERATOR_HOME: home, NODE_NO_WARNINGS: "1" },
    timeout: 300_000,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  transcript.push(output);
  return { status: result.status, output };
}

beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "vagalab-operator-staging-"));
  home = path.join(scratch, "staging-home");
  state = path.join(scratch, "staging-state");
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("staging SQL on real local D1", () => {
  it(
    "prepares a staging home, issues cards, renders the SQL and proves it on a fresh local D1",
    () => {
      const existingRehearsals = new Set(rehearsalDirs());
      expect(cli("init", "--target", "staging", "--state", state).status).toBe(0);
      expect(cli("issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "3", "--state", state).status).toBe(0);
      const plan = JSON.parse(readFileSync(path.join(home, "batches", "B0-1", "plan.json"), "utf8")) as { cardIds: string[]; nfcUrlBase: string };
      expect(plan.nfcUrlBase).toBe("https://staging.vagalab.vn");
      const [a, b] = plan.cardIds as [string, string];
      expect(cli("qa", "--batch", "B0-1", "--card", `${a},${b}`, "--result", "pass", "--state", state).status).toBe(0);
      expect(cli("issue-card", "--batch", "B0-1", "--card", a, "--state", state).status).toBe(0);

      const file = path.join(scratch, "B0-1.staging.sql");
      const result = cli("staging-sql", "--batch", "B0-1", "--out", file, "--state", state);
      expect(result.output).toContain("PASSED");
      expect(result.status).toBe(0);
      expect(result.output).toContain("1 ISSUED");
      expect(result.output).toContain("2 PROVISIONED");
      expect(readFileSync(file, "utf8")).toMatch(/^-- vagalab-staging-sql-v1 · SYNTHETIC · B0-1 · 3 cards/);
      expect(rehearsalDirs().filter((name) => !existingRehearsals.has(name))).toEqual([]);
      // The unverified copy that was rehearsed is gone; only the published file remains beside it.
      expect(readdirSync(scratch).filter((name) => name.startsWith(".vagalab-staging-sql-unverified-"))).toEqual([]);

      // The same request again never overwrites the file.
      expect(cli("staging-sql", "--batch", "B0-1", "--out", file, "--state", state).status).toBe(6);
      // The local operator state and a local home are refused.
      expect(cli("staging-sql", "--batch", "B0-1", "--out", path.join(scratch, "x.sql")).status).toBe(3);
    },
    600_000,
  );

  it("printed no PIN and touched none of the repository's local databases", () => {
    const inserts = path.join(scratch, "inserts.csv");
    expect(cli("inserts", "--batch", "B0-1", "--decrypt-to", inserts, "--state", state).status).toBe(0);
    const pins = readFileSync(inserts, "utf8").split("\n").slice(2).filter(Boolean).map((line) => line.split(",")[1] ?? "");
    expect(pins).toHaveLength(3);
    const sql = readFileSync(path.join(scratch, "B0-1.staging.sql"), "utf8");
    const pepper = readFileSync(path.join(home, "keys", "pepper-v1.hex"), "utf8").trim();
    for (const secret of [...pins, pepper]) {
      expect(sql).not.toMatch(new RegExp(`(?<![0-9a-fA-F])${secret}(?![0-9a-fA-F])`));
      for (const output of transcript) expect(output).not.toMatch(new RegExp(`(?<![0-9a-fA-F])${secret}(?![0-9a-fA-F])`));
    }
    expect(PROTECTED.map(snapshot)).toEqual(before);
  }, 120_000);
});
