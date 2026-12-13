import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

/**
 * The Vitest D1 migration loader (readD1Migrations + applyD1Migrations) against migration 0002's
 * precondition, on MIGRATION_DB, a scratch database that test setup never migrates. Every
 * scenario runs in one test, cleaning up its synthetic rows, so the result does not depend on
 * whether storage is isolated per test or per file.
 */
const SEEDS: Record<string, string[]> = {
  UNCLAIMED: ["INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES ('7A7A7A', zeroblob(32), zeroblob(16))"],
  ACTIVE: [
    "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')",
  ],
  LOST: [
    "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version, lost_phone) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'LOST', 'REDIRECT', 'https://example.com/', 1767225600, 'v1', '+84900000000')",
  ],
  SESSION: [
    "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) VALUES ('7A7A7A', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')",
    "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (zeroblob(32), '7A7A7A', 1, 4102444800)",
  ],
};

async function schema(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT type || ':' || name AS object FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY 1")
    .all<{ object: string }>();
  return results.map((row) => row.object);
}

async function applied(db: D1Database): Promise<string[]> {
  const { results } = await db.prepare("SELECT name FROM d1_migrations ORDER BY id").all<{ name: string }>();
  return results.map((row) => row.name);
}

describe("migrations through the Vitest D1 loader", () => {
  it("loads every migration with its multi-statement trigger bodies intact", async () => {
    expect(await applied(env.DB)).toEqual(env.TEST_MIGRATIONS.map((m) => m.name));
    const triggers = await env.DB.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type = 'trigger'").first<{ n: number }>();
    const expected = env.TEST_MIGRATIONS.flatMap((m) => m.queries).filter((q) => /^\s*(?:--[^\n]*\n\s*)*CREATE TRIGGER /.test(q)).length;
    expect(expected).toBe(31);
    expect(triggers?.n).toBe(expected);
    // A trigger with two body statements survived splitting: retirement removed a session.
    const body = await env.DB.prepare("SELECT sql FROM sqlite_schema WHERE name = 'events_apply_card'").first<{ sql: string }>();
    expect(body?.sql).toMatch(/UPDATE cards SET[\s\S]*DELETE FROM sessions[\s\S]*END$/);
  });

  it("refuses 0002 on any existing card or session, keeps data and records nothing; applies when empty", async () => {
    const db = env.MIGRATION_DB;
    const [first, ...later] = env.TEST_MIGRATIONS;
    if (!first) throw new Error("no migrations");
    await applyD1Migrations(db, [first]);
    const baseline = await schema(db);

    for (const [label, statements] of Object.entries(SEEDS)) {
      for (const sql of statements) await db.prepare(sql).run();
      await expect(applyD1Migrations(db, env.TEST_MIGRATIONS), label).rejects.toThrow(/malformed JSON/);
      expect(await schema(db), label).toEqual(baseline);
      expect(await applied(db), label).toEqual([first.name]);
      const kept = await db.prepare("SELECT (SELECT count(*) FROM cards) AS cards, (SELECT count(*) FROM sessions) AS sessions").first();
      expect(kept, label).toEqual({ cards: 1, sessions: statements.length - 1 });
      // Synthetic cleanup on the 0001 schema, which has no permanence triggers yet.
      await db.batch([db.prepare("DELETE FROM sessions"), db.prepare("DELETE FROM cards")]);
    }

    await applyD1Migrations(db, env.TEST_MIGRATIONS);
    expect(await applied(db)).toEqual([first.name, ...later.map((m) => m.name)]);
  });

  it("rolls back a migration that fails after its first statements", async () => {
    const db = env.MIGRATION_DB;
    await applyD1Migrations(db, env.TEST_MIGRATIONS); // no-op when the previous test already did it
    const before = await schema(db);
    const failing = { name: "9999_synthetic_late_failure.sql", queries: ["CREATE TABLE synthetic_probe (x INTEGER)", "SELECT json('synthetic late failure')"] };
    await expect(applyD1Migrations(db, [...env.TEST_MIGRATIONS, failing])).rejects.toThrow(/malformed JSON/);
    expect(await schema(db)).toEqual(before);
    expect(await applied(db)).not.toContain(failing.name);
  });
});
