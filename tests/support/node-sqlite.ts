import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SqlRunner } from "./sql-runner";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const MIGRATIONS_DIR = path.join(ROOT, "migrations");

/** Migration files in apply order, with their SQL. Same discovery rule as Wrangler. */
export function migrationFiles(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
    .sort()
    .map((name) => ({ name, sql: readFileSync(path.join(MIGRATIONS_DIR, name), "utf8") }));
}

/** The cumulative reference schema: the single sql block in docs/DATABASE.md. */
export function referenceSql(): string {
  const doc = readFileSync(path.join(ROOT, "docs/DATABASE.md"), "utf8");
  const blocks = [...doc.matchAll(/```sql\r?\n([\s\S]*?)```/g)];
  if (blocks.length !== 1 || !blocks[0]?.[1]) throw new Error("docs/DATABASE.md must hold exactly one sql block");
  return blocks[0][1];
}

export function openDb(...scripts: string[]): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const sql of scripts) db.exec(sql);
  return db;
}

export function migratedDb(count = Infinity): DatabaseSync {
  return openDb(...migrationFiles().slice(0, count).map((file) => file.sql));
}

export function nodeRunner(db: DatabaseSync): SqlRunner {
  return {
    engine: "node-sqlite",
    async run(sql, ...params) {
      db.prepare(sql).run(...params);
    },
    async get(sql, ...params) {
      return (db.prepare(sql).get(...params) as Record<string, unknown> | undefined) ?? null;
    },
    async all(sql, ...params) {
      return db.prepare(sql).all(...params) as Record<string, unknown>[];
    },
  };
}
