import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { OWNER_CARD_DTO_KEYS } from "../../shared/dto";
import worker from "../../worker/index";
import { purgeExpired } from "../../worker/scheduled/purge";
import {
  call,
  cookieDigest,
  errorCode,
  expectClearedCookie,
  expectPrivate,
  freshIp,
  login,
  loginCookie,
  ORIGIN,
  type SeededCard,
  seedCards,
  sessionCookieFrom,
  sessionRows,
  testContext,
} from "./auth-helpers";

/**
 * Slice 4 owner authentication in workerd against local D1: verify-pin, session, logout, the
 * owner read, Origin and request validation, rate limiting and failure handling. Synthetic cards
 * with known PINs; every source address is from a documentation range.
 */
let cards: Record<"main" | "zero" | "suspended" | "provisioned" | "quarantined" | "retired" | "other" | "limit" | "race", SeededCard>;
/** One fresh ISSUED card per session test: each card allows only five PIN checks per window. */
let sessionCards: SeededCard[] = [];
const nextSessionCard = () => {
  const card = sessionCards.shift();
  if (!card) throw new Error("seed more session cards");
  return card;
};

beforeAll(async () => {
  const seeded = await seedCards([
    { pin: "482915", lifecycle: "ISSUED" },
    { pin: "004217", lifecycle: "ISSUED" },
    { pin: "551200", lifecycle: "SUSPENDED" },
    { pin: "123987", lifecycle: "PROVISIONED" },
    { pin: "777001", lifecycle: "QUARANTINED" },
    { pin: "909090", lifecycle: "RETIRED" },
    { pin: "246810", lifecycle: "ISSUED" },
    { pin: "135790", lifecycle: "ISSUED" },
    { pin: "314159", lifecycle: "ISSUED" },
  ]);
  const [main, zero, suspended, provisioned, quarantined, retired, other, limit, race] = seeded as SeededCard[] & { length: 9 };
  cards = { main, zero, suspended, provisioned, quarantined, retired, other, limit, race } as typeof cards;
  sessionCards = await seedCards(Array.from({ length: 8 }, (_, i) => ({ pin: `6${String(i).padStart(5, "0")}`, lifecycle: "ISSUED" as const })));
});

afterEach(() => vi.restoreAllMocks());

const now = () => Math.floor(Date.now() / 1000);

