import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";

// Synthetic values only. 32-byte verifier and 16-byte salt as zero-filled blobs.
const INSERT_UNCLAIMED = "INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES (?, zeroblob(32), zeroblob(16))";

describe("migration 0001 on local D1", () => {
  it("creates the reference tables", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cards','sessions','auth_limits') ORDER BY name",
    ).all<{ name: string }>();
    expect(results.map((row) => row.name)).toEqual(["auth_limits", "cards", "sessions"]);
  });

  it("accepts a synthetic UNCLAIMED card with defaults", async () => {
    await env.DB.prepare(INSERT_UNCLAIMED).bind("8X92AZ").run();
    const row = await env.DB.prepare("SELECT status, revision, auth_epoch, tap_count FROM cards WHERE card_id = ?")
      .bind("8X92AZ")
      .first();
    expect(row).toEqual({ status: "UNCLAIMED", revision: 1, auth_epoch: 1, tap_count: 0 });
  });

  it.each([
    ["lowercase ID", "8x92az"],
    ["excluded symbol O", "8X92AO"],
    ["short ID", "8X92A"],
  ])("rejects %s", async (_label, cardId) => {
    await expect(env.DB.prepare(INSERT_UNCLAIMED).bind(cardId).run()).rejects.toThrow(/CHECK constraint/);
  });

  it("rejects ACTIVE without consent and LOST without a phone", async () => {
    await expect(
      env.DB.prepare(
        "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url) VALUES ('22222A', zeroblob(32), zeroblob(16), 'ACTIVE', 'REDIRECT', 'https://example.org')",
      ).run(),
    ).rejects.toThrow(/CHECK constraint/);
    await expect(
      env.DB.prepare(
        "INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version) VALUES ('22222B', zeroblob(32), zeroblob(16), 'LOST', 'REDIRECT', 'https://example.org', 1, 'v1')",
      ).run(),
    ).rejects.toThrow(/CHECK constraint/);
  });

  it("enforces the sessions foreign key", async () => {
    await expect(
      env.DB.prepare("INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (zeroblob(32), 'ZZZZZZ', 1, 1)").run(),
    ).rejects.toThrow(/FOREIGN KEY/);
  });
});
