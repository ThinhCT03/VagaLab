import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { canonicalManifest } from "../../../shared/manifest";
import { verifyPin } from "../../../worker/crypto/pin-verifier";
import { main } from "../../../scripts/operator/cli.ts";
import {
  IMPORT_MATERIAL_FILE,
  INSERTS_FILE,
  PLAN_FILE,
  batchDir,
  manifestCsvName,
  readActivationInserts,
  readImportMaterial,
  readPlan,
} from "../../../scripts/operator/artifacts.ts";
import { bytesToHex } from "../../../scripts/operator/db/port.ts";
import { EXIT, OperatorError } from "../../../scripts/operator/errors.ts";
import { loadArtifactKey, loadPepper } from "../../../scripts/operator/home.ts";
import { buildPlan, mapBounded } from "../../../scripts/operator/plan.ts";
import { seal, unseal } from "../../../scripts/operator/sealed.ts";
import { idBytes, memoryOperatorDb, removeTemp, scriptedRandom, tempHome, testRuntime } from "../../support/operator";

let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => removeTemp(home));

const PLAN_ARGS = ["plan", "--sku", "VL-SC1", "--revision", "1.0"];

async function planBatch(count: number, extra: string[] = []) {
  const db = memoryOperatorDb();
  const runtime = testRuntime(db, home);
  const code = await main([...PLAN_ARGS, "--count", String(count), ...extra], runtime);
  return { db, runtime, code };
}

function privateValues(batchId: string) {
  const plan = JSON.parse(readFileSync(path.join(batchDir(home, batchId), PLAN_FILE), "utf8"));
  const key = loadArtifactKey(home);
  return { inserts: readActivationInserts(home, plan, key), material: readImportMaterial(home, plan, key) };
}

