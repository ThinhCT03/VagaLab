import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CURRENT_CONSENT_VERSION } from "../../shared/destination-url";
import type { OwnerCardDto } from "../../shared/dto";
import worker from "../../worker/index";
import { call, expectPrivate, incoming, loginCookie, ORIGIN, type SeededCard, seedCards, testContext } from "./auth-helpers";

/** Slice 6: Bio pages, vCard and Lost mode against real synthetic cards in workerd. */
let pool: SeededCard[] = [];
let suspended: SeededCard;
const next = () => {
  const card = pool.shift();
  if (!card) throw new Error("seed more cards");
  return card;
};

beforeAll(async () => {
  const cards = await seedCards([
    ...Array.from({ length: 11 }, (_, i) => ({ pin: `0${String(61000 + i)}`, lifecycle: "ISSUED" as const })),
    { pin: "770177", lifecycle: "SUSPENDED" as const },
  ]);
  suspended = cards.pop() as SeededCard;
  pool = cards;
});

const PHONE = "+84912345678";
const TARGET = "https://example.com/private-destination";
const BIO = {
  displayName: "Trần Minh An",
  role: "Kỹ sư phần cứng",
  bio: "Bo mạch nhỏ gọn",
  links: [
    { label: "Portfolio", url: "https://example.com/work" },
    { label: "Blog", url: "https://example.org/blog" },
  ],
};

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

const put = (cardId: string, cookie: string, body: Record<string, unknown>, origin?: string) =>
  call(`/api/cards/${cardId}`, { method: "PUT", cookie, body, ...(origin === undefined ? {} : { origin }) });
const consent = { consentAccepted: true, consentVersion: CURRENT_CONSENT_VERSION };
const bioBody = (revision: number, bio: unknown = BIO) => ({ revision, action: "SAVE", mode: "BIO", bio, ...consent });
const redirectBody = (revision: number) => ({ revision, action: "SAVE", mode: "REDIRECT", targetUrl: TARGET, ...consent });
const lostBody = (revision: number, extra: Record<string, unknown> = {}) => ({ revision, action: "LOST_ON", lostPhone: "0912 345 678", publishPhone: true, ...extra });

async function signedIn(): Promise<{ card: SeededCard; cookie: string; revision: number }> {
  const card = next();
  const cookie = await loginCookie(card);
  return { card, cookie, revision: (await ownerCard(card.cardId, cookie)).revision };
}

