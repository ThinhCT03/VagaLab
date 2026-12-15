import { env, exports } from "cloudflare:workers";
import { expect } from "vitest";
import type { OperatorEventKind } from "../../shared/card-state";
import { manifestSha256 } from "../../shared/manifest";
import type { Statement } from "../../scripts/operator/db/port";
import { cardEventStatement, importStatements, reconcileStatement } from "../../scripts/operator/db/queries";
import { decodeHexSecret, derivePinVerifier } from "../../worker/crypto/pin-verifier";
import { nextCardIds } from "../fixtures/cards";

/**
 * Slice 4 test support in workerd. Cards are created through the operator tooling's own SQL
 * (import, reconcile, QA, issue, suspend, retire), with verifiers derived from this run's random
 * PIN_PEPPER_V1 binding, so login runs the real scrypt-v1 path. Synthetic data only.
 */
export const ORIGIN = "http://localhost:8787";
const ACTOR = "op-synthetic";

export type Lifecycle = "ISSUED" | "SUSPENDED" | "PROVISIONED" | "QUARANTINED" | "RETIRED";
export type SeededCard = { cardId: string; pin: string; lifecycle: Lifecycle };

function pepper(): Uint8Array {
  const bytes = decodeHexSecret(env.PIN_PEPPER_V1);
  if (!bytes) throw new Error("test PIN_PEPPER_V1 binding is missing");
  return bytes;
}

async function run(statements: readonly Statement[]): Promise<void> {
  await env.DB.batch(
    statements.map((s) => env.DB.prepare(s.sql).bind(...s.params.map((p) => (p instanceof Uint8Array ? p.slice().buffer : p)))),
  );
}

let batchNumber = 0;

/** One reconciled synthetic batch whose cards end in the requested lifecycles, with known PINs. */
export async function seedCards(specs: readonly { pin: string; lifecycle: Lifecycle }[]): Promise<SeededCard[]> {
  const batchId = `B0-${7000 + ++batchNumber + Math.floor(Math.random() * 900) * 10}`;
  const cardIds = nextCardIds(specs.length);
  const cards = await Promise.all(
    specs.map(async (spec, i) => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      return { cardId: cardIds[i] as string, salt, verifier: await derivePinVerifier(spec.pin, salt, pepper()) };
    }),
  );
  const manifest = await manifestSha256({ batchId, sku: "VL-SC1", hwRevision: "1.0", cardIds: [...cardIds].sort() });
  await run(
    importStatements({
      batchId,
      sku: "VL-SC1",
      hwRevision: "1.0",
      hwLabel: "Signature NFC Card rev 1.0 (synthetic local)",
      manifestSha256: manifest,
      pinScheme: "scrypt-v1",
      pepperVersion: 1,
      actor: ACTOR,
      cards: [...cards].sort((a, b) => a.cardId.localeCompare(b.cardId)),
    }),
  );
  await run([reconcileStatement(batchId, ACTOR)]);
  const event = (kind: OperatorEventKind, cardId: string, reason: string | null = null) =>
    cardEventStatement({ kind, batchId, cardId, actor: ACTOR, reasonCode: reason });
  for (const [i, spec] of specs.entries()) {
    const cardId = cardIds[i] as string;
    if (spec.lifecycle === "PROVISIONED") continue;
    if (spec.lifecycle === "QUARANTINED") {
      await run([event("QA_FAILED", cardId, "NFC_NO_READ")]);
      continue;
    }
    await run([event("QA_PASSED", cardId), event("CARD_ISSUED", cardId)]);
    if (spec.lifecycle === "SUSPENDED") await run([event("CARD_SUSPENDED", cardId, "SECURITY_REVIEW")]);
    if (spec.lifecycle === "RETIRED") await run([event("CARD_RETIRED", cardId, "RETURNED")]);
  }
  return specs.map((spec, i) => ({ cardId: cardIds[i] as string, pin: spec.pin, lifecycle: spec.lifecycle }));
}

let ipCounter = 0;
/** A fresh documentation-range source address per call, so tests do not share the per-IP budget. */
export function freshIp(): string {
  ipCounter += 1;
  return `198.51.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
}

export type CallOptions = {
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  cookie?: string | null;
  origin?: string | null;
  contentType?: string | null;
  ip?: string | null;
  headers?: Record<string, string>;
  redirect?: RequestRedirect;
};

export function call(path: string, options: CallOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  const method = options.method ?? (options.body !== undefined || options.rawBody !== undefined ? "POST" : "GET");
  if (options.origin !== null && method !== "GET" && method !== "HEAD") headers.set("Origin", options.origin ?? ORIGIN);
  if (options.cookie) headers.set("Cookie", options.cookie);
  if (options.ip !== null) headers.set("CF-Connecting-IP", options.ip ?? freshIp());
  let body: BodyInit | undefined = options.rawBody;
  if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (options.contentType !== null) headers.set("Content-Type", options.contentType ?? "application/json");
  } else if (options.contentType) headers.set("Content-Type", options.contentType);
  return exports.default.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body, redirect: options.redirect ?? "manual" }));
}

export function login(cardId: string, pin: string, options: CallOptions = {}): Promise<Response> {
  return call("/api/auth/verify-pin", { body: { cardId, pin }, ...options });
}

/** "name=value" from the session Set-Cookie header, ready for a Cookie header. */
export function sessionCookieFrom(response: Response): string {
  const header = response.headers.get("Set-Cookie");
  expect(header).toMatch(/^__Host-vagalab_session=[A-Za-z0-9_-]{43};/);
  return (header as string).split(";")[0] as string;
}

export async function loginCookie(card: SeededCard, ip = freshIp()): Promise<string> {
  const response = await login(card.cardId, card.pin, { ip });
  expect(response.status).toBe(200);
  return sessionCookieFrom(response);
}

export async function errorCode(response: Response): Promise<string | undefined> {
  const body = (await response.json()) as { error?: { code?: string } };
  return body.error?.code;
}

export function expectPrivate(response: Response): void {
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
}

export function expectClearedCookie(response: Response): void {
  expect(response.headers.get("Set-Cookie")).toBe("__Host-vagalab_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0");
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
}

/** Digest of a "name=value" cookie, as stored in sessions.token_hash. */
export async function cookieDigest(cookie: string): Promise<Uint8Array> {
  const value = cookie.slice(cookie.indexOf("=") + 1);
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=";
  return sha256(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
}

export async function sessionRows(cardId: string): Promise<number> {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM sessions WHERE card_id = ?1").bind(cardId).first<{ n: number }>();
  return row?.n ?? 0;
}

/** For direct worker.fetch calls: collects waitUntil promises so a test can await them. */
export function testContext(): ExecutionContext & { settle: () => Promise<void> } {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil: (promise: Promise<unknown>) => void pending.push(promise),
    passThroughOnException: () => {},
    settle: async () => {
      await Promise.allSettled(pending);
    },
  } as unknown as ExecutionContext & { settle: () => Promise<void> };
}

/** A plain Request typed as an incoming one, for direct worker.fetch calls (no edge metadata). */
export function incoming(url: string, init?: RequestInit): Request<unknown, IncomingRequestCfProperties> {
  return new Request(url, init) as unknown as Request<unknown, IncomingRequestCfProperties>;
}
