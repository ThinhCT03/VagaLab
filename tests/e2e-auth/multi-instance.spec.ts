import { expect, test } from "@playwright/test";
import { fixture, randomSource } from "./fixture";

/**
 * Two `wrangler dev` processes on one local D1 file (8789 and 8790) take PIN checks for the same
 * card concurrently. The limiter must never allow more than 5. Runs in its own project after the
 * browser projects, so no other test writes meanwhile.
 *
 * Local SQLite can answer SQLITE_BUSY when two processes write at the same moment; the Worker then
 * fails closed with 503. That is a property of this two-process local setup (production D1 has a
 * single writer), so 503 is accepted here, but never a sixth allowed check.
 */
test("two preview instances on one database never exceed the per-card limit", async ({ playwright }) => {
  const card = fixture.shared.multi;
  const contexts = await Promise.all([fixture.origin, fixture.secondOrigin].map((baseURL) => playwright.request.newContext({ baseURL })));
  const wrong = card.pin === "111111" ? "111112" : "111111";
  const statuses = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      (contexts[i % 2] as (typeof contexts)[number])
        .post("/api/auth/verify-pin", {
          // Both instances share one APP_ORIGIN; each request gets its own source address.
          headers: { Origin: fixture.origin, "CF-Connecting-IP": randomSource() },
          data: { cardId: card.cardId, pin: wrong },
        })
        .then((response) => response.status()),
    ),
  );
  const count = (status: number) => statuses.filter((s) => s === status).length;
  test.info().annotations.push({ type: "statuses", description: `401×${count(401)} 429×${count(429)} 503×${count(503)}` });
  expect(statuses.every((s) => s === 401 || s === 429 || s === 503)).toBe(true);
  expect(count(401)).toBeLessThanOrEqual(5);
  if (count(503) === 0) expect(count(401)).toBe(5);
  expect(count(429)).toBeGreaterThanOrEqual(12 - 5 - count(503));
  // With five checks used, the card is locked for this window on both instances, right PIN included.
  for (const context of count(401) === 5 ? contexts : []) {
    const response = await context.post("/api/auth/verify-pin", {
      headers: { Origin: fixture.origin, "CF-Connecting-IP": randomSource() },
      data: { cardId: card.cardId, pin: card.pin },
    });
    expect([429, 503]).toContain(response.status());
    expect(response.status()).not.toBe(200);
  }
  await Promise.all(contexts.map((c) => c.dispose()));
});
