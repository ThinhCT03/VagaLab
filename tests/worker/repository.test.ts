import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { OWNER_CARD_DTO_KEYS } from "../../shared/dto";
import { verifyPin } from "../../worker/crypto/pin-verifier";
import {
  changePin,
  disableLost,
  enableLost,
  incrementTapCount,
  readOwnerCard,
  readResolution,
  saveDestination,
  wipeCard,
  type OwnerContext,
} from "../../worker/db/cards";
import { readCredential } from "../../worker/db/credentials";
import { createSession, purgeExpiredSessions, readSession, revokeSession } from "../../worker/db/sessions";
import { activateRedirect, FIXTURE_CREDENTIAL, insertSession, issuedCards, recordEvent, syntheticTokenHash } from "../fixtures/cards";
import { seedEveryLifecycle } from "../support/schema-cases";
import { blobHex, d1Runner } from "../support/sql-runner";

/**
 * worker/db against local D1 with synthetic cards. Every owner path must require an ISSUED card
 * and a live session at its current epoch; guarded writes report why nothing changed and never
 * retry; DTOs never carry credential or operator data.
 */
const sql = d1Runner(env.DB);
const NOW = Math.floor(Date.now() / 1000);
const LATER = NOW + 3600;
let tokenSeed = 10;

/** A fresh ISSUED card with a live session. */
async function ownedCard(options: { active?: boolean } = {}) {
  const { cardIds } = await issuedCards(sql, 1);
  const cardId = cardIds[0] ?? "";
  if (options.active) await activateRedirect(sql, cardId);
  const tokenHash = syntheticTokenHash(++tokenSeed);
  await insertSession(sql, cardId, tokenHash, LATER);
  const ctx: OwnerContext = { tokenHash, cardId, now: NOW };
  const credential = await readCredential(env.DB, cardId);
  if (!credential) throw new Error("fixture card has no credential");
  return { cardId, ctx, credential };
}

describe("lifecycle gating", () => {
  let cards: Awaited<ReturnType<typeof seedEveryLifecycle>>;
  beforeAll(async () => {
    cards = await seedEveryLifecycle(sql);
  });

  it("reads credentials only for ISSUED cards, and they verify with the fixture PIN", async () => {
    const credential = await readCredential(env.DB, cards.issued);
    expect(credential).not.toBeNull();
    expect(await verifyPin(FIXTURE_CREDENTIAL.pin, credential!.pinSalt, FIXTURE_CREDENTIAL.pepper, credential!.pinHash)).toBe(true);
    for (const cardId of [cards.provisioned, cards.quarantined, cards.retired, "ZZZZZZ"]) {
      expect(await readCredential(env.DB, cardId), cardId).toBeNull();
    }
  });

  it("resolves only ISSUED cards publicly; every other card is indistinguishable from an unknown ID", async () => {
    expect(await readResolution(env.DB, cards.issued)).toEqual({ kind: "REDIRECT", cardId: cards.issued, revision: 2, targetUrl: "https://example.com/synthetic" });
    for (const cardId of [cards.provisioned, cards.quarantined, cards.retired, "ZZZZZZ"]) {
      expect(await readResolution(env.DB, cardId), cardId).toEqual({ kind: "NOT_FOUND" });
    }
  });

  it("creates sessions only for ISSUED cards at the verified epoch", async () => {
    expect(await createSession(env.DB, { tokenHash: syntheticTokenHash(201), cardId: cards.issued, authEpoch: 2, expiresAt: LATER })).toBe(false);
    expect(await createSession(env.DB, { tokenHash: syntheticTokenHash(202), cardId: cards.issued, authEpoch: 1, expiresAt: LATER })).toBe(true);
    for (const [index, cardId] of [cards.provisioned, cards.quarantined, cards.retired].entries()) {
      for (const epoch of [1, 2]) {
        expect(await createSession(env.DB, { tokenHash: syntheticTokenHash(210 + index * 2 + epoch), cardId, authEpoch: epoch, expiresAt: LATER }), cardId).toBe(false);
      }
    }
    expect(await readSession(env.DB, syntheticTokenHash(202), NOW)).toEqual({ cardId: cards.issued, expiresAt: LATER });
  });

  it("ends an owner's access the moment the card is retired", async () => {
    const { cardId, ctx, credential } = await ownedCard({ active: true });
    expect(await readOwnerCard(env.DB, ctx)).not.toBeNull();
    await recordEvent(sql, { kind: "CARD_RETIRED", cardId, reason: "COMPROMISED" });
    expect(await readOwnerCard(env.DB, ctx)).toBeNull();
    expect(await readSession(env.DB, ctx.tokenHash, NOW)).toBeNull();
    expect(await readCredential(env.DB, cardId)).toBeNull();
    expect(await readResolution(env.DB, cardId)).toEqual({ kind: "NOT_FOUND" });
    const retry = { revision: credential.revision, authEpoch: credential.authEpoch };
    expect(await wipeCard(env.DB, ctx, retry)).toEqual({ ok: false, error: "SESSION_REQUIRED" });
    expect(await saveDestination(env.DB, ctx, { revision: 2, consentVersion: "v1", mode: "REDIRECT", targetUrl: "https://example.com/x" })).toEqual({
      ok: false,
      error: "SESSION_REQUIRED",
    });
  });
});

