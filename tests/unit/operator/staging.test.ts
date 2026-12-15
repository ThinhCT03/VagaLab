import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { URL_BASES, parseArgs } from "../../../scripts/operator/args.ts";
import { PLAN_FILE, batchDir, readActivationInserts, readPlan } from "../../../scripts/operator/artifacts.ts";
import { main } from "../../../scripts/operator/cli.ts";
import type { OperatorDb } from "../../../scripts/operator/db/port.ts";
import { createEmptyState } from "../../../scripts/operator/db/state.ts";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
import { PEPPER_FILE, initHome, loadArtifactKey, loadPepper } from "../../../scripts/operator/home.ts";
import { REPO_ROOT } from "../../../scripts/operator/paths.ts";
import { type RehearsalTarget, pepperFingerprint, readStagingHeader } from "../../../scripts/operator/staging.ts";
import { type MemoryDb, memoryOperatorDb, removeTemp, tempHome, testRuntime } from "../../support/operator";

/**
 * operator:staging-sql on in-memory SQLite (docs/STAGING.md). Everything is synthetic and local:
 * the "staging D1" here is a fresh migrated in-memory database. The real local D1 path is covered
 * by cli-staging-node.test.ts.
 */
let scratch: string;
let home: string;
let stagingState: string;
let operatorState: string;

beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "vagalab-staging-test-"));
  home = path.join(scratch, "staging-home");
  initHome(home, "staging");
  stagingState = path.join(scratch, "staging-state");
  createEmptyState(stagingState, "staging");
  operatorState = path.join(scratch, "operator-state");
  createEmptyState(operatorState, "operator");
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

function memoryTarget(): RehearsalTarget & { db: MemoryDb } {
  const db = memoryOperatorDb();
  return {
    label: "memory",
    db,
    async apply(file) {
      try {
        db.raw.exec(readFileSync(file, "utf8"));
        return true;
      } catch {
        return false;
      }
    },
    open: async () => db,
    dispose: () => undefined,
  };
}

function runtimeFor(db: OperatorDb, operatorHome = home) {
  const stagingRehearsal: () => RehearsalTarget = memoryTarget;
  return { ...testRuntime(db, operatorHome), stagingRehearsal };
}

type Runtime = ReturnType<typeof runtimeFor>;
const run = (runtime: Runtime, ...argv: string[]) => main(argv, runtime);
const out = (name = "B0-1.sql") => path.join(scratch, name);

/** A RECONCILED staging batch: cards 0-1 issued, card 2 QA-failed (quarantined), the rest provisioned. */
async function stagedBatch(count = 4) {
  const db = memoryOperatorDb();
  const runtime = runtimeFor(db);
  expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", String(count), "--state", stagingState)).toBe(EXIT.OK);
  const ids = (await readPlan(home, "B0-1")).cardIds;
  const [a, b, c] = ids as [string, string, string];
  expect(await run(runtime, "qa", "--batch", "B0-1", "--card", `${a},${b}`, "--result", "pass", "--state", stagingState)).toBe(EXIT.OK);
  expect(await run(runtime, "issue-card", "--batch", "B0-1", "--card", `${a},${b}`, "--state", stagingState)).toBe(EXIT.OK);
  expect(await run(runtime, "qa", "--batch", "B0-1", "--card", c, "--result", "fail", "--reason", "NFC_NO_READ", "--state", stagingState)).toBe(EXIT.OK);
  return { db, runtime, ids };
}

function pinsOf(batchId = "B0-1") {
  return readActivationInserts(home, JSON.parse(readFileSync(path.join(batchDir(home, batchId), PLAN_FILE), "utf8")), loadArtifactKey(home)).map((i) => i.pin);
}

function bodyStatements(file: string): string[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("--"));
}

async function exitOf(promise: Promise<number>): Promise<number> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof OperatorError) return error.exitCode;
    throw error;
  }
}

