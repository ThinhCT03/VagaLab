import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { OperatorDb, Row, Statement } from "../../scripts/operator/db/port.ts";
import { type RandomSource, secureRandom } from "../../scripts/operator/generate.ts";
import { initHome } from "../../scripts/operator/home.ts";
import { memoryIo } from "../../scripts/operator/output.ts";
import { REPO_ROOT } from "../../scripts/operator/paths.ts";
import type { Deriver } from "../../scripts/operator/plan.ts";
import type { Runtime } from "../../scripts/operator/runtime.ts";
import { migratedDb, migrationFiles } from "./node-sqlite";

/**
 * Test support for the operator tooling: an in-memory SQLite database with every migration and a
 * d1_migrations record (as Wrangler leaves it), wrapped in the OperatorDb port, plus a runtime
 * with captured output. Synthetic data only.
 */
export type MemoryDb = OperatorDb & { raw: DatabaseSync };

export function memoryOperatorDb(): MemoryDb {
  const raw = migratedDb();
  raw.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TEXT)");
  for (const file of migrationFiles()) raw.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(file.name);
  const params = (values: readonly unknown[]) => values as SQLInputValue[];
  return {
    raw,
    label: "memory SQLite",
    async first(sql, ...values) {
      return (raw.prepare(sql).get(...params(values)) as Row | undefined) ?? null;
    },
    async all(sql, ...values) {
      return raw.prepare(sql).all(...params(values)) as Row[];
    },
    async batch(statements: readonly Statement[]) {
      raw.exec("BEGIN");
      try {
        for (const s of statements) raw.prepare(s.sql).run(...params(s.params));
        raw.exec("COMMIT");
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
    async close() {
      // The test keeps inspecting the database after each command.
    },
  };
}

/** Fast stand-in for scrypt-v1 so planning 100 cards stays quick. Test-only; never in the CLI. */
export const fastDerive: Deriver = async (pin, salt, pepper) =>
  new Uint8Array(createHmac("sha256", pepper).update(`test|${pin}|`).update(salt).digest());

export type TestRuntime = Runtime & { io: ReturnType<typeof memoryIo>; home: string };

export function testRuntime(db: OperatorDb, home: string, options: { rng?: RandomSource; derive?: Deriver } = {}): TestRuntime {
  return {
    io: memoryIo(),
    env: { VAGALAB_OPERATOR_HOME: home },
    cwd: REPO_ROOT,
    rng: options.rng ?? secureRandom,
    derive: options.derive ?? fastDerive,
    home,
    openDb: async () => db,
    initState: () => undefined,
  };
}

/** A fresh operator home under the OS temp folder, with keys. Remove with removeTemp(). */
export function tempHome(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "vagalab-operator-test-"));
  const home = path.join(dir, "home");
  initHome(home);
  return home;
}

export function removeTemp(home: string): void {
  rmSync(path.dirname(home), { recursive: true, force: true });
}

/** A RandomSource that replays fixed bytes and integers first, then falls back to secure random. */
export function scriptedRandom(script: { bytes?: Uint8Array[]; ints?: number[] }): RandomSource {
  const bytes = [...(script.bytes ?? [])];
  const ints = [...(script.ints ?? [])];
  return {
    bytes: (length) => {
      const next = bytes.shift();
      return next !== undefined ? next.slice(0, length) : secureRandom.bytes(length);
    },
    int: (max) => {
      const next = ints.shift();
      return next !== undefined ? next : secureRandom.int(max);
    },
  };
}

/** Bytes that encode a given card ID through generateCardId's 5-bit mapping. */
export function idBytes(cardId: string): Uint8Array {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Uint8Array.from([...cardId].map((c) => alphabet.indexOf(c)));
}
