import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CURRENT_CONSENT_VERSION } from "../../shared/destination-url";
import { OWNER_CARD_DTO_KEYS, type OwnerCardDto } from "../../shared/dto";
import { incrementTapCount } from "../../worker/db/cards";
import worker from "../../worker/index";
import {
  call,
  errorCode,
  expectClearedCookie,
  expectPrivate,
  incoming,
  login,
  loginCookie,
  ORIGIN,
  type SeededCard,
  seedCards,
  sessionRows,
  testContext,
} from "./auth-helpers";

/**
 * Slice 5: SAVE (REDIRECT), public resolution with the open counter, and wipe, against real
 * synthetic cards in workerd. Destinations use reserved example domains and are never fetched:
 * redirects are inspected, not followed.
 */
let pool: SeededCard[] = [];
let suspended: SeededCard;
const next = () => {
  const card = pool.shift();
  if (!card) throw new Error("seed more cards");
  return card;
};

beforeAll(async () => {
  const cards = await seedCards([
    ...Array.from({ length: 16 }, (_, i) => ({ pin: `0${String(52000 + i)}`, lifecycle: "ISSUED" as const })),
    { pin: "770077", lifecycle: "SUSPENDED" as const },
  ]);
  suspended = cards.pop() as SeededCard;
  pool = cards;
});

const A = "https://example.com/a";
const B = "https://example.org/b?x=1#top";

/** /t/{id} through the Worker with a context whose waitUntil work (the counter) is awaited. */
async function tap(path: string, method = "GET"): Promise<Response> {
  const ctx = testContext();
  const response = await worker.fetch(incoming(`${ORIGIN}${path}`, { method, redirect: "manual" }), env, ctx);
  await ctx.settle();
  return response;
}

async function ownerCard(cardId: string, cookie: string): Promise<OwnerCardDto> {
  const response = await call(`/api/cards/${cardId}`, { cookie });
  expect(response.status).toBe(200);
  return (await response.json()) as OwnerCardDto;
}

function save(cardId: string, cookie: string, fields: Record<string, unknown>, options: { origin?: string | null } = {}) {
  return call(`/api/cards/${cardId}`, {
    method: "PUT",
    cookie,
    body: { action: "SAVE", mode: "REDIRECT", consentAccepted: true, consentVersion: CURRENT_CONSENT_VERSION, ...fields },
    ...options,
  });
}

function wipe(cardId: string, cookie: string, body: Record<string, unknown>) {
  return call(`/api/cards/${cardId}/wipe`, { cookie, body });
}

describe("first working tag: activation, redirect, edit, wipe", () => {
  it("activates only on a consented save, redirects, counts GET opens, follows edits and wipes back to setup", async () => {
    const card = next();
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(`/manage?cardId=${card.cardId}&setup=1`);

    const cookie = await loginCookie(card); // check 1
    const fresh = await ownerCard(card.cardId, cookie);
    // Login alone never activates.
    expect(fresh).toMatchObject({ status: "UNCLAIMED", mode: null, targetUrl: null, consentVersion: null, consentAt: null, tapCount: 0 });
    expect((await tap(`/t/${card.cardId}`)).status).toBe(302);
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toContain("setup=1");

    const saved = await save(card.cardId, cookie, { revision: fresh.revision, targetUrl: "https://EXAMPLE.com/a" });
    expect(saved.status).toBe(200);
    expectPrivate(saved);
    expect(await saved.json()).toEqual({ revision: fresh.revision + 1, status: "ACTIVE" });
    const active = await ownerCard(card.cardId, cookie);
    expect(active).toMatchObject({ status: "ACTIVE", mode: "REDIRECT", targetUrl: A, consentVersion: CURRENT_CONSENT_VERSION, tapCount: 0 });
    expect(active.consentAt).toBeGreaterThan(0);

    // GET redirects to the stored destination and counts; HEAD and a query string change nothing.
    const opened = await tap(`/t/${card.cardId}?url=https://evil.example/&to=${encodeURIComponent(B)}`);
    expect(opened.status).toBe(302);
    expect(opened.headers.get("Location")).toBe(A);
    expectPrivate(opened);
    expect(opened.headers.get("Set-Cookie")).toBeNull();
    expect(await opened.text()).toBe("");
    const head = await tap(`/t/${card.cardId}`, "HEAD");
    expect(head.status).toBe(302);
    expect(head.headers.get("Location")).toBe(A);
    expect((await tap(`/t/${card.cardId.toLowerCase()}`)).headers.get("Location")).toBe(A);
    expect((await ownerCard(card.cardId, cookie)).tapCount).toBe(2);

    // Edit: the same URL now leads to B; consent time for the same version is kept.
    const edited = await save(card.cardId, cookie, { revision: active.revision, targetUrl: B });
    expect(edited.status).toBe(200);
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(B);
    const afterEdit = await ownerCard(card.cardId, cookie);
    expect(afterEdit).toMatchObject({ targetUrl: B, consentAt: active.consentAt, tapCount: 3 });

    // A delayed increment for a revision that is no longer current changes nothing.
    expect(await incrementTapCount(env.DB, card.cardId, active.revision)).toBe(false);

    // Wipe: everything public and private goes, the PIN stays, every session ends.
    const other = await loginCookie(card); // check 2
    const wiped = await wipe(card.cardId, cookie, { revision: afterEdit.revision, currentPin: card.pin, confirm: true }); // check 3
    expect(wiped.status).toBe(204);
    expectClearedCookie(wiped);
    expect(await sessionRows(card.cardId)).toBe(0);
    for (const old of [cookie, other]) expect((await call(`/api/cards/${card.cardId}`, { cookie: old })).status).toBe(401);
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(`/manage?cardId=${card.cardId}&setup=1`);
    // A counter update delayed from before the wipe cannot bring the count back.
    expect(await incrementTapCount(env.DB, card.cardId, afterEdit.revision)).toBe(false);

    const again = await loginCookie(card); // check 4: same PIN
    expect(await ownerCard(card.cardId, again)).toMatchObject({
      status: "UNCLAIMED",
      mode: null,
      targetUrl: null,
      bio: null,
      lostPhone: null,
      lostNote: null,
      tapCount: 0,
      consentVersion: null,
      consentAt: null,
      bankConsentAt: null,
      suspended: false,
    });
  });
});