describe("synthetic batch planning", () => {
  it("plans a single-card batch with every artifact and no database writes", async () => {
    const { db, runtime, code } = await planBatch(1);
    expect(code).toBe(EXIT.OK);
    expect(readdirSync(batchDir(home, "B0-1")).sort()).toEqual(
      [IMPORT_MATERIAL_FILE, INSERTS_FILE, "journal.jsonl", PLAN_FILE, manifestCsvName("B0-1")].sort(),
    );
    const plan = await readPlan(home, "B0-1");
    expect(plan).toMatchObject({ purpose: "SYNTHETIC", batchId: "B0-1", sku: "VL-SC1", hwRevision: "1.0", count: 1, pinScheme: "scrypt-v1" });
    expect(db.raw.prepare("SELECT count(*) AS n FROM batches").get()).toEqual({ n: 0 });
    expect(runtime.io.text()).toContain("next: npm run operator:import -- --batch B0-1");
  });

  it("plans multiple cards, numbers batches and never reuses a batch ID", async () => {
    const { db, runtime } = await planBatch(10);
    expect((await readPlan(home, "B0-1")).cardIds).toHaveLength(10);
    expect(await main([...PLAN_ARGS, "--count", "2"], runtime)).toBe(EXIT.OK);
    expect((await readPlan(home, "B0-2")).count).toBe(2);
    expect(await main([...PLAN_ARGS, "--count", "2", "--batch", "B0-2"], runtime)).toBe(EXIT.CONFLICT);
    // A batch ID already in the database is refused too, even without local artifacts.
    db.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'x')");
    db.raw.prepare("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-7', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))").run();
    expect(await main([...PLAN_ARGS, "--count", "1", "--batch", "B0-7"], runtime)).toBe(EXIT.CONFLICT);
    expect(await main([...PLAN_ARGS, "--count", "1"], runtime)).toBe(EXIT.OK);
    expect((await readPlan(home, "B0-8")).count).toBe(1);
  });

  it("plans the pilot limit of 100 and refuses 101", async () => {
    const { code, runtime } = await planBatch(100);
    expect(code).toBe(EXIT.OK);
    const plan = await readPlan(home, "B0-1");
    expect(new Set(plan.cardIds).size).toBe(100);
    expect(privateValues("B0-1").inserts).toHaveLength(100);
    expect(await main([...PLAN_ARGS, "--count", "101"], runtime)).toBe(EXIT.USAGE);
    expect(await main([...PLAN_ARGS, "--count", "0"], runtime)).toBe(EXIT.USAGE);
  });

  it("writes nothing on --dry-run", async () => {
    const { code } = await planBatch(5, ["--dry-run"]);
    expect(code).toBe(EXIT.OK);
    expect(readdirSync(path.join(home, "batches"))).toEqual([]);
  });

  it("avoids card IDs that exist in the database, including retired ones", async () => {
    const db = memoryOperatorDb();
    db.raw.exec("INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'x')");
    db.raw.prepare("INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B0-9', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))").run();
    db.raw.prepare("INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('RRRRRR', zeroblob(32), zeroblob(16), 'B0-9')").run();
    db.raw.exec("INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-test', 'BATCH_IMPORTED', 'B0-9')");
    db.raw.exec("INSERT INTO operator_events (actor, kind, card_id, reason_code) VALUES ('op-test', 'CARD_RETIRED', 'RRRRRR', 'SYNTHETIC_CHECK')");
    const rng = scriptedRandom({ bytes: [idBytes("RRRRRR"), idBytes("SSSSSS")] });
    const runtime = testRuntime(db, home, { rng });
    expect(await main([...PLAN_ARGS, "--count", "1"], runtime)).toBe(EXIT.OK);
    expect((await readPlan(home, "B0-10")).cardIds).toEqual(["SSSSSS"]);
    expect(runtime.io.text()).toContain("1 regenerated after collision");
  });

  it("derives real scrypt-v1 verifiers that verify, including a leading-zero PIN", async () => {
    const db = memoryOperatorDb();
    const runtime = { ...testRuntime(db, home, { rng: scriptedRandom({ ints: [42, 7] }) }), derive: undefined };
    expect(await main([...PLAN_ARGS, "--count", "2", "--concurrency", "2"], runtime)).toBe(EXIT.OK);
    const { inserts, material } = privateValues("B0-1");
    expect(inserts.map((card) => card.pin)).toEqual(["000042", "000007"]);
    const pepper = loadPepper(home);
    for (const card of material) {
      const pin = inserts.find((insert) => insert.cardId === card.cardId)?.pin ?? "";
      expect(await verifyPin(pin, card.salt, pepper, card.verifier)).toBe(true);
      expect(await verifyPin("42", card.salt, pepper, card.verifier)).toBe(false);
    }
    expect(Buffer.from(material[0]?.salt ?? []).equals(Buffer.from(material[1]?.salt ?? []))).toBe(false);
  }, 30_000);

  it("computes a deterministic manifest independent of generation order", async () => {
    const pepper = new Uint8Array(32).fill(1);
    const input = { batchId: "B0-3", sku: "VL-SC1", hwRevision: "1.0", count: 3, urlBase: "invalid" as const, pepper, pepperVersion: 1 };
    const ids = ["ZZZZZZ", "AAAAAA", "MMMMMM"];
    const make = (order: string[]) =>
      buildPlan(input, {
        rng: scriptedRandom({ bytes: order.map(idBytes) }),
        isTaken: async () => new Set(),
        concurrency: 2,
        derive: async () => new Uint8Array(32),
      });
    const a = await make(ids);
    const b = await make([...ids].reverse());
    expect(a.file.cardIds).toEqual(["AAAAAA", "MMMMMM", "ZZZZZZ"]);
    expect(a.file.manifestSha256).toBe(b.file.manifestSha256);
    const expected = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalManifest({ batchId: "B0-3", sku: "VL-SC1", hwRevision: "1.0", cardIds: ids }))),
    );
    expect(a.file.manifestSha256).toBe(bytesToHex(expected));
  });

  it("bounds concurrency", async () => {
    let active = 0;
    let peak = 0;
    await mapBounded(Array.from({ length: 20 }, (_, i) => i), 3, async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active--;
    });
    expect(peak).toBe(3);
  });

  it("refuses a plan whose card IDs or hash were edited", async () => {
    await planBatch(2);
    const file = path.join(batchDir(home, "B0-1"), PLAN_FILE);
    const plan = JSON.parse(readFileSync(file, "utf8"));
    plan.cardIds[0] = plan.cardIds[0] === "222222" ? "333333" : "222222";
    plan.cardIds.sort();
    writeFileSync(file, JSON.stringify(plan));
    const error = await readPlan(home, "B0-1").catch((e: unknown) => e);
    expect((error as OperatorError).exitCode).toBe(EXIT.REVIEW);
  });
});

