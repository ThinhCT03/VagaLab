import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { migrationChecksum, normalizeMigration, readMigrations } from "../../scripts/migrations-lock.mjs";
import { MIGRATIONS_DIR, ROOT } from "../support/node-sqlite";

type Lock = { normalization: string; migrations: { name: string; sha256: string }[] };
const lock = JSON.parse(readFileSync(path.join(ROOT, "migrations.lock.json"), "utf8")) as Lock;

describe("migrations.lock.json", () => {
  it("records every migration, in order, and nothing else", () => {
    expect(lock.migrations.map((entry) => entry.name)).toEqual(readMigrations(MIGRATIONS_DIR).map((file) => file.name));
  });

  it("matches every migration: an applied migration is never edited", () => {
    expect(readMigrations(MIGRATIONS_DIR)).toEqual(lock.migrations);
  });

  it("lives outside migrations/ so Wrangler and the Vitest loader never read it", () => {
    expect(path.dirname(path.join(ROOT, "migrations.lock.json"))).not.toBe(MIGRATIONS_DIR);
  });
});

describe("checksum normalization", () => {
  const sql = "-- comment\nCREATE TABLE t (x INTEGER);\n";

  it("treats LF, CRLF, lone CR and a leading BOM as the same file", () => {
    const expected = migrationChecksum(sql);
    expect(migrationChecksum(sql.replace(/\n/g, "\r\n"))).toBe(expected);
    expect(migrationChecksum(sql.replace(/\n/g, "\r"))).toBe(expected);
    expect(migrationChecksum(`﻿${sql}`)).toBe(expected);
    expect(normalizeMigration("a\r\nb\rc\n")).toBe("a\nb\nc\n");
  });

  it("detects any other change, including comments and trailing whitespace", () => {
    const expected = migrationChecksum(sql);
    for (const changed of [
      sql.replace("comment", "Comment"),
      sql.replace("INTEGER", "TEXT"),
      `${sql}\n`,
      sql.replace(";", " ;"),
      sql.replace("\n", " \n"),
    ]) {
      expect(migrationChecksum(changed)).not.toBe(expected);
    }
  });
});
