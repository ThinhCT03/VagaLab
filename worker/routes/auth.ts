import { normalizeCardId } from "../../shared/card-id";
import type { SessionDto } from "../../shared/dto";
import { isValidPinFormat } from "../../shared/pin";
import { nowSeconds, presentedSession } from "../auth/context";
import { clearedSessionCookie, SESSION_TTL_SECONDS, sessionCookie } from "../auth/cookie";
import { checkPin } from "../auth/pin-check";
import { limiterSource, reservePinCheck } from "../auth/rate-limit";
import { newSessionToken } from "../auth/session-token";
import { type RuntimeConfig, readRuntimeConfig } from "../config";
import { readCredential } from "../db/credentials";
import { createSession, revokeSession } from "../db/sessions";
import { hasAllowedOrigin, readJsonObject, requireEmptyBody } from "../http/request";
import { jsonError, jsonResponse, methodNotAllowedJson, noContent } from "../http/responses";

/**
 * Owner authentication (docs/API.md "Owner endpoints", docs/SECURITY.md):
 *   POST /api/auth/verify-pin  {cardId, pin} → 200 {cardId, expiresAt} and a fresh session cookie
 *   GET  /api/auth/session     → 200 {cardId, expiresAt} or 401; never extends the session
 *   POST /api/auth/logout      → 204, revokes the presented session, clears the cookie; idempotent
 *
 * Unknown IDs, cards that are not ISSUED and wrong PINs all answer 401 INVALID_CREDENTIALS after
 * the same scrypt work. Suspended ISSUED cards may sign in (docs/SPEC.md: login, logout, PIN
 * change and wipe stay available while suspended). Nothing here logs an ID, PIN, token or digest.
 */

export async function handleAuth(request: Request, env: Env, pathname: string): Promise<Response> {
  switch (pathname) {
    case "/api/auth/verify-pin":
      return request.method === "POST" ? withConfig(request, env, verifyPin) : methodNotAllowedJson(request, ["POST"]);
    case "/api/auth/session":
      return request.method === "GET" || request.method === "HEAD"
        ? withConfig(request, env, currentSession)
        : methodNotAllowedJson(request, ["GET", "HEAD"]);
    case "/api/auth/logout":
      return request.method === "POST" ? withConfig(request, env, logout) : methodNotAllowedJson(request, ["POST"]);
    default:
      return jsonError(request, "NOT_FOUND");
  }
}

type Handler = (request: Request, config: RuntimeConfig) => Promise<Response>;

/** Fails closed with 503 when a binding or secret is missing or malformed, or D1 throws. */
export async function withConfig(request: Request, env: Env, handler: Handler): Promise<Response> {
  const config = readRuntimeConfig(env);
  if (!config) {
    console.error("auth_unavailable", "config");
    return jsonError(request, "TEMPORARILY_UNAVAILABLE");
  }
  try {
    return await handler(request, config);
  } catch (error) {
    // D1 or KDF failure. No values, no stack, no message: a fixed label and a coarse class.
    console.error("auth_unavailable", "runtime", failureClass(error));
    return jsonError(request, "TEMPORARILY_UNAVAILABLE");
  }
}

/**
 * A fixed word describing a failure, for diagnosis without logging any message text (D1 messages
 * can quote SQL). Only these words are ever logged.
 */
export function failureClass(error: unknown): "db_busy" | "db_constraint" | "db_shape" | "db_other" | "other" {
  if (!(error instanceof Error)) return "other";
  if (error.name === "DbShapeError") return "db_shape";
  const message = error.message;
  if (/SQLITE_BUSY|database is locked/i.test(message)) return "db_busy";
  if (/constraint|SQLITE_CONSTRAINT/i.test(message)) return "db_constraint";
  if (/D1_|SQLITE/i.test(message)) return "db_other";
  return "other";
}

export function withCookie(response: Response, cookie: string): Response {
  response.headers.append("Set-Cookie", cookie);
  return response;
}

export function rateLimited(request: Request, retryAfter: number): Response {
  const response = jsonError(request, "RATE_LIMITED");
  response.headers.set("Retry-After", String(retryAfter));
  return response;
}

async function verifyPin(request: Request, config: RuntimeConfig): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const body = await readJsonObject(request, ["cardId", "pin"]);
  if (!body.ok) return jsonError(request, body.code);
  const cardId = normalizeCardId(body.value.cardId);
  if (cardId === null) return jsonError(request, "INVALID_FIELD", "cardId");
  const pin = body.value.pin;
  if (!isValidPinFormat(pin)) return jsonError(request, "INVALID_FIELD", "pin");

  const now = nowSeconds();
  // Limit before any credential read or KDF work, for unknown IDs too.
  const reservation = await reservePinCheck(config.db, config.rateLimitKey, { cardId, source: limiterSource(request), now });
  if (!reservation.allowed) return rateLimited(request, reservation.retryAfter);

  const credential = await readCredential(config.db, cardId);
  const check = await checkPin(credential, pin, { v1: config.pinPepperV1 });
  if (check === "UNSUPPORTED") {
    console.error("auth_unavailable", "credential_version");
    return jsonError(request, "TEMPORARILY_UNAVAILABLE");
  }
  if (check !== "MATCH" || credential === null) return jsonError(request, "INVALID_CREDENTIALS");

  // A fresh token every time: a session ID chosen or seen before login is never promoted.
  const presented = await presentedSession(config.db, request, now);
  const token = newSessionToken();
  const expiresAt = now + SESSION_TTL_SECONDS;
  const created = await createSession(config.db, {
    tokenHash: token.hash,
    cardId,
    authEpoch: credential.authEpoch,
    expiresAt,
    ...(presented.kind === "NONE" ? {} : { replaceTokenHash: presented.tokenHash }),
  });
  // The card changed (PIN change, wipe, suspension or retirement) between the check and the
  // insert: the verified credential is stale, so nothing is granted.
  if (!created) return jsonError(request, "INVALID_CREDENTIALS");

  const payload: SessionDto = { cardId, expiresAt };
  return withCookie(jsonResponse(request, payload), sessionCookie(token.value));
}

async function currentSession(request: Request, config: RuntimeConfig): Promise<Response> {
  const presented = await presentedSession(config.db, request, nowSeconds());
  if (presented.kind === "LIVE") return jsonResponse(request, presented.session);
  const response = jsonError(request, "SESSION_REQUIRED");
  // A cookie that no longer opens anything is removed so the browser stops sending it.
  return presented.kind === "STALE" || presented.hadCookie ? withCookie(response, clearedSessionCookie()) : response;
}

async function logout(request: Request, config: RuntimeConfig): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const empty = await requireEmptyBody(request);
  if (empty !== null) return jsonError(request, empty.code);
  const presented = await presentedSession(config.db, request, nowSeconds());
  // Revoke the exact presented session, live or not; repeating the call is harmless.
  if (presented.kind !== "NONE") await revokeSession(config.db, presented.tokenHash);
  return withCookie(noContent(), clearedSessionCookie());
}
