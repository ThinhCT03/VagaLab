import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { changePin } from "../../worker/db/cards";
import { readCredential } from "../../worker/db/credentials";
import { derivePinVerifier, decodeHexSecret } from "../../worker/crypto/pin-verifier";
import {
  call,
  cookieDigest,
  errorCode,
  expectClearedCookie,
  freshIp,
  login,
  loginCookie,
  type SeededCard,
  seedCards,
  sessionRows,
} from "./auth-helpers";

/**
 * POST /api/cards/{id}/change-pin (docs/API.md, docs/DATABASE.md "Write contract"): session for the
 * same card, current PIN under the shared limit, latest revision, new salt and scrypt-v1 verifier,
 * epoch bump that ends every session, cleared cookie. Synthetic cards only.
 */
let pool: SeededCard[] = [];
const next = () => {
  const card = pool.shift();
  if (!card) throw new Error("seed more cards");
  return card;
};

let fieldCard: SeededCard | undefined;
let fieldCookie: string | undefined;

beforeAll(async () => {
  pool = await seedCards([
    ...Array.from({ length: 12 }, (_, i) => ({ pin: `0${String(31000 + i)}`, lifecycle: "ISSUED" as const })),
    { pin: "550055", lifecycle: "SUSPENDED" as const },
  ]);
});

async function ownerRevision(cardId: string, cookie: string): Promise<number> {
  const response = await call(`/api/cards/${cardId}`, { cookie });
  expect(response.status).toBe(200);
  return ((await response.json()) as { revision: number }).revision;
}

function change(card: SeededCard, cookie: string, body: Record<string, unknown>, options: { origin?: string | null; ip?: string } = {}) {
  return call(`/api/cards/${card.cardId}/change-pin`, { body, cookie, ...options });
}