describe("staging SQL from a reconciled synthetic batch", () => {
  it("writes a file that reproduces every card, event and credential, with no PIN or pepper in it", async () => {
    const { db, runtime, ids } = await stagedBatch(4);
    expect(await run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState)).toBe(EXIT.OK);
    const sql = readFileSync(out(), "utf8");
    const text = runtime.io.text();

    const pepperHex = Buffer.from(loadPepper(home)).toString("hex");
    for (const secret of [...pinsOf(), pepperHex]) {
      expect(sql).not.toMatch(new RegExp(`(?<![0-9a-fA-F])${secret}(?![0-9a-fA-F])`));
      expect(text).not.toContain(secret);
    }
    // No URL of any kind: staging URLs live only in the manifest for writing tags.
    expect(sql).not.toMatch(/https?:/);
    expect(sql).not.toContain("vagalab.vn");
    // Verifiers and salts are in the file but never in the terminal output.
    const verifier = db.raw.prepare("SELECT hex(pin_hash) AS h FROM cards WHERE card_id = ?").get(ids[0] ?? "") as { h: string };
    expect(sql.toUpperCase()).toContain(verifier.h);
    expect(text.toUpperCase()).not.toContain(verifier.h);

    const header = readStagingHeader(sql);
    expect(header).toMatchObject({ batchId: "B0-1", fingerprint: pepperFingerprint(loadPepper(home)), bodyOk: true });
    expect(text).toContain("local rehearsal");
    expect(text).toContain("PASSED");
    expect(text).toContain(header?.bodySha256 ?? "missing");
    expect(text).toContain("2 ISSUED");
    expect(text).toContain("1 QUARANTINED");
    expect(text).toContain("1 PROVISIONED");
  });

  it("applies once to a fresh database, gives identical rows, and refuses a duplicate import", async () => {
    const { db, runtime } = await stagedBatch(3);
    expect(await run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState)).toBe(EXIT.OK);
    const target = memoryOperatorDb();
    target.raw.exec(readFileSync(out(), "utf8"));
    const rows = (d: MemoryDb) =>
      d.raw
        .prepare(
          "SELECT card_id, lifecycle, status, qa_result, suspended, issued_at IS NOT NULL AS issued, auth_epoch, revision, hex(pin_hash) AS h, hex(pin_salt) AS s FROM cards ORDER BY card_id",
        )
        .all();
    expect(rows(target)).toEqual(rows(db));
    expect(target.raw.prepare("SELECT state FROM batches").all()).toEqual([{ state: "RECONCILED" }]);
    const events = (d: MemoryDb) => d.raw.prepare("SELECT kind, card_id, reason_code FROM operator_events ORDER BY event_id").all();
    expect(events(target)).toEqual(events(db));

    // Duplicate import: the batch row already exists, nothing is overwritten or added.
    expect(() => target.raw.exec(readFileSync(out(), "utf8"))).toThrow();
    expect(rows(target)).toEqual(rows(db));
    expect(events(target)).toEqual(events(db));
  });

  it("leaves a consistent, never-over-issued state if an apply stops after any statement", async () => {
    const { runtime } = await stagedBatch(3);
    expect(await run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState)).toBe(EXIT.OK);
    const statements = bodyStatements(out());
    for (let k = 0; k <= statements.length; k++) {
      const target = memoryOperatorDb();
      expect(() => target.raw.exec(statements.slice(0, k).join("\n"))).not.toThrow();
      const issuedEvents = statements.slice(0, k).filter((s) => s.includes("'CARD_ISSUED'")).length;
      const issued = (target.raw.prepare("SELECT count(*) AS n FROM cards WHERE lifecycle = 'ISSUED'").get() as { n: number }).n;
      expect(issued).toBe(issuedEvents);
      const imported = statements.slice(0, k).some((s) => s.includes("'BATCH_IMPORTED'"));
      if (!imported) expect(issued).toBe(0);
    }
  });

  it("refuses to overwrite an existing file and to write inside the repository", async () => {
    const { runtime } = await stagedBatch(3);
    writeFileSync(out(), "existing");
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.CONFLICT);
    expect(readFileSync(out(), "utf8")).toBe("existing");
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", path.join(REPO_ROOT, "staging.sql"), "--state", stagingState))).toBe(EXIT.REFUSED);
    expect(existsSync(path.join(REPO_ROOT, "staging.sql"))).toBe(false);
  });

  it("writes nothing when the local rehearsal reports problems", async () => {
    const { db } = await stagedBatch(3);
    const runtime = { ...runtimeFor(db), stagingRehearsal: () => ({ ...memoryTarget(), apply: async () => false }) };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    expect(runtime.io.text()).toContain("refused the file");
  });
});

