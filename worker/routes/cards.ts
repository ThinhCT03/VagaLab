import { normalizeCardId } from "../../shared/card-id";
import { CURRENT_CONSENT_VERSION, checkDestinationUrl } from "../../shared/destination-url";
import { isValidPinFormat } from "../../shared/pin";
import { nowSeconds, presentedSession } from "../auth/context";
import { clearedSessionCookie } from "../auth/cookie";
import { checkPin } from "../auth/pin-check";
import { limiterSource, reservePinCheck } from "../auth/rate-limit";
import { type RuntimeConfig } from "../config";
import { derivePinVerifier, PIN_SCHEME_V1, SCRYPT_V1 } from "../crypto/pin-verifier";
import { changePin, type MutationError, type MutationResult, type OwnerContext, readOwnerCard, saveDestination, wipeCard } from "../db/cards";
import { readCredential } from "../db/credentials";
import { hasAllowedOrigin, hasExactKeys, readJsonBody, readJsonObject } from "../http/request";
import { jsonError, jsonResponse, methodNotAllowedJson, noContent } from "../http/responses";
import { rateLimited, withConfig, withCookie } from "./auth";

/**
 * Owner card routes (docs/API.md "Owner endpoints"):
 *   GET  /api/cards/{id}             the owner DTO of the session's own card
 *   PUT  /api/cards/{id}             SAVE with mode REDIRECT (slice 5) → 200 {revision, status}
 *   POST /api/cards/{id}/change-pin  {revision, currentPin, newPin} → 204, all sessions end
 *   POST /api/cards/{id}/wipe        {revision, currentPin, confirm: true} → 204, all sessions end
 *
 * {id} must be the session's card: another ID, valid or not, answers 404 exactly like an unknown
 * card. SAVE with mode BIO and the LOST_ON / LOST_OFF actions are refused with 422 until slice 6.
 */
const CARD_PATH = /^\/api\/cards\/([^/]+)(\/change-pin|\/wipe)?$/;
const SAVE_KEYS = ["revision", "action", "mode", "targetUrl", "consentAccepted", "consentVersion"] as const;

export async function handleCards(request: Request, env: Env, pathname: string): Promise<Response> {
  const match = CARD_PATH.exec(pathname);
  if (!match) return jsonError(request, "NOT_FOUND");
  // The path ID must already be canonical; nothing is normalized or redirected.
  const cardId = match[1] !== undefined && normalizeCardId(match[1]) === match[1] ? match[1] : null;
  if (match[2] === "/change-pin" || match[2] === "/wipe") {
    if (request.method !== "POST") return methodNotAllowedJson(request, ["POST"]);
    const handler = match[2] === "/wipe" ? wipeOwnCard : changeOwnPin;
    return withConfig(request, env, (req, config) => handler(req, config, cardId));
  }
  if (request.method === "PUT") return withConfig(request, env, (req, config) => updateOwnCard(req, config, cardId));
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowedJson(request, ["GET", "HEAD", "PUT"]);
  return withConfig(request, env, (req, config) => readOwnCard(req, config, cardId));
}

/** 401 for no live session (clearing a stale cookie), 404 for a card that is not the session's. */
type Owner = { error: Response } | { ctx: OwnerContext };

async function ownSession(request: Request, config: RuntimeConfig, cardId: string | null, now: number): Promise<Owner> {
  const presented = await presentedSession(config.db, request, now);
  if (presented.kind !== "LIVE") {
    const response = jsonError(request, "SESSION_REQUIRED");
    return { error: presented.kind === "STALE" || presented.hadCookie ? withCookie(response, clearedSessionCookie()) : response };
  }
  if (cardId === null || presented.session.cardId !== cardId) return { error: jsonError(request, "NOT_FOUND") };
  return { ctx: { tokenHash: presented.tokenHash, cardId, now } };
}

async function readOwnCard(request: Request, config: RuntimeConfig, cardId: string | null): Promise<Response> {
  const now = nowSeconds();
  const owner = await ownSession(request, config, cardId, now);
  if ("error" in owner) return owner.error;
  const card = await readOwnerCard(config.db, owner.ctx);
  // The session died between the two reads.
  if (card === null) return withCookie(jsonError(request, "SESSION_REQUIRED"), clearedSessionCookie());
  return jsonResponse(request, card);
}

/**
 * SAVE (slice 5: REDIRECT only). The destination is canonicalised by the shared URL policy, with
 * the app's own host refused as well as VagaLab's domains. Consent must be accepted with the
 * current version on every save. The guarded UPDATE activates an UNCLAIMED card; authentication
 * alone never does.
 */
async function updateOwnCard(request: Request, config: RuntimeConfig, cardId: string | null): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const body = await readJsonBody(request);
  if (!body.ok) return jsonError(request, body.code);
  const now = nowSeconds();
  const owner = await ownSession(request, config, cardId, now);
  if ("error" in owner) return owner.error;

  const value = body.value;
  if (value.action !== "SAVE") {
    // LOST_ON and LOST_OFF arrive with Lost mode in slice 6; nothing is saved meanwhile.
    return jsonError(request, Object.hasOwn(value, "action") ? "INVALID_FIELD" : "INVALID_REQUEST", Object.hasOwn(value, "action") ? "action" : undefined);
  }
  if (value.mode !== "REDIRECT") {
    // BIO arrives in slice 6.
    return jsonError(request, Object.hasOwn(value, "mode") ? "INVALID_FIELD" : "INVALID_REQUEST", Object.hasOwn(value, "mode") ? "mode" : undefined);
  }
  if (!hasExactKeys(value, SAVE_KEYS)) return jsonError(request, "INVALID_REQUEST");
  if (!isRevision(value.revision)) return jsonError(request, "INVALID_FIELD", "revision");
  const destination = checkDestinationUrl(value.targetUrl, [new URL(config.appOrigin).hostname]);
  if (!destination.ok) return jsonError(request, "INVALID_FIELD", "targetUrl");
  if (value.consentAccepted !== true) return jsonError(request, "CONSENT_REQUIRED", "consentAccepted");
  if (value.consentVersion !== CURRENT_CONSENT_VERSION) return jsonError(request, "CONSENT_REQUIRED", "consentVersion");

  const result = await saveDestination(config.db, owner.ctx, {
    revision: value.revision,
    consentVersion: CURRENT_CONSENT_VERSION,
    mode: "REDIRECT",
    targetUrl: destination.url,
  });
  return mutationResponse(request, result, (ok) => jsonResponse(request, { revision: ok.revision, status: ok.status }));
}