describe("POST /api/auth/verify-pin", () => {
  it("signs in an ISSUED card and sets the __Host- session cookie", async () => {
    const response = await login(cards.main.cardId, cards.main.pin);
    expect(response.status).toBe(200);
    expectPrivate(response);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["cardId", "expiresAt"]);
    expect(body.cardId).toBe(cards.main.cardId);
    expect(Math.abs((body.expiresAt as number) - (now() + 7200))).toBeLessThanOrEqual(2);
    const setCookie = response.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toMatch(/^__Host-vagalab_session=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=7200$/);
    expect(setCookie).not.toMatch(/Domain=/i);
    // D1 holds only the digest of the token.
    const cookie = sessionCookieFrom(response);
    const stored = await env.DB.prepare("SELECT token_hash, expires_at FROM sessions WHERE card_id = ?1").bind(cards.main.cardId).all<{ token_hash: number[]; expires_at: number }>();
    expect(stored.results).toHaveLength(1);
    expect(Uint8Array.from(stored.results[0]?.token_hash ?? [])).toEqual(await cookieDigest(cookie));
    expect(stored.results[0]?.expires_at).toBe(body.expiresAt);
  });

  it("keeps PIN leading zeroes and normalizes a lowercase card ID", async () => {
    const response = await login(` ${cards.zero.cardId.toLowerCase()} `, "004217");
    expect(response.status).toBe(200);
    expect(((await response.json()) as { cardId: string }).cardId).toBe(cards.zero.cardId);
  });

  it("answers unknown, unissued, retired and wrong-PIN logins identically", async () => {
    const attempts = [
      ["2Z2Z2Z", "482915"], // valid format, never issued
      [cards.main.cardId, "000000"], // wrong PIN
      [cards.provisioned.cardId, cards.provisioned.pin],
      [cards.quarantined.cardId, cards.quarantined.pin],
      [cards.retired.cardId, cards.retired.pin],
    ] as const;
    const seen = new Set<string>();
    for (const [cardId, pin] of attempts) {
      const response = await login(cardId, pin);
      expect(response.status).toBe(401);
      expect(response.headers.get("Set-Cookie")).toBeNull();
      const headers = [...response.headers.keys()].sort().join(",");
      seen.add(`${response.status}|${headers}|${await response.text()}`);
    }
    expect(seen.size).toBe(1);
    expect([...seen][0]).toContain('{"error":{"code":"INVALID_CREDENTIALS"}}');
  });

  it("allows a suspended ISSUED card to sign in (docs/SPEC.md state model)", async () => {
    const response = await login(cards.suspended.cardId, cards.suspended.pin);
    expect(response.status).toBe(200);
    const cookie = sessionCookieFrom(response);
    const card = await call(`/api/cards/${cards.suspended.cardId}`, { cookie });
    expect(card.status).toBe(200);
    expect(((await card.json()) as { suspended: boolean }).suspended).toBe(true);
  });

  it.each([
    ["a numeric PIN", { cardId: "2Z2Z2Y", pin: 4217 }, "pin"],
    ["a five-digit PIN", { cardId: "2Z2Z2Y", pin: "04217" }, "pin"],
    ["a PIN with spaces", { cardId: "2Z2Z2Y", pin: " 04217" }, "pin"],
    ["full-width digits", { cardId: "2Z2Z2Y", pin: "０１２３４５" }, "pin"],
    ["an ID with a forbidden symbol", { cardId: "2O2Z2Y", pin: "123456" }, "cardId"],
    ["an ID of the wrong length", { cardId: "2Z2Z2", pin: "123456" }, "cardId"],
    ["a numeric ID", { cardId: 123456, pin: "123456" }, "cardId"],
  ])("rejects %s with 422 INVALID_FIELD before any limiter or KDF work", async (_label, body, field) => {
    const count = async () => (await env.DB.prepare("SELECT count(*) AS n, coalesce(sum(attempts), 0) AS a FROM auth_limits").first<{ n: number; a: number }>()) ?? null;
    const before = await count();
    const response = await call("/api/auth/verify-pin", { body, ip: freshIp() });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: "INVALID_FIELD", field } });
    // A malformed request reserves no attempt and creates no bucket.
    expect(await count()).toEqual(before);
  });

  it.each([
    ["missing", null],
    ["null", "null"],
    ["another site", "https://evil.example"],
    ["the same host on another port", "http://localhost:8788"],
    ["the HTTPS variant", "https://localhost:8787"],
  ])("rejects a %s Origin with 403 ORIGIN_REJECTED", async (_label, origin) => {
    const response = await call("/api/auth/verify-pin", { body: { cardId: cards.main.cardId, pin: cards.main.pin }, origin });
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("ORIGIN_REJECTED");
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });

  it.each([
    ["text/plain", { contentType: "text/plain", rawBody: '{"cardId":"2Z2Z2Y","pin":"123456"}' }, 415, "UNSUPPORTED_MEDIA"],
    ["form encoding", { contentType: "application/x-www-form-urlencoded", rawBody: "cardId=2Z2Z2Y&pin=123456" }, 415, "UNSUPPORTED_MEDIA"],
    ["a non-UTF-8 charset", { contentType: "application/json; charset=latin1", rawBody: '{"cardId":"2Z2Z2Y","pin":"123456"}' }, 415, "UNSUPPORTED_MEDIA"],
    ["no content type", { rawBody: '{"cardId":"2Z2Z2Y","pin":"123456"}' }, 415, "UNSUPPORTED_MEDIA"],
    ["malformed JSON", { contentType: "application/json", rawBody: '{"cardId":"2Z2Z2Y",' }, 400, "INVALID_REQUEST"],
    ["a JSON array", { contentType: "application/json", rawBody: '["2Z2Z2Y","123456"]' }, 400, "INVALID_REQUEST"],
    ["a duplicate key", { contentType: "application/json", rawBody: '{"cardId":"2Z2Z2Y","pin":"000000","pin":"123456"}' }, 400, "INVALID_REQUEST"],
    ["an escaped duplicate key", { contentType: "application/json", rawBody: '{"cardId":"2Z2Z2Y","pin":"1","\\u0070in":"123456"}' }, 400, "INVALID_REQUEST"],
    ["an unknown field", { contentType: "application/json", rawBody: '{"cardId":"2Z2Z2Y","pin":"123456","remember":true}' }, 400, "INVALID_REQUEST"],
    ["a missing field", { contentType: "application/json", rawBody: '{"cardId":"2Z2Z2Y"}' }, 400, "INVALID_REQUEST"],
    ["invalid UTF-8", { contentType: "application/json", rawBody: new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x7d]) }, 400, "INVALID_REQUEST"],
    ["a 16 KiB + 1 body", { contentType: "application/json", rawBody: `{"cardId":"2Z2Z2Y","pin":"${"1".repeat(16 * 1024)}"}` }, 413, "TOO_LARGE"],
  ])("rejects %s", async (_label, options, status, code) => {
    const response = await call("/api/auth/verify-pin", { method: "POST", ...options });
    expect(response.status).toBe(status);
    expect(await errorCode(response)).toBe(code);
  });

  it("rejects an oversized body announced by Content-Length without reading it", async () => {
    const response = await call("/api/auth/verify-pin", {
      method: "POST",
      contentType: "application/json",
      rawBody: "{}",
      headers: { "Content-Length": String(16 * 1024 + 1) },
    });
    expect([400, 413]).toContain(response.status);
  });

  it.each([["GET"], ["PUT"], ["DELETE"], ["PATCH"]])("answers %s with 405 and Allow: POST", async (method) => {
    const response = await call("/api/auth/verify-pin", { method });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });

  it("replaces the browser's previous session on a new login (no fixation)", async () => {
    const first = await loginCookie(cards.other);
    const second = await login(cards.other.cardId, cards.other.pin, { cookie: first });
    expect(second.status).toBe(200);
    const next = sessionCookieFrom(second);
    expect(next).not.toBe(first);
    expect((await call("/api/auth/session", { cookie: first })).status).toBe(401);
    expect((await call("/api/auth/session", { cookie: next })).status).toBe(200);
    // A token the attacker planted in the cookie is never promoted to a session.
    const planted = "__Host-vagalab_session=" + "A".repeat(43);
    const fresh = await login(cards.other.cardId, cards.other.pin, { cookie: planted });
    expect(sessionCookieFrom(fresh)).not.toBe(planted);
  });
});

