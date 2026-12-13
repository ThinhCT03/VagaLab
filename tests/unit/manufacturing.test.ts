import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BATCH_TRANSITIONS, canTransitionBatch, isOwnerAccessible, isPubliclyResolvable } from "../../shared/card-state";
import { assessImport, canonicalManifest, manifestSha256, type ManifestInput, type ObservedBatch } from "../../shared/manifest";
import {
  isValidActorCode,
  isValidBatchId,
  isValidHwRevision,
  isValidReasonCode,
  isValidSku,
  PILOT_BATCH_LIMIT,
} from "../../shared/manufacturing";
import { migratedDb } from "../support/node-sqlite";

/**
 * The TypeScript validators must accept exactly what migration 0002's CHECK constraints accept.
 * Each pair is compared on hand-picked edge cases plus deterministic pseudo-random strings.
 */
const db = migratedDb();
const sqlCheck = (expression: string) => (value: string) =>
  (db.prepare(`SELECT CASE WHEN ${expression} THEN 1 ELSE 0 END AS ok`).get(value) as { ok: number }).ok === 1;

const PAIRS = {
  sku: {
    ts: isValidSku,
    sql: sqlCheck("length(?1) BETWEEN 4 AND 16 AND ?1 GLOB 'VL-[A-Z0-9]*' AND substr(?1, 4) NOT GLOB '*[^A-Z0-9]*'"),
    samples: ["VL-SC1", "VL-A", "VL-", "VL-SC1!", "VL-sc1", "vl-SC1", "VL-SC 1", "VL-ABCDEFGHIJKLM", "VL-ABCDEFGHIJKLMN", "XL-SC1", "VL-SC1\n"],
  },
  hwRevision: {
    ts: isValidHwRevision,
    sql: sqlCheck(
      "length(?1) BETWEEN 3 AND 7 AND ?1 GLOB '[0-9]*.[0-9]*' AND ?1 GLOB '*[0-9]' AND ?1 NOT GLOB '*[^0-9.]*' AND ?1 NOT GLOB '*.*.*'",
    ),
    samples: ["1.0", "10.25", "123.456", "1234.56", "1.", ".1", "1..0", "1.0.1", "v1.0", "1,0", "1.0 ", "12345.6"],
  },
  batchId: {
    ts: isValidBatchId,
    sql: sqlCheck(
      "length(?1) BETWEEN 4 AND 16 AND ?1 GLOB 'B[0-9]*-[0-9]*' AND ?1 GLOB '*[0-9]' AND substr(?1, 2) NOT GLOB '*[^0-9-]*' AND ?1 NOT GLOB '*-*-*'",
    ),
    samples: ["B2026-01", "B1-1", "B-1", "B1-", "B1--1", "B1-1-1", "b2026-01", "B2026-0A", "B12345678901-234", "B1234567890-1234"],
  },
  actor: {
    ts: isValidActorCode,
    sql: sqlCheck(
      "length(?1) BETWEEN 4 AND 16 AND ?1 GLOB 'op-[a-z0-9]*' AND ?1 GLOB '*[a-z0-9]' AND substr(?1, 4) NOT GLOB '*[^a-z0-9-]*' AND ?1 NOT GLOB '*--*'",
    ),
    samples: ["op-01", "op-a", "op-", "op-a-b", "op-a--b", "op-a-", "op-A", "op-a b", "op-a@b.vn", "op-abcdefghijklm", "op-abcdefghijklmn", "Op-01"],
  },
  reason: {
    ts: isValidReasonCode,
    sql: sqlCheck("length(?1) BETWEEN 2 AND 32 AND ?1 GLOB '[A-Z]*' AND ?1 GLOB '*[A-Z0-9]' AND ?1 NOT GLOB '*[^A-Z0-9_]*'"),
    samples: ["NFC_NO_READ", "AB", "A", "A_", "_A", "A__B", "A1", "1A", "lower", "A-B", `A${"B".repeat(31)}`, `A${"B".repeat(32)}`],
  },
} as const;

/** Deterministic generator over characters that matter to the patterns. */
function* pseudoRandomStrings(count: number): Generator<string> {
  const alphabet = "VL-SCop.B0129azAZ_ @\n";
  let state = 0x2545f491;
  for (let i = 0; i < count; i++) {
    state = (state * 1103515245 + 12345) >>> 0;
    const length = state % 18;
    let text = "";
    for (let j = 0; j < length; j++) {
      state = (state * 1103515245 + 12345) >>> 0;
      text += alphabet[state % alphabet.length];
    }
    yield text;
  }
}

describe("manufacturing validators mirror the SQL CHECK constraints", () => {
  for (const [name, pair] of Object.entries(PAIRS)) {
    it(`${name}: same verdict as SQLite`, () => {
      const prefixes = { sku: "VL-", hwRevision: "", batchId: "B", actor: "op-", reason: "" } as const;
      const generated = [...pseudoRandomStrings(3000)].flatMap((s) => [s, `${prefixes[name as keyof typeof prefixes]}${s}`]);
      for (const value of [...pair.samples, ...generated]) {
        expect(pair.ts(value), JSON.stringify(value)).toBe(pair.sql(value));
      }
      expect(pair.samples.some((v) => pair.ts(v))).toBe(true);
      expect(pair.samples.some((v) => !pair.ts(v))).toBe(true);
    });
  }

  it("keeps the pilot batch cap at 100 cards", () => {
    expect(PILOT_BATCH_LIMIT).toBe(100);
  });
});