async function changeOwnPin(request: Request, config: RuntimeConfig, cardId: string | null): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const body = await readJsonObject(request, ["revision", "currentPin", "newPin"]);
  if (!body.ok) return jsonError(request, body.code);
  const now = nowSeconds();
  const owner = await ownSession(request, config, cardId, now);
  if ("error" in owner) return owner.error;

  const { revision, currentPin, newPin } = body.value;
  if (!isRevision(revision)) return jsonError(request, "INVALID_FIELD", "revision");
  if (!isValidPinFormat(currentPin)) return jsonError(request, "INVALID_FIELD", "currentPin");
  if (!isValidPinFormat(newPin) || newPin === currentPin) return jsonError(request, "INVALID_FIELD", "newPin");

  const verified = await recheckCurrentPin(request, config, owner.ctx, revision, currentPin);
  if ("error" in verified) return verified.error;

  const salt = new Uint8Array(SCRYPT_V1.saltLength);
  crypto.getRandomValues(salt);
  const pinHash = await derivePinVerifier(newPin, salt, config.pinPepperV1);
  // Guarded by the session, the verified revision and the verified epoch in one statement: a
  // concurrent change, wipe or suspension makes it change nothing, so a stale check authorizes nothing.
  const result = await changePin(config.db, owner.ctx, verified.credential, { pinHash, pinSalt: salt, pinScheme: PIN_SCHEME_V1, pepperVersion: 1 });
  // Every session, this one included, ended with the epoch bump.
  return mutationResponse(request, result, () => withCookie(noContent(), clearedSessionCookie()));
}

/**
 * Wipe (docs/SPEC.md owner journey 6): current PIN plus confirm: true. Allowed while suspended
 * and never lifts suspension. Content, consent, Lost fields and the counter are cleared, the PIN
 * stays, the epoch bump ends every session.
 */
async function wipeOwnCard(request: Request, config: RuntimeConfig, cardId: string | null): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const body = await readJsonObject(request, ["revision", "currentPin", "confirm"]);
  if (!body.ok) return jsonError(request, body.code);
  const now = nowSeconds();
  const owner = await ownSession(request, config, cardId, now);
  if ("error" in owner) return owner.error;

  const { revision, currentPin, confirm } = body.value;
  if (!isRevision(revision)) return jsonError(request, "INVALID_FIELD", "revision");
  if (!isValidPinFormat(currentPin)) return jsonError(request, "INVALID_FIELD", "currentPin");
  if (confirm !== true) return jsonError(request, "INVALID_FIELD", "confirm");

  const verified = await recheckCurrentPin(request, config, owner.ctx, revision, currentPin);
  if ("error" in verified) return verified.error;
  const result = await wipeCard(config.db, owner.ctx, verified.credential);
  return mutationResponse(request, result, () => withCookie(noContent(), clearedSessionCookie()));
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

/**
 * Current-PIN recheck shared by change-pin and wipe: the login budget is reserved before any
 * KDF work, the client's revision must be the stored one, and the verified revision and epoch
 * are what the guarded write requires afterwards.
 */
async function recheckCurrentPin(
  request: Request,
  config: RuntimeConfig,
  ctx: OwnerContext,
  revision: number,
  currentPin: string,
): Promise<{ error: Response } | { credential: { revision: number; authEpoch: number } }> {
  const reservation = await reservePinCheck(config.db, config.rateLimitKey, { cardId: ctx.cardId, source: limiterSource(request), now: ctx.now });
  if (!reservation.allowed) return { error: rateLimited(request, reservation.retryAfter) };
  const credential = await readCredential(config.db, ctx.cardId);
  if (credential === null) return { error: withCookie(jsonError(request, "SESSION_REQUIRED"), clearedSessionCookie()) };
  if (credential.revision !== revision) return { error: jsonError(request, "REVISION_CONFLICT", "revision") };
  const check = await checkPin(credential, currentPin, { v1: config.pinPepperV1 });
  if (check === "UNSUPPORTED") {
    console.error("auth_unavailable", "credential_version");
    return { error: jsonError(request, "TEMPORARILY_UNAVAILABLE") };
  }
  if (check !== "MATCH") return { error: jsonError(request, "INVALID_CREDENTIALS", "currentPin") };
  return { credential: { revision: credential.revision, authEpoch: credential.authEpoch } };
}

function mutationResponse(request: Request, result: MutationResult, onSuccess: (ok: { revision: number; status: string }) => Response): Response {
  return result.ok ? onSuccess(result) : mutationError(request, result.error);
}

function mutationError(request: Request, error: MutationError): Response {
  const response = jsonError(request, error);
  return error === "SESSION_REQUIRED" ? withCookie(response, clearedSessionCookie()) : response;
}