describe("PUT /api/cards/{id} validation", () => {
  let card: SeededCard;
  let cookie: string;
  let revision: number;
  beforeAll(async () => {
    card = next();
    cookie = await loginCookie(card);
    revision = (await ownerCard(card.cardId, cookie)).revision;
  });

  it.each([
    ["http://example.com/"],
    ["https://localhost/"],
    ["https://127.0.0.1/"],
    ["https://user:pw@example.com/"],
    ["https://example.com:8443/"],
    ["https://vagalab.vn/t/2A2A2A"],
    ["https://www.VagaLab.vn/"],
    ["https://example.com./"],
    ["javascript:alert(1)"],
    ["https://example.com/\u0000"],
    [`https://example.com/${"a".repeat(2100)}`],
    [42],
    [null],
  ])("refuses %j with 422 targetUrl and saves nothing", async (targetUrl) => {
    const response = await save(card.cardId, cookie, { revision, targetUrl });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: "INVALID_FIELD", field: "targetUrl" } });
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });

  it.each([
    [{ consentAccepted: false }, "consentAccepted"],
    [{ consentAccepted: "true" }, "consentAccepted"],
    [{ consentVersion: "v0" }, "consentVersion"],
    [{ consentVersion: null }, "consentVersion"],
  ])("refuses consent %j with 422 CONSENT_REQUIRED", async (consent, field) => {
    const response = await save(card.cardId, cookie, { revision, targetUrl: A, ...consent });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: "CONSENT_REQUIRED", field } });
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });

  it("refuses unknown or missing keys, other actions and the Bio mode until slice 6", async () => {
    const put = (body: unknown) => call(`/api/cards/${card.cardId}`, { method: "PUT", cookie, body });
    const base = { revision, action: "SAVE", mode: "REDIRECT", targetUrl: A, consentAccepted: true, consentVersion: CURRENT_CONSENT_VERSION };
    expect((await put({ ...base, extra: 1 })).status).toBe(400);
    const without = (key: keyof typeof base) => Object.fromEntries(Object.entries(base).filter(([k]) => k !== key));
    expect((await put(without("consentVersion"))).status).toBe(400);
    expect((await put(without("action"))).status).toBe(400);
    expect(await (await put({ revision, action: "LOST_ON", lostPhone: "+84900000000", publishPhone: true })).json()).toEqual({ error: { code: "INVALID_FIELD", field: "action" } });
    expect(await (await put({ revision, action: "LOST_OFF" })).json()).toEqual({ error: { code: "INVALID_FIELD", field: "action" } });
    expect(await (await put({ revision, action: "DELETE" })).json()).toEqual({ error: { code: "INVALID_FIELD", field: "action" } });
    expect(await (await put({ ...base, mode: "BIO", targetUrl: undefined })).json()).toEqual({ error: { code: "INVALID_FIELD", field: "mode" } });
    expect((await put({ ...base, revision: 0 })).status).toBe(422);
    expect((await put({ ...base, revision: "1" })).status).toBe(422);
    expect((await call(`/api/cards/${card.cardId}`, { method: "PUT", cookie, contentType: "text/plain", rawBody: JSON.stringify(base) })).status).toBe(415);
    expect((await call(`/api/cards/${card.cardId}`, { method: "PUT", cookie, contentType: "application/json", rawBody: '{"revision":1,"revision":2}' })).status).toBe(400);
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });

  it("requires the exact Origin, a session and the session's own card", async () => {
    for (const origin of [null, "null", "https://evil.example"]) {
      expect((await save(card.cardId, cookie, { revision, targetUrl: A }, { origin })).status).toBe(403);
    }
    expect((await call(`/api/cards/${card.cardId}`, { method: "PUT", body: { revision, targetUrl: A } })).status).toBe(401);
    const other = next();
    const response = await save(other.cardId, cookie, { revision: 1, targetUrl: A });
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe("NOT_FOUND");
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });
});