describe("public resolution projects only current public fields", () => {
  it("UNCLAIMED → setup, LOST → recovery only, BIO → profile only, suspended → not found", async () => {
    const { cardId, ctx } = await ownedCard();
    expect(await readResolution(env.DB, cardId)).toEqual({ kind: "SETUP", cardId });

    const bio = { displayName: "An Nguyễn", role: "Kỹ sư phần cứng", links: [{ label: "Portfolio", url: "https://example.com/work" }] };
    const saved = await saveDestination(env.DB, ctx, { revision: 1, consentVersion: "v1", mode: "BIO", bio });
    expect(saved).toEqual({ ok: true, revision: 2, status: "ACTIVE" });
    expect(await readResolution(env.DB, cardId)).toEqual({ kind: "BIO", cardId, revision: 2, bio });

    expect(await enableLost(env.DB, ctx, { revision: 2, lostPhone: "+84900000000", lostNote: "Vui lòng gọi giúp" })).toEqual({ ok: true, revision: 3, status: "LOST" });
    const lost = await readResolution(env.DB, cardId);
    expect(lost).toEqual({ kind: "LOST", cardId, revision: 3, lostPhone: "+84900000000", lostNote: "Vui lòng gọi giúp" });
    expect(JSON.stringify(lost)).not.toContain("Portfolio");

    expect(await disableLost(env.DB, ctx, { revision: 3 })).toEqual({ ok: true, revision: 4, status: "ACTIVE" });
    expect(JSON.stringify(await readResolution(env.DB, cardId))).not.toContain("+84900000000");

    await recordEvent(sql, { kind: "CARD_SUSPENDED", cardId, reason: "ABUSE_REPORT" });
    expect(await readResolution(env.DB, cardId)).toEqual({ kind: "NOT_FOUND" });
  });
});

describe("owner DTO privacy", () => {
  it("has exactly the API.md keys and no credential, session or operator material", async () => {
    const { ctx } = await ownedCard({ active: true });
    const dto = await readOwnerCard(env.DB, ctx);
    expect(Object.keys(dto ?? {})).toEqual([...OWNER_CARD_DTO_KEYS]);
    const text = JSON.stringify(dto);
    expect(text).not.toContain(blobHex(FIXTURE_CREDENTIAL.verifier));
    for (const forbidden of ["pin", "salt", "epoch", "pepper", "lifecycle", "batch", "qa", "token", "event"]) {
      expect(text.toLowerCase()).not.toContain(`"${forbidden}`);
    }
  });

  it("keeps the suspended flag visible to the owner", async () => {
    const { cardId, ctx } = await ownedCard({ active: true });
    await recordEvent(sql, { kind: "CARD_SUSPENDED", cardId, reason: "ABUSE_REPORT" });
    // Suspension bumped the epoch, so the owner logs in again (allowed while suspended).
    const credential = await readCredential(env.DB, cardId);
    const tokenHash = syntheticTokenHash(++tokenSeed);
    expect(await createSession(env.DB, { tokenHash, cardId, authEpoch: credential!.authEpoch, expiresAt: LATER })).toBe(true);
    expect((await readOwnerCard(env.DB, { ...ctx, tokenHash }))?.suspended).toBe(true);
    expect(await readOwnerCard(env.DB, ctx)).toBeNull();
  });
});