describe("Bio", () => {
  it("activates, serves an escaped page and vCard, counts page opens only, and replaces the other mode", async () => {
    const { card, cookie, revision } = await signedIn();
    const path = `/t/${card.cardId}`;
    const saved = await put(card.cardId, cookie, bioBody(revision, { ...BIO, displayName: "An <b>&" }));
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ revision: revision + 1, status: "ACTIVE" });

    const page = await tap(path);
    expect(page.status).toBe(200);
    expectPrivate(page);
    expect(page.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("Content-Security-Policy")).not.toContain("unsafe-inline");
    const body = await page.text();
    expect(body).toContain("An &lt;b&gt;&amp;");
    expect(body).not.toContain("An <b>");
    expect(body).toContain('href="https://example.com/work"');
    expect(body).toContain(`href="${path}/contact.vcf?v=${revision + 1}"`);
    expect(body).not.toMatch(/<script|<form|<iframe/);

    const card1 = await tap(`${path}/contact.vcf?v=${revision + 1}`);
    expect(card1.status).toBe(200);
    expectPrivate(card1);
    expect(card1.headers.get("Content-Type")).toBe("text/vcard; charset=utf-8");
    expect(card1.headers.get("Content-Disposition")).toBe(`attachment; filename="vagalab-${card.cardId}.vcf"`);
    expect(await card1.text()).toBe(
      "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:An <b>&\r\nTITLE:Kỹ sư phần cứng\r\nURL:https://example.com/work\r\nURL:https://example.org/blog\r\nEND:VCARD\r\n",
    );
    const head = await tap(path, "HEAD");
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    // One GET of the page; HEAD and the download never count.
    expect((await ownerCard(card.cardId, cookie)).tapCount).toBe(1);

    expect((await put(card.cardId, cookie, redirectBody(revision + 1))).status).toBe(200);
    expect((await tap(path)).headers.get("Location")).toBe(TARGET);
    expect(await ownerCard(card.cardId, cookie)).toMatchObject({ mode: "REDIRECT", bio: null, targetUrl: TARGET });
    expect((await put(card.cardId, cookie, bioBody(revision + 2, { displayName: "An", links: [] }))).status).toBe(200);
    expect(await ownerCard(card.cardId, cookie)).toMatchObject({ mode: "BIO", targetUrl: null, bio: { displayName: "An", links: [] } });
  });

  it("serves the vCard only for the exact current revision", async () => {
    const { card, cookie, revision } = await signedIn();
    const vcf = `/t/${card.cardId}/contact.vcf`;
    expect((await tap(`${vcf}?v=${revision}`)).status).toBe(404); // UNCLAIMED
    expect((await put(card.cardId, cookie, bioBody(revision))).status).toBe(200);
    const now = revision + 1;
    expect((await tap(`${vcf}?v=${now}`)).status).toBe(200);
    for (const query of ["", "?v=", `?v=${revision}`, `?v=${now + 1}`, `?v=0${now}`, `?v=${now}&v=${now}`, `?v=${now}.0`]) {
      expect((await tap(`${vcf}${query}`)).status, query).toBe(404);
    }
    for (const path of [`${vcf}/?v=${now}`, `/t/${card.cardId}/vietqr.png?v=${now}`, `/t/${card.cardId}/other`]) expect((await tap(path)).status, path).toBe(404);

    // An edit, a switch to redirect and a wipe each leave the old link dead.
    expect((await put(card.cardId, cookie, bioBody(now, { ...BIO, role: "Mới" }))).status).toBe(200);
    expect((await tap(`${vcf}?v=${now}`)).status).toBe(404);
    expect((await put(card.cardId, cookie, redirectBody(now + 1))).status).toBe(200);
    expect((await tap(`${vcf}?v=${now + 2}`)).status).toBe(404);
    const wiped = await call(`/api/cards/${card.cardId}/wipe`, { cookie, body: { revision: now + 2, currentPin: card.pin, confirm: true } });
    expect(wiped.status).toBe(204);
    for (const v of [now, now + 1, now + 2, now + 3]) expect((await tap(`${vcf}?v=${v}`)).status).toBe(404);
  });

  it("refuses invalid profiles, bank details and missing consent without saving", async () => {
    const { card, cookie, revision } = await signedIn();
    const cases: [Record<string, unknown>, number, unknown][] = [
      [bioBody(revision, { ...BIO, displayName: " " }), 422, { code: "INVALID_FIELD", field: "bio.displayName" }],
      [bioBody(revision, { ...BIO, links: [{ label: "x", url: "https://localhost/" }] }), 422, { code: "INVALID_FIELD", field: "bio.links.0.url" }],
      [bioBody(revision, { ...BIO, vietQr: { bankBin: "970436", accountNo: "0123456789", accountName: "AN" } }), 422, { code: "INVALID_FIELD", field: "bio.vietQr" }],
      [bioBody(revision, { ...BIO, extra: 1 }), 400, { code: "INVALID_REQUEST" }],
      [{ ...bioBody(revision), targetUrl: TARGET }, 400, { code: "INVALID_REQUEST" }],
      [{ ...bioBody(revision), bankConsentAccepted: true }, 400, { code: "INVALID_REQUEST" }],
      [{ ...bioBody(revision), consentAccepted: false }, 422, { code: "CONSENT_REQUIRED", field: "consentAccepted" }],
      [{ ...bioBody(revision), consentVersion: "v0" }, 422, { code: "CONSENT_REQUIRED", field: "consentVersion" }],
      [bioBody(0), 422, { code: "INVALID_FIELD", field: "revision" }],
    ];
    for (const [body, status, error] of cases) {
      const response = await put(card.cardId, cookie, body);
      expect(response.status, JSON.stringify(error)).toBe(status);
      expect(await response.json()).toEqual({ error });
    }
    expect((await put(card.cardId, cookie, bioBody(revision), "https://evil.example")).status).toBe(403);
    expect((await ownerCard(card.cardId, cookie)).status).toBe("UNCLAIMED");
  });

  it("leaves out a stored link that the policy refuses now, on the page and in the vCard", async () => {
    const { card, cookie, revision } = await signedIn();
    expect((await put(card.cardId, cookie, bioBody(revision))).status).toBe(200);
    await env.DB.prepare("UPDATE cards SET bio_json = json_set(bio_json, '$.links[0].url', 'https://vagalab.vn/t/2A2A2A') WHERE card_id = ?1").bind(card.cardId).run();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const path of [`/t/${card.cardId}`, `/t/${card.cardId}/contact.vcf?v=${revision + 1}`]) {
      const response = await tap(path);
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).not.toContain("vagalab.vn/t/");
      expect(body).toContain("https://example.org/blog");
    }
    expect(errors.mock.calls).toEqual([["tap_link_refused"], ["tap_link_refused"]]);
    errors.mockRestore();
  });

  it("never renders stored bank details while VietQR is closed", async () => {
    const { card, cookie, revision } = await signedIn();
    expect((await put(card.cardId, cookie, bioBody(revision))).status).toBe(200);
    await env.DB.prepare(
      `UPDATE cards SET bank_consent_at = 1, bio_json = json_set(bio_json, '$.vietQr', json('{"bankBin":"970436","accountNo":"0123456789","accountName":"SYNTHETIC"}')) WHERE card_id = ?1`,
    ).bind(card.cardId).run();
    for (const path of [`/t/${card.cardId}`, `/t/${card.cardId}/contact.vcf?v=${revision + 1}`]) expect(await (await tap(path)).text()).not.toMatch(/0123456789|SYNTHETIC|970436/);
  });
});