describe("change PIN", () => {
  it("changes the PIN, keeps leading zeroes, ends every session and clears the cookie", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const otherDevice = await loginCookie(card);
    const revision = await ownerRevision(card.cardId, cookie);
    const before = await env.DB.prepare("SELECT hex(pin_salt) AS salt, auth_epoch FROM cards WHERE card_id = ?1").bind(card.cardId).first<{ salt: string; auth_epoch: number }>();

    const response = await change(card, cookie, { revision, currentPin: card.pin, newPin: "000417" });
    expect(response.status).toBe(204);
    expectClearedCookie(response);
    expect(await response.text()).toBe("");

    const after = await env.DB.prepare("SELECT hex(pin_salt) AS salt, auth_epoch, revision, pin_scheme, pepper_version FROM cards WHERE card_id = ?1").bind(card.cardId).first<{ salt: string; auth_epoch: number; revision: number; pin_scheme: string; pepper_version: number }>();
    expect(after?.salt).not.toBe(before?.salt);
    expect(after).toMatchObject({ auth_epoch: (before?.auth_epoch ?? 0) + 1, revision: revision + 1, pin_scheme: "scrypt-v1", pepper_version: 1 });
    expect(await sessionRows(card.cardId)).toBe(0);
    for (const old of [cookie, otherDevice]) {
      expect((await call("/api/auth/session", { cookie: old })).status).toBe(401);
      expect((await call(`/api/cards/${card.cardId}`, { cookie: old })).status).toBe(401);
    }
    expect((await login(card.cardId, card.pin)).status).toBe(401);
    expect((await login(card.cardId, "000417")).status).toBe(200);
  });

  it("refuses a wrong current PIN with 401 INVALID_CREDENTIALS and keeps the session", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const revision = await ownerRevision(card.cardId, cookie);
    const response = await change(card, cookie, { revision, currentPin: "999999", newPin: "123123" });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: "INVALID_CREDENTIALS", field: "currentPin" } });
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect((await call("/api/auth/session", { cookie })).status).toBe(200);
    expect((await login(card.cardId, card.pin)).status).toBe(200);
  });

  it("refuses a stale revision with 409 and changes nothing", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const revision = await ownerRevision(card.cardId, cookie);
    const response = await change(card, cookie, { revision: revision + 5, currentPin: card.pin, newPin: "121212" });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "REVISION_CONFLICT", field: "revision" } });
    expect((await call("/api/auth/session", { cookie })).status).toBe(200);
    expect((await login(card.cardId, card.pin)).status).toBe(200);
  });

  it.each([
    ["the same new PIN", (pin: string) => ({ revision: 1, currentPin: pin, newPin: pin }), "newPin"],
    ["a numeric new PIN", (pin: string) => ({ revision: 1, currentPin: pin, newPin: 123456 }), "newPin"],
    ["a short new PIN", (pin: string) => ({ revision: 1, currentPin: pin, newPin: "12345" }), "newPin"],
    ["a malformed current PIN", () => ({ revision: 1, currentPin: "12 456", newPin: "123456" }), "currentPin"],
    ["a string revision", (pin: string) => ({ revision: "1", currentPin: pin, newPin: "123456" }), "revision"],
    ["a zero revision", (pin: string) => ({ revision: 0, currentPin: pin, newPin: "123456" }), "revision"],
  ])("rejects %s with 422 before any PIN check", async (_label, makeBody, field) => {
    // One dedicated card and one login: 422s are answered before the limiter, so they spend nothing.
    fieldCard ??= next();
    fieldCookie ??= await loginCookie(fieldCard);
    const card = fieldCard;
    const cookie = fieldCookie;
    const response = await change(card, cookie, makeBody(card.pin));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: "INVALID_FIELD", field } });
  });

  it("requires a session for the same card and the exact Origin", async () => {
    const card = next();
    const other = next();
    const cookie = await loginCookie(card);
    const body = { revision: 1, currentPin: card.pin, newPin: "333444" };
    expect((await call(`/api/cards/${card.cardId}/change-pin`, { body })).status).toBe(401);
    // The session's card is never changed through another card's path.
    const cross = await call(`/api/cards/${other.cardId}/change-pin`, { body: { ...body, currentPin: other.pin }, cookie });
    expect(cross.status).toBe(404);
    expect(await errorCode(cross)).toBe("NOT_FOUND");
    for (const origin of [null, "null", "https://evil.example"]) {
      const response = await change(card, cookie, body, { origin });
      expect(response.status).toBe(403);
    }
    expect((await call(`/api/cards/${card.cardId}/change-pin`, { method: "GET", cookie })).status).toBe(405);
    expect((await call(`/api/cards/${card.cardId}/change-pin`, { method: "POST", cookie, contentType: "text/plain", rawBody: JSON.stringify(body) })).status).toBe(415);
    expect((await call(`/api/cards/${card.cardId}/change-pin`, { method: "POST", cookie, contentType: "application/json", rawBody: '{"revision":1,"currentPin":"1","currentPin":"2","newPin":"3"}' })).status).toBe(400);
    // Nothing changed.
    expect((await login(card.cardId, card.pin)).status).toBe(200);
    expect((await login(other.cardId, other.pin)).status).toBe(200);
  });

  it("lets exactly one of two concurrent changes win; the loser changes nothing", async () => {
    const card = next();
    const first = await loginCookie(card);
    const second = await loginCookie(card);
    const revision = await ownerRevision(card.cardId, first);
    const [a, b] = await Promise.all([
      change(card, first, { revision, currentPin: card.pin, newPin: "818181" }),
      change(card, second, { revision, currentPin: card.pin, newPin: "929292" }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(204);
    expect([401, 409]).toContain(statuses[1]);
    const winner = a.status === 204 ? "818181" : "929292";
    // Five checks so far (two logins, two changes, this one). One verifier is stored, so the
    // winner's PIN working proves the loser's PIN was not written.
    expect((await login(card.cardId, winner)).status).toBe(200);
  });

  it("never lets a PIN checked against an older credential authorize the write", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const pepper = decodeHexSecret(env.PIN_PEPPER_V1) as Uint8Array;
    // The check happened against this credential ...
    const checked = await readCredential(env.DB, card.cardId);
    if (!checked) throw new Error("credential missing");
    // ... then another device changed the PIN (epoch and revision moved on) ...
    const other = await loginCookie(card);
    const changed = await change(card, other, { revision: checked.revision, currentPin: card.pin, newPin: "464646" });
    expect(changed.status).toBe(204);
    // ... so the stale check cannot write, even with a still-plausible session digest.
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const result = await changePin(
      env.DB,
      { tokenHash: await cookieDigest(cookie), cardId: card.cardId, now: Math.floor(Date.now() / 1000) },
      { revision: checked.revision, authEpoch: checked.authEpoch },
      { pinHash: await derivePinVerifier("575757", salt, pepper), pinSalt: salt, pinScheme: "scrypt-v1", pepperVersion: 1 },
    );
    expect(result).toEqual({ ok: false, error: "SESSION_REQUIRED" });
    expect((await login(card.cardId, "464646")).status).toBe(200);
  });

  it("allows a suspended card to change its PIN; suspension stays", async () => {
    const card = pool.find((c) => c.lifecycle === "SUSPENDED") as SeededCard;
    const cookie = await loginCookie(card);
    const revision = await ownerRevision(card.cardId, cookie);
    const response = await change(card, cookie, { revision, currentPin: card.pin, newPin: "660066" });
    expect(response.status).toBe(204);
    const state = await env.DB.prepare("SELECT suspended FROM cards WHERE card_id = ?1").bind(card.cardId).first<{ suspended: number }>();
    expect(state?.suspended).toBe(1);
  });

  it("shares the five-check budget with login and limits before checking the PIN", async () => {
    const card = next();
    const ip = freshIp();
    const cookie = await loginCookie(card, ip); // 1
    const revision = await ownerRevision(card.cardId, cookie);
    for (let i = 0; i < 4; i++) {
      // 2..5: wrong current PINs
      expect((await change(card, cookie, { revision, currentPin: "999999", newPin: "135135" }, { ip })).status).toBe(401);
    }
    const blocked = await change(card, cookie, { revision, currentPin: card.pin, newPin: "135135" }, { ip });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await login(card.cardId, card.pin)).status).toBe(429);
    // The PIN did not change.
    await env.DB.prepare("UPDATE auth_limits SET expires_at = ?1").bind(Math.floor(Date.now() / 1000)).run();
    expect((await login(card.cardId, card.pin)).status).toBe(200);
  });
});
