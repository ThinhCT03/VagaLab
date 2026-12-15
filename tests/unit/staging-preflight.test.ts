import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/** scripts/staging-preflight.mjs reads local files only; these runs never touch Cloudflare. */
const ROOT = path.resolve(import.meta.dirname, "../..");
const SCRIPT = path.join(ROOT, "scripts", "staging-preflight.mjs");
const COMMITTED = readFileSync(path.join(ROOT, "wrangler.staging.jsonc"), "utf8");
const scratch = mkdtempSync(path.join(tmpdir(), "vagalab-preflight-"));
const FAKE_ID = "3f2c8e10-5b7a-4c1e-9d2f-6a8b0c4d1e7f";

function preflight(config: string, ...extra: string[]) {
  const file = path.join(scratch, `config-${Math.random().toString(36).slice(2)}.jsonc`);
  writeFileSync(file, config);
  const result = spawnSync(process.execPath, [SCRIPT, "--config", file, "--skip-build", ...extra], { cwd: ROOT, encoding: "utf8" });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("staging preflight", () => {
  it("fails on the committed placeholders and says which value is missing", () => {
    const result = preflight(COMMITTED);
    expect(result.status).toBe(1);
    expect(result.output).toContain("still to replace: REPLACE_WITH_STAGING_D1_DATABASE_ID");
    expect(result.output).toContain("Nothing was contacted or changed");
  });

  it("passes once the account values are filled in", () => {
    const result = preflight(COMMITTED.replace("REPLACE_WITH_STAGING_D1_DATABASE_ID", FAKE_ID));
    expect(result.output).not.toContain("FAIL");
    expect(result.status).toBe(0);
  });

  it.each([
    ["the local placeholder D1 ID", (c: string) => c.replace(FAKE_ID, "00000000-0000-4000-8000-000000000000"), "D1 database ID is a real, non-local ID"],
    ["an APP_ORIGIN that differs from the domain", (c: string) => c.replace('"APP_ORIGIN": "https://staging.vagalab.vn"', '"APP_ORIGIN": "https://other.vagalab.vn"'), "the one custom domain matches APP_ORIGIN"],
    ["a plain-http origin", (c: string) => c.replace('"APP_ORIGIN": "https://staging.vagalab.vn"', '"APP_ORIGIN": "http://staging.vagalab.vn"'), "APP_ORIGIN is a bare https origin"],
    ["the production hostname", (c: string) => c.replaceAll("staging.vagalab.vn", "vagalab.vn"), "not the production hostname"],
    ["workers.dev left on", (c: string) => c.replace('"workers_dev": false', '"workers_dev": true'), "workers.dev and preview URLs off"],
    ["a non-staging Worker name", (c: string) => c.replace('"name": "vagalab-staging"', '"name": "vagalab"'), "Worker name is a staging name"],
    ["a secret placed in vars", (c: string) => c.replace('"APP_ORIGIN":', '"PIN_PEPPER_V1": "x", "APP_ORIGIN":'), "no secret-like names in vars"],
  ])("fails with %s", (_name, mutate, label) => {
    const result = preflight(mutate(COMMITTED.replace("REPLACE_WITH_STAGING_D1_DATABASE_ID", FAKE_ID)));
    expect(result.status).toBe(1);
    expect(result.output).toContain(`FAIL  ${label}`);
  });
});