describe("concurrency and stale state", () => {
  it("lets one of two saves with the same revision win; the other gets 409 and the winner stays", async () => {
    const card = next();
    const first = await loginCookie(card);
    const second = await loginCookie(card);
    const { revision } = await ownerCard(card.cardId, first);
    const [a, b] = await Promise.all([
      save(card.cardId, first, { revision, targetUrl: A }),
      save(card.cardId, second, { revision, targetUrl: B }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const winner = a.status === 200 ? A : B;
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(winner);
    // The losing session must reload deliberately: its old revision keeps failing.
    const loser = a.status === 200 ? second : first;
    const retry = await save(card.cardId, loser, { revision, targetUrl: winner === A ? B : A });
    expect(retry.status).toBe(409);
    expect(await retry.json()).toEqual({ error: { code: "REVISION_CONFLICT" } });
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(winner);
  });

  it("lets exactly one of a concurrent PIN change and wipe through", async () => {
    const card = next();
    const first = await loginCookie(card);
    const second = await loginCookie(card);
    const { revision } = await ownerCard(card.cardId, first);
    const [changed, wiped] = await Promise.all([
      call(`/api/cards/${card.cardId}/change-pin`, { cookie: first, body: { revision, currentPin: card.pin, newPin: "424242" } }),
      wipe(card.cardId, second, { revision, currentPin: card.pin, confirm: true }),
    ]);
    const statuses = [changed.status, wiped.status];
    expect(statuses.filter((s) => s === 204)).toHaveLength(1);
    expect(statuses.filter((s) => s !== 204).every((s) => s === 401 || s === 409)).toBe(true);
    expect(await sessionRows(card.cardId)).toBe(0);
  });

  it("refuses a wipe with a wrong PIN, a stale revision or no confirmation, and changes nothing", async () => {
    const card = next();
    const cookie = await loginCookie(card); // 1
    const { revision } = await ownerCard(card.cardId, cookie);
    expect((await save(card.cardId, cookie, { revision, targetUrl: A })).status).toBe(200);
    const current = revision + 1;
    const wrong = await wipe(card.cardId, cookie, { revision: current, currentPin: card.pin === "999999" ? "999998" : "999999", confirm: true }); // 2
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: { code: "INVALID_CREDENTIALS", field: "currentPin" } });
    const stale = await wipe(card.cardId, cookie, { revision, currentPin: card.pin, confirm: true }); // 3
    expect(stale.status).toBe(409);
    for (const confirm of [false, "true", 1]) {
      const response = await wipe(card.cardId, cookie, { revision: current, currentPin: card.pin, confirm });
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: { code: "INVALID_FIELD", field: "confirm" } });
    }
    expect((await call(`/api/cards/${card.cardId}/wipe`, { cookie, body: { revision: current, currentPin: card.pin } })).status).toBe(400);
    expect((await call(`/api/cards/${card.cardId}/wipe`, { cookie, body: { revision: current, currentPin: card.pin, confirm: true }, origin: "https://evil.example" })).status).toBe(403);
    expect((await call(`/api/cards/${card.cardId}/wipe`, { method: "GET", cookie })).status).toBe(405);
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(A);
    expect((await call(`/api/auth/session`, { cookie })).status).toBe(200);
  });
});

describe("suspended cards", () => {
  it("cannot save or resolve, but can wipe; suspension stays", async () => {
    const cookie = await loginCookie(suspended);
    const card = await ownerCard(suspended.cardId, cookie);
    expect(card.suspended).toBe(true);
    const response = await save(suspended.cardId, cookie, { revision: card.revision, targetUrl: A });
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("SUSPENDED");
    expect((await tap(`/t/${suspended.cardId}`)).status).toBe(404);
    expect((await wipe(suspended.cardId, cookie, { revision: card.revision, currentPin: suspended.pin, confirm: true })).status).toBe(204);
    const row = await env.DB.prepare("SELECT suspended, status FROM cards WHERE card_id = ?1").bind(suspended.cardId).first();
    expect(row).toEqual({ suspended: 1, status: "UNCLAIMED" });
  });
});