describe("guarded owner mutations", () => {
  it("two writers with the same revision: exactly one wins, the other gets REVISION_CONFLICT", async () => {
    const { ctx } = await ownedCard();
    const write = (url: string) => saveDestination(env.DB, ctx, { revision: 1, consentVersion: "v1", mode: "REDIRECT", targetUrl: url });
    const results = await Promise.all([write("https://example.com/a"), write("https://example.com/b")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: "REVISION_CONFLICT" }]);
    expect((await readOwnerCard(env.DB, ctx))?.revision).toBe(2);
  });

  it("reports why nothing changed: session, ownership, suspension, revision, state", async () => {
    const mine = await ownedCard({ active: true });
    const theirs = await ownedCard({ active: true });
    const save = (ctx: OwnerContext, revision: number) =>
      saveDestination(env.DB, ctx, { revision, consentVersion: "v1", mode: "REDIRECT", targetUrl: "https://example.com/next" });

    expect(await save({ ...mine.ctx, tokenHash: syntheticTokenHash(250) }, 2)).toEqual({ ok: false, error: "SESSION_REQUIRED" });
    expect(await save({ ...mine.ctx, now: LATER + 1 }, 2)).toEqual({ ok: false, error: "SESSION_REQUIRED" });
    expect(await save({ ...mine.ctx, cardId: theirs.cardId }, 2)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await save(mine.ctx, 1)).toEqual({ ok: false, error: "REVISION_CONFLICT" });
    expect(await disableLost(env.DB, mine.ctx, { revision: 2 })).toEqual({ ok: false, error: "INVALID_STATE" });
    expect(await enableLost(env.DB, mine.ctx, { revision: 2, lostPhone: "+84900000000", lostNote: null })).toMatchObject({ ok: true, status: "LOST" });
    expect(await save(mine.ctx, 3)).toEqual({ ok: false, error: "INVALID_STATE" });

    // Nothing of the other card changed or leaked through those attempts.
    expect(await readOwnerCard(env.DB, theirs.ctx)).toMatchObject({ revision: 2, status: "ACTIVE", targetUrl: "https://example.com/synthetic" });
  });

  it("blocks publication while suspended but allows wipe and PIN change, and wipe keeps the suspension", async () => {
    const { cardId } = await ownedCard({ active: true });
    await recordEvent(sql, { kind: "CARD_SUSPENDED", cardId, reason: "ABUSE_REPORT" });
    const credential = (await readCredential(env.DB, cardId))!;
    const tokenHash = syntheticTokenHash(++tokenSeed);
    await createSession(env.DB, { tokenHash, cardId, authEpoch: credential.authEpoch, expiresAt: LATER });
    const ctx = { tokenHash, cardId, now: NOW };

    expect(await saveDestination(env.DB, ctx, { revision: credential.revision, consentVersion: "v1", mode: "REDIRECT", targetUrl: "https://example.com/x" })).toEqual({
      ok: false,
      error: "SUSPENDED",
    });
    expect(await enableLost(env.DB, ctx, { revision: credential.revision, lostPhone: "+84900000000", lostNote: null })).toEqual({ ok: false, error: "SUSPENDED" });
    expect(await wipeCard(env.DB, ctx, credential)).toEqual({ ok: true, revision: credential.revision + 1, status: "UNCLAIMED" });
    const after = (await readCredential(env.DB, cardId))!;
    expect(after.suspended).toBe(true);
    expect(after.authEpoch).toBe(credential.authEpoch + 1);
  });

  it("keeps the first consent time per version and the bank consent time only for the same account", async () => {
    const { ctx } = await ownedCard();
    const vietQr = { bankBin: "970436", accountNo: "0123456789", accountName: "NGUYEN VAN AN" };
    const bio = { displayName: "An", links: [], vietQr };
    await saveDestination(env.DB, { ...ctx, now: NOW - 100 }, { revision: 1, consentVersion: "v1", mode: "BIO", bio });
    await saveDestination(env.DB, ctx, { revision: 2, consentVersion: "v1", mode: "BIO", bio: { ...bio, displayName: "An N." } });
    expect(await readOwnerCard(env.DB, ctx)).toMatchObject({ consentAt: NOW - 100, bankConsentAt: NOW - 100 });

    await saveDestination(env.DB, { ...ctx, now: NOW - 50 }, { revision: 3, consentVersion: "v2", mode: "BIO", bio: { ...bio, vietQr: { ...vietQr, accountNo: "9876543210" } } });
    expect(await readOwnerCard(env.DB, ctx)).toMatchObject({ consentVersion: "v2", consentAt: NOW - 50, bankConsentAt: NOW - 50 });

    await saveDestination(env.DB, ctx, { revision: 4, consentVersion: "v2", mode: "REDIRECT", targetUrl: "https://example.com/" });
    expect(await readOwnerCard(env.DB, ctx)).toMatchObject({ mode: "REDIRECT", bio: null, bankConsentAt: null, consentAt: NOW - 50 });
  });
});