describe("synthetic artifacts", () => {
  it("keeps PINs, salts and verifiers out of every plaintext artifact and the terminal", async () => {
    const { runtime } = await planBatch(20);
    const { inserts, material } = privateValues("B0-1");
    const dir = batchDir(home, "B0-1");
    const plaintext = [PLAN_FILE, manifestCsvName("B0-1"), "journal.jsonl"].map((name) => readFileSync(path.join(dir, name), "utf8")).join("\n");
    const sealedText = [IMPORT_MATERIAL_FILE, INSERTS_FILE].map((name) => readFileSync(path.join(dir, name), "utf8")).join("\n");
    const terminal = runtime.io.text();
    for (const { pin } of inserts) {
      // A PIN is six digits not adjacent to other digits; the files hold no other such run.
      expect(plaintext).not.toMatch(new RegExp(`(?<![0-9])${pin}(?![0-9])`));
      expect(terminal).not.toMatch(new RegExp(`(?<![0-9])${pin}(?![0-9])`));
    }
    for (const card of material) {
      for (const secret of [bytesToHex(card.salt), bytesToHex(card.verifier)]) {
        expect(plaintext).not.toContain(secret);
        expect(sealedText).not.toContain(secret);
        expect(terminal).not.toContain(secret);
      }
    }
    expect(plaintext).not.toContain('"pin"');
    expect(sealedText).not.toContain('"pin"');
  });

  it("marks the public manifest as synthetic with non-production test URLs", async () => {
    await planBatch(3, ["--url-base", "local"]);
    const csv = readFileSync(path.join(batchDir(home, "B0-1"), manifestCsvName("B0-1")), "utf8").trimEnd().split("\n");
    expect(csv[0]).toBe("purpose,batch_id,sku,hw_revision,card_id,nfc_url");
    expect(csv).toHaveLength(4);
    for (const row of csv.slice(1)) {
      expect(row).toMatch(/^SYNTHETIC,B0-1,VL-SC1,1\.0,([2-9A-HJ-NP-Z]{6}),http:\/\/localhost:8787\/t\/\1$/);
    }
    expect(csv.join("\n")).not.toContain("vagalab.vn");
    await planBatch(1);
    expect(readFileSync(path.join(batchDir(home, "B0-2"), manifestCsvName("B0-2")), "utf8")).toContain("https://synthetic.vagalab.invalid/t/");
  });

  it("writes private files with owner-only permissions where the platform supports it", async () => {
    await planBatch(1);
    const mode = statSync(path.join(batchDir(home, "B0-1"), INSERTS_FILE)).mode & 0o777;
    if (process.platform !== "win32") expect(mode).toBe(0o600);
  });

  it("seals with AES-256-GCM bound to batch and kind, failing closed on any change", () => {
    const key = new Uint8Array(32).fill(9);
    const plaintext = new TextEncoder().encode('{"cards":[{"cardId":"AAAAAA","pin":"000123"}]}');
    const envelope = seal(key, "B0-1", "activation-inserts", plaintext);
    expect(JSON.stringify(envelope)).not.toContain("000123");
    expect(Buffer.from(unseal(key, envelope, "B0-1", "activation-inserts")).toString()).toContain("000123");

    const flip = (b64: string) => {
      const bytes = Buffer.from(b64, "base64");
      bytes[0] = (bytes[0] ?? 0) ^ 1;
      return bytes.toString("base64");
    };
    const failures = [
      () => unseal(new Uint8Array(32).fill(8), envelope, "B0-1", "activation-inserts"),
      () => unseal(key, envelope, "B0-2", "activation-inserts"),
      () => unseal(key, envelope, "B0-1", "import-material"),
      () => unseal(key, { ...envelope, batchId: "B0-2" }, "B0-2", "activation-inserts"),
      () => unseal(key, { ...envelope, ciphertext: flip(envelope.ciphertext) }, "B0-1", "activation-inserts"),
      () => unseal(key, { ...envelope, tag: flip(envelope.tag) }, "B0-1", "activation-inserts"),
      () => unseal(key, { ...envelope, iv: flip(envelope.iv) }, "B0-1", "activation-inserts"),
      () => unseal(key, { ...envelope, purpose: "PRODUCTION" }, "B0-1", "activation-inserts"),
      () => unseal(key, null, "B0-1", "activation-inserts"),
    ];
    for (const attempt of failures) {
      expect(attempt).toThrow(OperatorError);
      try {
        attempt();
      } catch (error) {
        expect((error as Error).message).not.toContain("000123");
      }
    }
  });

  it("refuses to overwrite an existing artifact file", async () => {
    await planBatch(1);
    expect(() =>
      writeFileSync(path.join(batchDir(home, "B0-1"), INSERTS_FILE), "x", { flag: "wx" }),
    ).toThrow(/EEXIST/);
  });

  it("decrypts inserts only on request, outside the repository, printing no PIN", async () => {
    const { runtime } = await planBatch(3);
    const { inserts } = privateValues("B0-1"); // before reconcile removes the import material
    const target = path.join(path.dirname(home), "inserts.csv");
    // Only a batch the database has reconciled may have its inserts decrypted.
    expect(await main(["inserts", "--batch", "B0-1", "--decrypt-to", target], runtime)).toBe(EXIT.NOT_READY);
    expect(await main(["import", "--batch", "B0-1"], runtime)).toBe(EXIT.OK);
    expect(await main(["inserts", "--batch", "B0-1", "--decrypt-to", target], runtime)).toBe(EXIT.REVIEW);
    expect(await main(["reconcile", "--batch", "B0-1"], runtime)).toBe(EXIT.OK);
    expect(await main(["inserts", "--batch", "B0-1", "--decrypt-to", target], runtime)).toBe(EXIT.OK);
    const csv = readFileSync(target, "utf8");
    for (const { cardId, pin } of inserts) {
      expect(csv).toContain(`${cardId},${pin}`);
      expect(runtime.io.text()).not.toMatch(new RegExp(`(?<![0-9])${pin}(?![0-9])`));
    }
    expect(csv.split("\n")[0]).toContain("SYNTHETIC");
    expect(await main(["inserts", "--batch", "B0-1", "--decrypt-to", target], runtime)).toBe(EXIT.CONFLICT);
    expect(await main(["inserts", "--batch", "B0-1", "--decrypt-to", "tests/leak.csv"], runtime)).toBe(EXIT.REFUSED);
  });
});