describe("GET /api/auth/session and POST /api/auth/logout", () => {
  it("restores a live session without extending it", async () => {
    const card = nextSessionCard();
    const cookie = await loginCookie(card);
    const digest = await cookieDigest(cookie);
    const before = await env.DB.prepare("SELECT expires_at FROM sessions WHERE token_hash = ?1").bind(digest.buffer).first<{ expires_at: number }>();
    const response = await call("/api/auth/session", { cookie });
    expect(response.status).toBe(200);
    expectPrivate(response);
    expect(await response.json()).toEqual({ cardId: card.cardId, expiresAt: before?.expires_at });
    expect(response.headers.get("Set-Cookie")).toBeNull();
    const after = await env.DB.prepare("SELECT expires_at FROM sessions WHERE token_hash = ?1").bind(digest.buffer).first<{ expires_at: number }>();
    expect(after?.expires_at).toBe(before?.expires_at);
    const head = await call("/api/auth/session", { method: "HEAD", cookie });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });

  it("answers 401 without a cookie and clears an expired or unknown cookie", async () => {
    const none = await call("/api/auth/session");
    expect(none.status).toBe(401);
    expect(await errorCode(none)).toBe("SESSION_REQUIRED");
    expect(none.headers.get("Set-Cookie")).toBeNull();

    const card = nextSessionCard();
    const cookie = await loginCookie(card);
    await env.DB.prepare("UPDATE sessions SET expires_at = ?1 WHERE token_hash = ?2").bind(now() - 1, (await cookieDigest(cookie)).buffer).run();
    const expired = await call("/api/auth/session", { cookie });
    expect(expired.status).toBe(401);
    expectClearedCookie(expired);
    expect((await call(`/api/cards/${card.cardId}`, { cookie })).status).toBe(401);

    for (const value of ["garbage", "A".repeat(43), "B".repeat(44), ""]) {
      const response = await call("/api/auth/session", { cookie: `__Host-vagalab_session=${value}` });
      expect(response.status).toBe(401);
      expectClearedCookie(response);
    }
  });

  it("ignores a duplicated session cookie name instead of choosing one", async () => {
    const cookie = await loginCookie(nextSessionCard());
    const response = await call("/api/auth/session", { cookie: `${cookie}; ${cookie}` });
    expect(response.status).toBe(401);
  });

  it("logs out idempotently, revokes the exact session and clears the cookie", async () => {
    const card = nextSessionCard();
    const cookie = await loginCookie(card);
    const other = await loginCookie(card);
    const out = await call("/api/auth/logout", { method: "POST", cookie });
    expect(out.status).toBe(204);
    expectPrivate(out);
    expectClearedCookie(out);
    expect(await out.text()).toBe("");
    expect((await call("/api/auth/session", { cookie })).status).toBe(401);
    // Only the presented session ends; another device stays signed in.
    expect((await call("/api/auth/session", { cookie: other })).status).toBe(200);
    for (let i = 0; i < 2; i++) {
      const again = await call("/api/auth/logout", { method: "POST", cookie });
      expect(again.status).toBe(204);
      expectClearedCookie(again);
    }
    const anonymous = await call("/api/auth/logout", { method: "POST" });
    expect(anonymous.status).toBe(204);
  });

  it("requires the exact Origin and an empty body for logout", async () => {
    const cookie = await loginCookie(nextSessionCard());
    for (const origin of [null, "null", "https://evil.example"]) {
      const response = await call("/api/auth/logout", { method: "POST", cookie, origin });
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("ORIGIN_REJECTED");
    }
    const withBody = await call("/api/auth/logout", { method: "POST", cookie, contentType: "application/json", rawBody: '{"all":true}' });
    expect(withBody.status).toBe(400);
    expect((await call("/api/auth/session", { cookie })).status).toBe(200);
    expect((await call("/api/auth/logout", { method: "GET", cookie })).status).toBe(405);
    expect((await call("/api/auth/session", { method: "POST", cookie })).status).toBe(405);
  });
});