describe("language of the public pages", () => {
  it("is Vietnamese unless ?lang=en, changes only VagaLab's labels, and never changes what is served", async () => {
    const { card, cookie, revision } = await signedIn();
    const path = `/t/${card.cardId}`;
    expect((await put(card.cardId, cookie, bioBody(revision))).status).toBe(200);
    for (const query of ["", "?lang=fr", "?lang=EN"]) {
      const page = await (await tap(path + query)).text();
      expect(page).toContain('<html lang="vi">');
      expect(page).toContain("Lưu danh bạ");
      expect(page).toContain(`href="${path}?lang=en"`);
    }
    const response = await tap(`${path}?lang=en`);
    expectPrivate(response);
    const english = await response.text();
    expect(english).toContain('<html lang="en">');
    expect(english).toContain("Save contact");
    expect(english).toContain(BIO.role);
    expect(english).not.toContain("Lưu danh bạ");

    expect((await put(card.cardId, cookie, lostBody(revision + 1))).status).toBe(200);
    const lost = await (await tap(`${path}?lang=en`)).text();
    expect(lost).toContain("Call the owner");
    expect(lost).not.toContain(BIO.displayName);

    const missing = await tap("/t/ZZZZZZ?lang=en");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain("Page not found");
  });

  it("leaves a redirect card's destination alone", async () => {
    const { card, cookie, revision } = await signedIn();
    expect((await put(card.cardId, cookie, redirectBody(revision))).status).toBe(200);
    expect((await tap(`/t/${card.cardId}?lang=en`)).headers.get("Location")).toBe(TARGET);
  });
});