/** Folders the command renders into before the rehearsal has passed. */
const pendingDirs = () => readdirSync(scratch).filter((name) => name.startsWith(".vagalab-staging-sql-unverified-"));

/** No output file, no unverified copy left beside it, and no line that presents a file as ready. */
function expectNothingUsable(runtime: Runtime, file = out()) {
  expect(existsSync(file)).toBe(false);
  expect(pendingDirs()).toEqual([]);
  const text = runtime.io.text();
  expect(text).not.toContain("PASSED");
  expect(text).not.toMatch(/file \.+ /);
  expect(text).not.toContain("next: npx wrangler");
  expect(text).toContain("nothing was written");
}

describe("staging SQL is usable only after the rehearsal passed", () => {
  it("keeps the output path empty while rehearsing and publishes the exact rehearsed bytes", async () => {
    const { db } = await stagedBatch(3);
    const seen: { during: boolean[]; rehearsedFile: string[] } = { during: [], rehearsedFile: [] };
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => {
        const target = memoryTarget();
        return {
          ...target,
          async apply(file: string) {
            seen.during.push(existsSync(out()));
            seen.rehearsedFile.push(file);
            return target.apply(file);
          },
        };
      },
    };
    expect(await run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState)).toBe(EXIT.OK);
    expect(seen.during).toEqual([false, false]);
    // The rehearsed copy was clearly marked unverified, beside the output, and is gone now.
    expect(path.basename(seen.rehearsedFile[0] ?? "")).toBe("UNVERIFIED-do-not-apply.sql");
    expect(path.dirname(path.dirname(seen.rehearsedFile[0] ?? ""))).toBe(scratch);
    expect(pendingDirs()).toEqual([]);
    const text = runtime.io.text();
    expect(text.indexOf("no file is usable yet")).toBeLessThan(text.indexOf("PASSED"));
    expect(text.indexOf("PASSED")).toBeLessThan(text.indexOf(out()));
    expect(readStagingHeader(readFileSync(out(), "utf8"))?.bodyOk).toBe(true);
  });

  it("writes nothing when applying throws", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => ({
        ...memoryTarget(),
        apply: async () => {
          throw new Error("wrangler crashed with internal detail 1234abcd");
        },
      }),
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    // Unexpected errors are reported by type only.
    expect(runtime.io.text()).toContain("stopped before it finished (unexpected Error)");
    expect(runtime.io.text()).not.toContain("1234abcd");
  });

  it("writes nothing when reading the rehearsal database throws after a successful apply", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => ({
        ...memoryTarget(),
        open: async () => {
          throw Object.assign(new Error("busy"), { code: "SQLITE_BUSY" });
        },
      }),
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    expect(runtime.io.text()).toContain("unexpected Error SQLITE_BUSY");
  });

  it("writes nothing when the rehearsal database cannot be prepared", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: (): RehearsalTarget => {
        throw new OperatorError(EXIT.NOT_READY, "migrations could not be applied to the rehearsal database");
      },
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    expect(runtime.io.text()).toContain("could not be prepared (migrations could not be applied");
  });

  it("writes nothing when the rehearsal passed but its database could not be removed", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => ({
        ...memoryTarget(),
        label: "rehearsal-db-path",
        dispose: () => {
          throw Object.assign(new Error("locked"), { code: "EBUSY" });
        },
      }),
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    expect(runtime.io.text()).toContain("rehearsal-db-path could not be removed (unexpected Error EBUSY)");
  });

  it("writes nothing when the rehearsed file changed during the rehearsal", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => {
        const target = memoryTarget();
        return {
          ...target,
          dispose: () => undefined,
          async apply(file: string) {
            const accepted = await target.apply(file);
            if (accepted) appendFileSync(file, "-- edited\n");
            return accepted;
          },
        };
      },
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expectNothingUsable(runtime);
    expect(runtime.io.text()).toContain("the file changed during the rehearsal");
  });

  it("never replaces a file that appears at the output path during the rehearsal", async () => {
    const { db } = await stagedBatch(3);
    const runtime = {
      ...runtimeFor(db),
      stagingRehearsal: () => ({
        ...memoryTarget(),
        dispose: () => writeFileSync(out(), "someone else's file"),
      }),
    };
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.CONFLICT);
    expect(readFileSync(out(), "utf8")).toBe("someone else's file");
    expect(pendingDirs()).toEqual([]);
    expect(runtime.io.text()).not.toContain("PASSED");
  });

  it("refuses an output folder that does not exist, before rendering anything", async () => {
    const { runtime } = await stagedBatch(3);
    const missing = path.join(scratch, "no-such-folder", "B0-1.sql");
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", missing, "--state", stagingState))).toBe(EXIT.USAGE);
    expect(existsSync(path.dirname(missing))).toBe(false);
  });
});