describe("GET /api/cards/{id}", () => {
  it("returns only the owner DTO of the session's own card", async () => {
    const cookie = await loginCookie(cards.main);
    const response = await call(`/api/cards/${cards.main.cardId}`, { cookie });
    expect(response.status).toBe(200);
    expectPrivate(response);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual([...OWNER_CARD_DTO_KEYS]);
    expect(body).toMatchObject({ cardId: cards.main.cardId, status: "UNCLAIMED", suspended: false, revision: 1 });
  });

  it("answers 404 for another card, valid or not, and 401 without a session", async () => {
    const cookie = await loginCookie(cards.main);
    const lower = cards.main.cardId.toLowerCase();
    for (const id of [cards.other.cardId, cards.retired.cardId, "2Z2Z2Z", ...(lower === cards.main.cardId ? [] : [lower]), "nope"]) {
      const response = await call(`/api/cards/${id}`, { cookie });
      expect(response.status, id).toBe(404);
      expect(await errorCode(response)).toBe("NOT_FOUND");
    }
    expect((await call(`/api/cards/${cards.main.cardId}`)).status).toBe(401);
    expect((await call(`/api/cards/${cards.main.cardId}`, { method: "DELETE", cookie })).status).toBe(405);
    expect((await call(`/api/cards/${cards.main.cardId}/other`, { method: "POST", cookie })).status).toBe(404);
  });
});