describe("Lost mode", () => {
  it.each(["REDIRECT", "BIO"] as const)("hides a %s card, shows only recovery details, and restores it exactly", async (mode) => {
    const { card, cookie, revision } = await signedIn();
    const path = `/t/${card.cardId}`;
    // Lost needs an activated card.
    const early = await put(card.cardId, cookie, lostBody(revision));
    expect(early.status).toBe(409);
    expect(await early.json()).toEqual({ error: { code: "INVALID_STATE" } });

    expect((await put(card.cardId, cookie, mode === "BIO" ? bioBody(revision) : redirectBody(revision))).status).toBe(200);
    const before = await ownerCard(card.cardId, cookie);
    const on = await put(card.cardId, cookie, lostBody(before.revision, { lostNote: "Gọi giúp <mình>" }));
    expect(await on.json()).toEqual({ revision: before.revision + 1, status: "LOST" });

    const page = await tap(path);
    expect(page.status).toBe(200);
    expectPrivate(page);
    const body = await page.text();
    expect(body).toContain(`href="tel:${PHONE}"`);
    expect(body).toContain("Gọi giúp &lt;mình&gt;");
    for (const hidden of [TARGET, BIO.displayName, BIO.role, "example.org", "contact.vcf", "<script"]) expect(body).not.toContain(hidden);
    for (const v of [before.revision, before.revision + 1]) expect((await tap(`${path}/contact.vcf?v=${v}`)).status).toBe(404);

    // Opens count while LOST; the owner still sees the retained destination.
    expect(await ownerCard(card.cardId, cookie)).toMatchObject({ status: "LOST", tapCount: 1, lostPhone: PHONE, mode, targetUrl: before.targetUrl, bio: before.bio });
    // No destination edits while LOST, and a replacement drops an omitted note.
    const edit = await put(card.cardId, cookie, redirectBody(before.revision + 1));
    expect(edit.status).toBe(409);
    expect(await edit.json()).toEqual({ error: { code: "INVALID_STATE" } });
    expect((await put(card.cardId, cookie, lostBody(before.revision + 1, { lostPhone: "+84 987 654 321" }))).status).toBe(200);
    const replaced = await (await tap(path)).text();
    expect(replaced).toContain('href="tel:+84987654321"');
    expect(replaced).not.toContain(PHONE);
    expect(replaced).not.toContain("Gọi giúp");

    const off = await put(card.cardId, cookie, { revision: before.revision + 2, action: "LOST_OFF" });
    expect(await off.json()).toEqual({ revision: before.revision + 3, status: "ACTIVE" });
    expect(await ownerCard(card.cardId, cookie)).toMatchObject({ status: "ACTIVE", mode, targetUrl: before.targetUrl, bio: before.bio, lostPhone: null, lostNote: null, consentAt: before.consentAt });
    const restored = await tap(path);
    if (mode === "BIO") {
      const text = await restored.text();
      expect(text).toContain(BIO.displayName);
      expect(text).not.toMatch(/tel:|84987654321/);
    } else expect(restored.headers.get("Location")).toBe(TARGET);
    expect(await env.DB.prepare("SELECT lost_phone, lost_note FROM cards WHERE card_id = ?1").bind(card.cardId).first()).toEqual({ lost_phone: null, lost_note: null });
    // Turning it off twice is refused.
    expect((await put(card.cardId, cookie, { revision: before.revision + 3, action: "LOST_OFF" })).status).toBe(409);
  });

  it("refuses bad phones, notes, unconfirmed publication, extra keys and stale revisions; wipe clears it", async () => {
    const { card, cookie, revision } = await signedIn();
    expect((await put(card.cardId, cookie, redirectBody(revision))).status).toBe(200);
    const now = revision + 1;
    const cases: [Record<string, unknown>, number, unknown][] = [
      [lostBody(now, { lostPhone: "113" }), 422, { code: "INVALID_FIELD", field: "lostPhone" }],
      [lostBody(now, { lostPhone: "+84912345678;x=1" }), 422, { code: "INVALID_FIELD", field: "lostPhone" }],
      [lostBody(now, { lostNote: "" }), 422, { code: "INVALID_FIELD", field: "lostNote" }],
      [lostBody(now, { lostNote: "n".repeat(281) }), 422, { code: "INVALID_FIELD", field: "lostNote" }],
      [lostBody(now, { publishPhone: false }), 422, { code: "CONSENT_REQUIRED", field: "publishPhone" }],
      [lostBody(now, { location: "x" }), 400, { code: "INVALID_REQUEST" }],
      [lostBody(revision), 409, { code: "REVISION_CONFLICT" }],
      [{ revision: now, action: "LOST_OFF", lostPhone: PHONE }, 400, { code: "INVALID_REQUEST" }],
      [{ revision: now, action: "LOST_OFF" }, 409, { code: "INVALID_STATE" }],
    ];
    for (const [body, status, error] of cases) {
      const response = await put(card.cardId, cookie, body);
      expect(response.status, JSON.stringify(error)).toBe(status);
      expect(await response.json()).toEqual({ error });
    }
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toBe(TARGET);

    // Two sessions turn it on with the same revision: one wins.
    const other = await loginCookie(card);
    const results = await Promise.all([put(card.cardId, cookie, lostBody(now)), put(card.cardId, other, lostBody(now))]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const wiped = await call(`/api/cards/${card.cardId}/wipe`, { cookie, body: { revision: now + 1, currentPin: card.pin, confirm: true } });
    expect(wiped.status).toBe(204);
    expect((await tap(`/t/${card.cardId}`)).headers.get("Location")).toContain("setup=1");
    expect(await env.DB.prepare("SELECT lost_phone, status FROM cards WHERE card_id = ?1").bind(card.cardId).first()).toEqual({ lost_phone: null, status: "UNCLAIMED" });
  });

  it("refuses Bio and Lost for a suspended card", async () => {
    const cookie = await loginCookie(suspended);
    const { revision } = await ownerCard(suspended.cardId, cookie);
    for (const body of [bioBody(revision), lostBody(revision), { revision, action: "LOST_OFF" }]) {
      const response = await put(suspended.cardId, cookie, body);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: { code: "SUSPENDED" } });
    }
  });
});
