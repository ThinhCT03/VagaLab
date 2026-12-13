import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { CARD_EVENTS, EXPECTED_MATRIX, MATRIX_STARTS, runLifecycleMatrix, runSchemaCases } from "../support/schema-cases";
import { d1Runner } from "../support/sql-runner";

/**
 * The same schema cases and lifecycle matrix as tests/unit/schema.test.ts, on local D1 (Miniflare)
 * after the Vitest loader applied every migration. Proves the CHECK constraints and triggers
 * behave the same in workerd's D1 as in Node SQLite. Synthetic rows only.
 */
describe("schema on local D1", () => {
  it("creates the reference tables", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
    ).all<{ name: string }>();
    expect(results.map((row) => row.name)).toEqual([
      "auth_limits",
      "batches",
      "cards",
      "hardware_revisions",
      "operator_event_kinds",
      "operator_events",
      "sessions",
    ]);
  });

  it("passes every schema case", async () => {
    const outcomes = await runSchemaCases(d1Runner(env.DB));
    expect(outcomes.filter((outcome) => !outcome.pass)).toEqual([]);
    expect(outcomes.length).toBeGreaterThan(120);
  });

  it("applies exactly the documented lifecycle transitions, and a refused event records nothing", async () => {
    const cells = await runLifecycleMatrix(d1Runner(env.DB));
    expect(cells).toHaveLength(MATRIX_STARTS.length * CARD_EVENTS.length);
    for (const cell of cells) {
      const expected = EXPECTED_MATRIX[cell.start][cell.event];
      expect({ start: cell.start, event: cell.event, result: cell.result }).toEqual({ start: cell.start, event: cell.event, result: expected });
      expect(cell.eventsAdded).toBe(expected === null ? 0 : 1);
    }
  });

  it("refuses a session for an unknown card before the foreign key check", async () => {
    await expect(
      env.DB.prepare("INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (zeroblob(32), 'ZZZZZZ', 1, 1)").run(),
    ).rejects.toThrow(/require an issued card/);
  });
});