describe("staging SQL refusals", () => {
  it("refuses a batch whose purpose is not SYNTHETIC", async () => {
    const { db } = await stagedBatch(3);
    const tampered: OperatorDb = {
      ...db,
      first: async (sql, ...values) => {
        const row = await db.first(sql, ...values);
        return row && sql.includes("FROM batches b JOIN hardware_revisions") ? { ...row, purpose: "PRODUCTION" } : row;
      },
    };
    expect(await exitOf(run(runtimeFor(tampered), "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REFUSED);
    expect(existsSync(out())).toBe(false);
  });

  it("refuses a void batch", async () => {
    const db = memoryOperatorDb();
    const runtime = runtimeFor(db);
    expect(await run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "2", "--state", stagingState)).toBe(EXIT.OK);
    expect(await run(runtime, "void", "--batch", "B0-1", "--reason", "SYNTHETIC_DRILL", "--yes", "--state", stagingState)).toBe(EXIT.OK);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REFUSED);
    expect(runtime.io.text()).toContain("VOID");
    expect(existsSync(out())).toBe(false);
  });

  it("refuses a batch with a retired card", async () => {
    const { runtime, ids } = await stagedBatch(3);
    expect(await run(runtime, "retire", "--batch", "B0-1", "--card", ids[0] ?? "", "--reason", "SYNTHETIC_DRILL", "--yes", "--state", stagingState)).toBe(EXIT.OK);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REFUSED);
    expect(existsSync(out())).toBe(false);
  });

  it("refuses an incomplete import and an uncertain one that was not reconciled", async () => {
    const db = memoryOperatorDb();
    const runtime = runtimeFor(db);
    expect(await run(runtime, "drill", "--scenario", "incomplete-import", "--count", "3", "--missing", "1", "--state", stagingState)).toBe(EXIT.OK);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expect(await run(runtime, "drill", "--scenario", "uncertain-import", "--count", "2", "--state", stagingState)).toBe(EXIT.OK);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-2", "--out", out("B0-2.sql"), "--state", stagingState))).toBe(EXIT.REVIEW);
    expect(existsSync(out())).toBe(false);
    expect(existsSync(out("B0-2.sql"))).toBe(false);
  });

  it("refuses a batch that is not in the database", async () => {
    const runtime = runtimeFor(memoryOperatorDb());
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-9", "--out", out(), "--state", stagingState))).toBe(EXIT.NOT_READY);
  });

  it("refuses when the home's pepper no longer matches the cards' verifiers", async () => {
    const { runtime } = await stagedBatch(3);
    writeFileSync(path.join(home, PEPPER_FILE), `${randomBytes(32).toString("hex")}\n`);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    expect(runtime.io.text()).toContain("would not sign in on staging");
    expect(existsSync(out())).toBe(false);
  });
});