describe("PIN-check rate limits", () => {
  it("allows five checks per card per window, then 429 with Retry-After even for the right PIN", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await login(cards.limit.cardId, "000000")).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    const blocked = await login(cards.limit.cardId, cards.limit.pin);
    expect(blocked.status).toBe(429);
    expect(await errorCode(blocked)).toBe("RATE_LIMITED");
    const retryAfter = Number(blocked.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(890);
    expect(retryAfter).toBeLessThanOrEqual(900);
    expect(blocked.headers.get("Set-Cookie")).toBeNull();
  });

  it("starts a new window once the bucket has expired", async () => {
    // cards.limit is exhausted by the previous test: expire every bucket, as time passing would.
    await env.DB.prepare("UPDATE auth_limits SET expires_at = ?1").bind(now()).run();
    const response = await login(cards.limit.cardId, cards.limit.pin);
    expect(response.status).toBe(200);
  });

  it("throttles one source address at 20 checks, unknown IDs included", async () => {
    const ip = freshIp();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const id = `3${"ABCDEFGHJKLMNPQRSTUVWXYZ"[i]}3A3A`;
      statuses.push((await login(id, "123456", { ip })).status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 401)).toBe(true);
    expect(statuses[20]).toBe(429);
    // Another address is unaffected, and so is public resolution.
    expect((await login("3Z3Z3Z", "123456")).status).toBe(401);
    // Public resolution is independent of the PIN limits: the exhausted source still resolves.
    expect((await call(`/t/${cards.main.cardId}`, { ip })).status).toBe(302);
  });

  it("holds under concurrent requests: exactly five checks run for one card", async () => {
    const responses = await Promise.all(Array.from({ length: 12 }, () => login(cards.race.cardId, "000000")));
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(7);
  });

  it("stores no raw card ID or address, only 32-byte keyed digests", async () => {
    const rows = await env.DB.prepare("SELECT bucket, attempts, expires_at FROM auth_limits").all<{ bucket: number[] }>();
    expect(rows.results.length).toBeGreaterThan(0);
    for (const row of rows.results) {
      expect(row.bucket).toHaveLength(32);
      const text = String.fromCharCode(...row.bucket);
      expect(text).not.toContain(cards.limit.cardId);
      expect(text).not.toContain("198.51");
    }
  });
});

