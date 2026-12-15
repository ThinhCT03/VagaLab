import { describe, expect, it } from "vitest";
import {
  parseActor,
  parseArgs,
  parseBatchId,
  parseConcurrency,
  parseCount,
  parseRevision,
  parseSku,
  parseUrlBase,
} from "../../../scripts/operator/args.ts";
import { main } from "../../../scripts/operator/cli.ts";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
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

describe("operator CLI arguments", () => {
  it("parses commands and flags in both spellings", () => {
    const parsed = parseArgs(["plan", "--sku", "VL-SC1", "--revision=1.0", "--count", "3", "--dry-run"]);
    expect(parsed.command).toBe("plan");
    expect(Object.fromEntries(parsed.flags)).toEqual({ sku: "VL-SC1", revision: "1.0", count: "3", "dry-run": true });
  });

  it("shows help without a command and for help/--help", () => {
    expect(parseArgs([])).toMatchObject({ command: null, help: true });
    expect(parseArgs(["help", "plan"])).toMatchObject({ command: "plan", help: true });
    expect(parseArgs(["import", "--help"])).toMatchObject({ command: "import", help: true });
  });

  it.each([
    [["plan", "--remote"]],
    [["import", "--batch", "B0-1", "--remote"]],
    [["list", "--env", "production"]],
    [["init", "--preview"]],
    [["status", "--REMOTE"]],
    [["plan", "--purpose", "PRODUCTION"]],
    [["plan", "--purpose=PROTOTYPE"]],
  ])("refuses remote targets and non-synthetic purposes as policy: %j", (argv) => {
    expect(exitOf(() => parseArgs(argv))).toBe(EXIT.REFUSED);
  });

  it.each([
    [["frobnicate"]],
    [["plan", "--colour", "red"]],
    [["plan", "--count", "1", "--count", "2"]],
    [["plan", "--dry-run=yes"]],
    [["plan", "--sku"]],
    [["list", "extra"]],
    [["init", "--batch", "B0-1"]],
  ])("rejects malformed usage: %j", (argv) => {
    expect(exitOf(() => parseArgs(argv))).toBe(EXIT.USAGE);
  });

  it.each(["1", "2", "10", "99", "100"])("accepts count %s", (raw) => {
    expect(parseCount(raw)).toBe(Number(raw));
  });

  it.each(["0", "-1", "101", "1000", "1e2", "07", "abc", "", " 5", "5.0", "+5", "0x10"])("rejects count %j", (raw) => {
    expect(exitOf(() => parseCount(raw))).toBe(EXIT.USAGE);
  });

  it("requires a count", () => {
    expect(exitOf(() => parseCount(undefined))).toBe(EXIT.USAGE);
  });

  it("accepts only the supported SKU and revision", () => {
    expect(parseSku("VL-SC1")).toBe("VL-SC1");
    expect(parseRevision("VL-SC1", "1.0")).toBe("1.0");
    for (const sku of [undefined, "vl-sc1", "VL-", "VL-K1", "SC1"]) expect(exitOf(() => parseSku(sku))).toBe(EXIT.USAGE);
    for (const rev of [undefined, "1", "1.1", "v1.0", "1.0.0"]) expect(exitOf(() => parseRevision("VL-SC1", rev))).toBe(EXIT.USAGE);
  });

  it("keeps synthetic batches in the B0-<n> namespace", () => {
    expect(parseBatchId("B0-1")).toBe("B0-1");
    expect(parseBatchId("B0-100")).toBe("B0-100");
    expect(exitOf(() => parseBatchId("B2026-01"))).toBe(EXIT.REFUSED);
    expect(exitOf(() => parseBatchId("B0-01"))).toBe(EXIT.REFUSED);
    for (const bad of [undefined, "b0-1", "B0_1", "B0-", "X0-1", "B0-1-2"]) expect(exitOf(() => parseBatchId(bad))).toBe(EXIT.USAGE);
  });

  it("validates actor, concurrency and URL base", () => {
    expect(parseActor(undefined)).toBe("op-synthetic");
    expect(parseActor("op-01")).toBe("op-01");
    expect(exitOf(() => parseActor("alice@example.com"))).toBe(EXIT.USAGE);
    expect(parseConcurrency(undefined, 3)).toBe(3);
    expect(parseConcurrency("8", 3)).toBe(8);
    for (const bad of ["0", "9", "-1", "two"]) expect(exitOf(() => parseConcurrency(bad, 3))).toBe(EXIT.USAGE);
    expect(parseUrlBase(undefined)).toBe("invalid");
    expect(parseUrlBase("local")).toBe("local");
    expect(exitOf(() => parseUrlBase("https://vagalab.vn"))).toBe(EXIT.USAGE);
  });

  it("maps errors to exit codes in main() and validates arguments before touching the environment", async () => {
    const home = tempHome();
    try {
      const runtime = testRuntime(memoryOperatorDb(), home);
      expect(await main(["plan", "--remote"], runtime)).toBe(EXIT.REFUSED);
      // Missing operator home would be exit 4; the bad count must be reported first.
      const noHome = { ...runtime, env: { VAGALAB_OPERATOR_HOME: `${home}-missing` } };
      expect(await main(["plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "101"], noHome)).toBe(EXIT.USAGE);
      expect(await main(["plan", "--sku", "VL-SC1", "--revision", "1.0", "--count", "1"], noHome)).toBe(EXIT.NOT_READY);
      expect(await main(["--help"], runtime)).toBe(EXIT.OK);
      expect(runtime.io.lines.join("\n")).toContain("issue:synthetic");
      expect(await main(["plan", "--help"], runtime)).toBe(EXIT.OK);
    } finally {
      removeTemp(home);
    }
  });
});