describe("wrong database or environment", () => {
  it("refuses a local operator home", async () => {
    const localHome = tempHome();
    try {
      const runtime = runtimeFor(memoryOperatorDb(), localHome);
      expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REFUSED);
      // A local home can never write into a staging state, or plan with the staging URL base.
      expect(await exitOf(run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--state", stagingState))).toBe(EXIT.REFUSED);
      expect(await exitOf(run(runtime, "plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--url-base", "staging", "--state", operatorState))).toBe(
        EXIT.USAGE,
      );
    } finally {
      removeTemp(localHome);
    }
  });

  it("refuses a state that is not a staging state", async () => {
    const runtime = runtimeFor(memoryOperatorDb());
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", operatorState))).toBe(EXIT.REFUSED);
    expect(await exitOf(run(runtime, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--state", operatorState))).toBe(EXIT.REFUSED);
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", ".wrangler/state"))).toBe(EXIT.REFUSED);
  });

  it("refuses remote targets and never turns a local home into a staging home", async () => {
    expect(() => parseArgs(["staging-sql", "--batch", "B0-1", "--out", out(), "--remote"])).toThrow(OperatorError);
    expect(() => initHome(tempHomeDir(), "local")).not.toThrow();
    const localHome = tempHome();
    try {
      expect(() => initHome(localHome, "staging")).toThrow(/local operator home, not staging/);
      expect(() => initHome(home, "local")).toThrow(/staging operator home, not local/);
      const runtime = { ...runtimeFor(memoryOperatorDb(), localHome), env: {} };
      expect(await exitOf(run(runtime, "init", "--target", "staging"))).toBe(EXIT.USAGE);
    } finally {
      removeTemp(localHome);
    }
  });
});

function tempHomeDir(): string {
  return path.join(scratch, `home-${randomBytes(4).toString("hex")}`);
}

describe("accidental production or wrong URLs", () => {
  it("keeps the staging URL base equal to the staging config and never the production origin", () => {
    const config = readFileSync(path.join(REPO_ROOT, "wrangler.staging.jsonc"), "utf8");
    expect(config).toContain(`"APP_ORIGIN": "${URL_BASES.staging}"`);
    const host = new URL(URL_BASES.staging).hostname;
    expect(host).not.toBe("vagalab.vn");
    expect(host).not.toBe("www.vagalab.vn");
    expect(new URL(URL_BASES.staging).protocol).toBe("https:");
  });

  it("plans staging batches only with the staging base", async () => {
    const runtime = runtimeFor(memoryOperatorDb());
    for (const base of ["local", "invalid"]) {
      expect(await exitOf(run(runtime, "plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--url-base", base, "--state", stagingState))).toBe(EXIT.USAGE);
    }
    expect(await exitOf(run(runtime, "plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--url-base", "https://vagalab.vn", "--state", stagingState))).toBe(
      EXIT.USAGE,
    );
    expect(await run(runtime, "plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1", "--state", stagingState)).toBe(EXIT.OK);
    expect((await readPlan(home, "B0-1")).nfcUrlBase).toBe(URL_BASES.staging);
  });

  it("refuses a plan edited to the production origin or another base", async () => {
    const { runtime } = await stagedBatch(3);
    const file = path.join(batchDir(home, "B0-1"), PLAN_FILE);
    const original = readFileSync(file, "utf8");
    writeFileSync(file, original.replace(URL_BASES.staging, "https://vagalab.vn"));
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REVIEW);
    writeFileSync(file, original.replace(URL_BASES.staging, URL_BASES.local));
    expect(await exitOf(run(runtime, "staging-sql", "--batch", "B0-1", "--out", out(), "--state", stagingState))).toBe(EXIT.REFUSED);
    expect(existsSync(out())).toBe(false);
  });
});