describe("wipe, PIN change and sessions", () => {
  it("wipe clears owner content, revokes every session at once and only removes older epochs", async () => {
    const { cardId, ctx, credential } = await ownedCard({ active: true });
    const second = syntheticTokenHash(++tokenSeed);
    await insertSession(sql, cardId, second, LATER);
    const other = await ownedCard({ active: true });

    expect(await wipeCard(env.DB, ctx, credential)).toEqual({ ok: true, revision: credential.revision + 1, status: "UNCLAIMED" });
    expect(await readSession(env.DB, ctx.tokenHash, NOW)).toBeNull();
    expect(await readSession(env.DB, second, NOW)).toBeNull();
    const left = await env.DB.prepare("SELECT count(*) AS n FROM sessions WHERE card_id = ?1").bind(cardId).first<{ n: number }>();
    expect(left?.n).toBe(0);
    expect(await readSession(env.DB, other.ctx.tokenHash, NOW)).toEqual({ cardId: other.cardId, expiresAt: LATER });
    expect(await readResolution(env.DB, cardId)).toEqual({ kind: "SETUP", cardId });
    expect(await readCredential(env.DB, cardId)).toMatchObject({ pinHash: credential.pinHash, revision: credential.revision + 1 });
  });

  it("a wipe authorized by a PIN check against an older credential changes nothing", async () => {
    const { ctx, credential } = await ownedCard({ active: true });
    await saveDestination(env.DB, ctx, { revision: credential.revision, consentVersion: "v1", mode: "REDIRECT", targetUrl: "https://example.com/new" });
    expect(await wipeCard(env.DB, ctx, credential)).toEqual({ ok: false, error: "REVISION_CONFLICT" });
    expect(await readOwnerCard(env.DB, ctx)).toMatchObject({ status: "ACTIVE", targetUrl: "https://example.com/new" });
  });

  it("PIN change stores the new verifier and salt and ends every session", async () => {
    const { cardId, ctx, credential } = await ownedCard();
    const pin = { pinHash: new Uint8Array(32).fill(7), pinSalt: new Uint8Array(16).fill(9), pinScheme: "scrypt-v1", pepperVersion: 1 };
    expect(await changePin(env.DB, ctx, credential, pin)).toEqual({ ok: true, revision: credential.revision + 1, status: "UNCLAIMED" });
    const after = (await readCredential(env.DB, cardId))!;
    expect(blobHex(after.pinHash)).toBe(blobHex(pin.pinHash));
    expect(blobHex(after.pinSalt)).toBe(blobHex(pin.pinSalt));
    expect(after.authEpoch).toBe(credential.authEpoch + 1);
    expect(await readSession(env.DB, ctx.tokenHash, NOW)).toBeNull();
    expect(await changePin(env.DB, ctx, credential, pin)).toEqual({ ok: false, error: "SESSION_REQUIRED" });
  });

  it("login replaces the presented session only when the new one is created; logout and purge are exact", async () => {
    const { cardId, ctx, credential } = await ownedCard();
    const fresh = syntheticTokenHash(++tokenSeed);
    expect(await createSession(env.DB, { tokenHash: fresh, cardId, authEpoch: credential.authEpoch + 5, expiresAt: LATER, replaceTokenHash: ctx.tokenHash })).toBe(false);
    expect(await readSession(env.DB, ctx.tokenHash, NOW)).not.toBeNull();
    expect(await createSession(env.DB, { tokenHash: fresh, cardId, authEpoch: credential.authEpoch, expiresAt: LATER, replaceTokenHash: ctx.tokenHash })).toBe(true);
    expect(await readSession(env.DB, ctx.tokenHash, NOW)).toBeNull();
    expect(await readSession(env.DB, fresh, NOW)).toEqual({ cardId, expiresAt: LATER });

    await revokeSession(env.DB, fresh);
    expect(await readSession(env.DB, fresh, NOW)).toBeNull();

    const expiring = syntheticTokenHash(++tokenSeed);
    await insertSession(sql, cardId, expiring, NOW - 1);
    expect(await readSession(env.DB, expiring, NOW)).toBeNull();
    expect(await purgeExpiredSessions(env.DB, NOW, 100)).toBeGreaterThanOrEqual(1);
    const remaining = await env.DB.prepare("SELECT count(*) AS n FROM sessions WHERE expires_at <= ?1").bind(NOW).first<{ n: number }>();
    expect(remaining?.n).toBe(0);
  });
});

describe("tap counter", () => {
  it("counts only the served revision of an unsuspended ACTIVE or LOST card; a delayed increment after wipe changes nothing", async () => {
    const { cardId, ctx, credential } = await ownedCard({ active: true });
    expect(await incrementTapCount(env.DB, cardId, 2)).toBe(true);
    expect(await incrementTapCount(env.DB, cardId, 1)).toBe(false);
    expect((await readOwnerCard(env.DB, ctx))?.tapCount).toBe(1);
    expect((await readOwnerCard(env.DB, ctx))?.revision).toBe(2);

    await wipeCard(env.DB, ctx, { revision: 2, authEpoch: credential.authEpoch });
    expect(await incrementTapCount(env.DB, cardId, 2)).toBe(false);
    expect(await incrementTapCount(env.DB, cardId, 3)).toBe(false); // UNCLAIMED is never counted

    const suspended = await ownedCard({ active: true });
    await recordEvent(sql, { kind: "CARD_SUSPENDED", cardId: suspended.cardId, reason: "ABUSE_REPORT" });
    expect(await incrementTapCount(env.DB, suspended.cardId, 3)).toBe(false);
  });
});