describe("public resolution", () => {
  it("answers the generic 404 for malformed and unknown IDs and odd paths, without counting", async () => {
    const notFound = await tap("/t/2Z2Z2Z");
    const body = await notFound.text();
    expect(notFound.status).toBe(404);
    expectPrivate(notFound);
    for (const path of ["/t/", "/t/ABC", "/t/0O1IL0", "/t/8X92AZ/", "/t/8X92AZ/contact.vcf", "/t/%ZZ", "/t/8X92AZ%2F"]) {
      const response = await tap(path);
      expect(response.status, path).toBe(404);
      expect(await response.text()).toBe(body);
    }
    const post = await tap("/t/2Z2Z2Z", "POST");
    expect(post.status).toBe(405);
    expect(post.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("does not follow a stored destination that fails the policy now, and does not count it", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const { revision } = await ownerCard(card.cardId, cookie);
    expect((await save(card.cardId, cookie, { revision, targetUrl: A })).status).toBe(200);
    // Simulate a destination that a later policy refuses (here: VagaLab's own domain).
    await env.DB.prepare("UPDATE cards SET target_url = 'https://vagalab.vn/t/2A2A2A' WHERE card_id = ?1").bind(card.cardId).run();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await tap(`/t/${card.cardId}`);
    expect(response.status).toBe(404);
    expect(response.headers.get("Location")).toBeNull();
    expect(JSON.stringify(errors.mock.calls)).not.toContain("vagalab.vn");
    errors.mockRestore();
    expect((await ownerCard(card.cardId, cookie)).tapCount).toBe(0);
  });

  it("returns 503 without any destination when D1 fails", async () => {
    const failing = { prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error("D1_ERROR: outage")) }) }) };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await worker.fetch(incoming(`${ORIGIN}/t/2A2A2A`, { redirect: "manual" }), { ...env, DB: failing as unknown as D1Database }, testContext());
    expect(response.status).toBe(503);
    expect(response.headers.get("Location")).toBeNull();
    expect(response.headers.get("Retry-After")).toBe("30");
    expectPrivate(response);
    expect(JSON.stringify(errors.mock.calls)).not.toContain("D1_ERROR");
    errors.mockRestore();
  });

  it("fails PUT and wipe closed with 503 when D1 fails, never reporting success", async () => {
    const card = next();
    const cookie = await loginCookie(card);
    const failing = {
      prepare() {
        throw new Error("D1_ERROR: outage");
      },
      batch() {
        throw new Error("D1_ERROR: outage");
      },
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...env, DB: failing as unknown as D1Database };
    for (const [path, method, body] of [
      [`/api/cards/${card.cardId}`, "PUT", { revision: 1, action: "SAVE", mode: "REDIRECT", targetUrl: A, consentAccepted: true, consentVersion: CURRENT_CONSENT_VERSION }],
      [`/api/cards/${card.cardId}/wipe`, "POST", { revision: 1, currentPin: card.pin, confirm: true }],
    ] as const) {
      const request = incoming(`${ORIGIN}${path}`, {
        method,
        headers: { Origin: ORIGIN, Cookie: cookie, "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.200" },
        body: JSON.stringify(body),
      });
      const response = await worker.fetch(request, broken, testContext());
      expect(response.status, path).toBe(503);
      expect(await response.json()).toEqual({ error: { code: "TEMPORARILY_UNAVAILABLE" } });
    }
    errors.mockRestore();
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });
});

describe("privacy", () => {
  it("returns exactly the owner DTO keys and nothing about credentials anywhere", async () => {
    const card = next();
    const loginResponse = await login(card.cardId, card.pin);
    const cookie = (loginResponse.headers.get("Set-Cookie") as string).split(";")[0] as string;
    const token = cookie.split("=")[1] as string;
    const { revision } = await ownerCard(card.cardId, cookie);
    const saved = await save(card.cardId, cookie, { revision, targetUrl: A });
    const dto = await ownerCard(card.cardId, cookie);
    expect(Object.keys(dto)).toEqual([...OWNER_CARD_DTO_KEYS]);
    const opened = await tap(`/t/${card.cardId}`);
    for (const text of [JSON.stringify(dto), await saved.text(), await opened.text(), opened.headers.get("Location") ?? "", [...opened.headers].join("\n")]) {
      expect(text).not.toContain(card.pin);
      expect(text).not.toContain(token);
      expect(text).not.toMatch(/pin_?hash|pin_?salt|auth_?epoch|pepper|token/i);
    }
  });
});