describe("state helpers", () => {
  it("allows only forward batch transitions and keeps VOID final", () => {
    expect(BATCH_TRANSITIONS.VOID).toEqual([]);
    expect(canTransitionBatch("RECONCILED", "IMPORTED")).toBe(false);
    expect(canTransitionBatch("IMPORTED", "RECONCILED")).toBe(true);
  });

  it("gives owner access and public resolution only to ISSUED cards", () => {
    expect(isOwnerAccessible("ISSUED")).toBe(true);
    for (const lifecycle of ["PROVISIONED", "QUARANTINED", "RETIRED"] as const) {
      expect(isOwnerAccessible(lifecycle)).toBe(false);
      expect(isPubliclyResolvable({ lifecycle, suspended: false })).toBe(false);
    }
    expect(isPubliclyResolvable({ lifecycle: "ISSUED", suspended: true })).toBe(false);
  });
});

describe("batch manifest v1", () => {
  const plan: ManifestInput = { batchId: "B2026-01", sku: "VL-SC1", hwRevision: "1.0", cardIds: ["8X92AZ", "3ABCDE", "22222A"] };

  it("has the documented canonical text: sorted IDs, LF after every line, no BOM", () => {
    expect(canonicalManifest(plan)).toBe("vagalab-manifest-v1\nbatch:B2026-01\nsku:VL-SC1\nhw:1.0\ncount:3\n22222A\n3ABCDE\n8X92AZ\n");
  });

  it("hashes the same regardless of input order, and differently for any other batch", async () => {
    const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
    const base = hex(await manifestSha256(plan));
    // Independent check: Node's hash of the documented text equals the Web Crypto result.
    expect(base).toBe(createHash("sha256").update(canonicalManifest(plan), "utf8").digest("hex"));
    expect(hex(await manifestSha256({ ...plan, cardIds: [...plan.cardIds].reverse() }))).toBe(base);
    for (const variant of [
      { ...plan, batchId: "B2026-02" },
      { ...plan, sku: "VL-SC2" },
      { ...plan, hwRevision: "1.1" },
      { ...plan, cardIds: plan.cardIds.slice(1) },
      { ...plan, cardIds: [...plan.cardIds.slice(1), "22222B"] },
    ]) {
      expect(hex(await manifestSha256(variant))).not.toBe(base);
    }
  });

  it("refuses non-canonical input instead of normalizing it", () => {
    for (const bad of [
      { ...plan, cardIds: ["8x92az"] },
      { ...plan, cardIds: [" 8X92AZ"] },
      { ...plan, cardIds: ["8X92AZ", "8X92AZ"] },
      { ...plan, cardIds: [] },
      { ...plan, batchId: "b2026-01" },
      { ...plan, sku: "VL-SC1 " },
      { ...plan, hwRevision: "1" },
    ]) {
      expect(() => canonicalManifest(bad)).toThrow(TypeError);
    }
  });
});

describe("import assessment never resolves uncertainty on its own", () => {
  const plan: ManifestInput = { batchId: "B2026-01", sku: "VL-SC1", hwRevision: "1.0", cardIds: ["22222A", "3ABCDE", "8X92AZ"] };
  const observed = async (overrides: Partial<ObservedBatch> = {}): Promise<ObservedBatch> => ({
    sku: plan.sku,
    hwRevision: plan.hwRevision,
    plannedCount: plan.cardIds.length,
    manifestSha256: await manifestSha256(plan),
    state: "IMPORTED",
    importRecorded: true,
    cardIds: [...plan.cardIds],
    ...overrides,
  });

  it("classifies every outcome", async () => {
    expect(await assessImport(plan, null)).toBe("ABSENT");
    expect(await assessImport(plan, await observed())).toBe("COMMITTED");
    expect(await assessImport(plan, await observed({ state: "RECONCILED" }))).toBe("RECONCILED");
    expect(await assessImport(plan, await observed({ state: "VOID" }))).toBe("VOID");
    expect(await assessImport(plan, await observed({ importRecorded: false }))).toBe("INCOMPLETE");
    expect(await assessImport(plan, await observed({ cardIds: plan.cardIds.slice(0, 2), importRecorded: false }))).toBe("INCOMPLETE");
    expect(await assessImport(plan, await observed({ cardIds: ["22222A", "3ABCDE", "22222B"] }))).toBe("MISMATCH");
    expect(await assessImport(plan, await observed({ sku: "VL-SC2" }))).toBe("MISMATCH");
    expect(await assessImport(plan, await observed({ plannedCount: 4 }))).toBe("MISMATCH");
    expect(await assessImport(plan, await observed({ manifestSha256: new Uint8Array(32) }))).toBe("MISMATCH");
  });
});