describe("failure handling", () => {
  const request = (path: string, init: RequestInit = {}) =>
    new Request(`${ORIGIN}${path}`, init) as unknown as Request<unknown, IncomingRequestCfProperties>;
  const loginInit = (): RequestInit => ({
    method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", "CF-Connecting-IP": freshIp() },
    body: JSON.stringify({ cardId: cards.main.cardId, pin: cards.main.pin }),
  });

  it.each([
    ["no pepper", { PIN_PEPPER_V1: undefined }],
    ["a short pepper", { PIN_PEPPER_V1: "ab".repeat(8) }],
    ["no limiter key", { RATE_LIMIT_KEY: undefined }],
    ["equal keys", { RATE_LIMIT_KEY: env.PIN_PEPPER_V1 }],
    ["no APP_ORIGIN", { APP_ORIGIN: undefined }],
    ["no D1 binding", { DB: undefined }],
  ])("fails closed with 503 and no detail when there is %s", async (_label, override) => {
    const broken = { ...env, ...override } as unknown as Env;
    for (const [path, init] of [
      ["/api/auth/verify-pin", loginInit()],
      ["/api/auth/session", {}],
      ["/api/auth/logout", { method: "POST", headers: { Origin: ORIGIN } }],
    ] as const) {
      const response = await worker.fetch(request(path, init), broken, testContext());
      expect(response.status, path).toBe(503);
      expect(await response.json()).toEqual({ error: { code: "TEMPORARILY_UNAVAILABLE" } });
    }
  });

  it("fails closed with 503 when D1 throws, the limiter included", async () => {
    const failing = {
      prepare() {
        throw new Error("D1_ERROR: synthetic outage with 482915 inside");
      },
      batch() {
        throw new Error("D1_ERROR: synthetic outage");
      },
    };
    const broken = { ...env, DB: failing } as unknown as Env;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await worker.fetch(request("/api/auth/verify-pin", loginInit()), broken, testContext());
    expect(response.status).toBe(503);
    const text = await response.text();
    expect(text).toBe('{"error":{"code":"TEMPORARILY_UNAVAILABLE"}}');
    expect(JSON.stringify(errors.mock.calls)).not.toMatch(/482915|D1_ERROR/);
  });

  it("never logs or returns a PIN, token, salt or verifier", async () => {
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn"), vi.spyOn(console, "info")];
    const ok = await login(cards.main.cardId, cards.main.pin);
    const cookie = sessionCookieFrom(ok);
    const okText = await ok.text();
    const bad = await (await login(cards.main.cardId, "999999")).text();
    const session = await (await call("/api/auth/session", { cookie })).text();
    const owner = await (await call(`/api/cards/${cards.main.cardId}`, { cookie })).text();
    const token = cookie.split("=")[1] as string;
    const credential = await env.DB.prepare("SELECT hex(pin_hash) AS h, hex(pin_salt) AS s FROM cards WHERE card_id = ?1").bind(cards.main.cardId).first<{ h: string; s: string }>();
    const haystack = [okText, bad, session, owner, JSON.stringify(logs.map((spy) => spy.mock.calls))].join("\n");
    for (const secret of [cards.main.pin, "999999", token, credential?.h, credential?.s, credential?.h.toLowerCase(), env.PIN_PEPPER_V1, env.RATE_LIMIT_KEY]) {
      expect(haystack).not.toContain(secret);
    }
    expect(haystack).not.toMatch(/pin_?hash|pin_?salt|pepper|auth_?epoch/i);
  });
});

describe("scheduled purge", () => {
  it("removes expired sessions and limiter buckets, keeps live ones", async () => {
    const card = nextSessionCard();
    const live = await loginCookie(card);
    const stale = await loginCookie(card);
    await env.DB.prepare("UPDATE sessions SET expires_at = ?1 WHERE token_hash = ?2").bind(now() - 10, (await cookieDigest(stale)).buffer).run();
    await env.DB.prepare("INSERT INTO auth_limits (bucket, attempts, expires_at) VALUES (randomblob(32), 3, ?1)").bind(now() - 5).run();
    const before = await sessionRows(card.cardId);
    const result = await purgeExpired(env.DB, now());
    expect(result.sessions).toBeGreaterThanOrEqual(1);
    expect(result.limits).toBeGreaterThanOrEqual(1);
    expect(await sessionRows(card.cardId)).toBeLessThan(before);
    expect((await call("/api/auth/session", { cookie: live })).status).toBe(200);
    const expired = await env.DB.prepare("SELECT count(*) AS n FROM auth_limits WHERE expires_at <= ?1").bind(now()).first<{ n: number }>();
    expect(expired?.n).toBe(0);
  });

  it("is wired as the Worker's scheduled handler", async () => {
    expect(typeof (exports.default as unknown as { scheduled?: unknown }).scheduled).toBe("function");
  });
});
