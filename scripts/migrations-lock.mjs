// Record checksums of applied migrations in migrations.lock.json (kept outside migrations/ so
// Wrangler and the Vitest D1 loader never see it).
//
//   node scripts/migrations-lock.mjs          check every migration against the lock (exit 1 on drift)
//   node scripts/migrations-lock.mjs --add    also record migrations that have no entry yet
//
// An entry is never rewritten: a changed applied migration is drift, not an update. Write a new
// migration instead. The checksum is SHA-256 (hex) of the file's UTF-8 bytes after removing a
// leading byte order mark and turning CRLF and lone CR into LF, so a Windows and a Linux checkout
// agree while any other change, comments included, is detected.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;

export function normalizeMigration(text) {
  return text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

export function migrationChecksum(text) {
  return createHash("sha256").update(normalizeMigration(text), "utf8").digest("hex");
}

export function readMigrations(dir) {
  return readdirSync(dir)
    .filter((name) => MIGRATION_FILE.test(name))
    .sort()
    .map((name) => ({ name, sha256: migrationChecksum(readFileSync(join(dir, name), "utf8")) }));
}

function main() {
  const root = resolve(import.meta.dirname, "..");
  const lockPath = join(root, "migrations.lock.json");
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  const recorded = new Map(lock.migrations.map((entry) => [entry.name, entry.sha256]));
  const problems = [];
  let added = 0;
  for (const { name, sha256 } of readMigrations(join(root, "migrations"))) {
    const expected = recorded.get(name);
    if (expected === undefined) {
      if (process.argv.includes("--add")) {
        lock.migrations.push({ name, sha256 });
        added += 1;
      } else {
        problems.push(`${name} has no checksum: run with --add once it is final`);
      }
    } else if (expected !== sha256) {
      problems.push(`${name} changed after it was recorded: add a new migration instead`);
    }
    recorded.delete(name);
  }
  for (const name of recorded.keys()) problems.push(`${name} is recorded but missing`);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  if (added > 0) writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(added > 0 ? `Recorded ${added} migration checksum(s).` : "Migration checksums match.");
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main();
