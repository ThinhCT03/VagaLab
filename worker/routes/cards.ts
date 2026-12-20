import { checkBio, checkText, LOST_NOTE_LIMITS } from "../../shared/bio";
import { normalizeCardId } from "../../shared/card-id";
import { CURRENT_CONSENT_VERSION, checkDestinationUrl } from "../../shared/destination-url";
import type { BioProfile } from "../../shared/dto";
import { normalizePhone } from "../../shared/phone";
import { isValidPinFormat } from "../../shared/pin";
import { nowSeconds, presentedSession } from "../auth/context";
import { clearedSessionCookie } from "../auth/cookie";
import { checkPin } from "../auth/pin-check";
import { limiterSource, reservePinCheck } from "../auth/rate-limit";
import { type RuntimeConfig } from "../config";
import { derivePinVerifier, PIN_SCHEME_V1, SCRYPT_V1 } from "../crypto/pin-verifier";
import {
  changePin,
  disableLost,
  enableLost,
  type MutationError,
  type MutationResult,
  type OwnerContext,
  readOwnerCard,
  saveDestination,
  wipeCard,
} from "../db/cards";
import { readCredential } from "../db/credentials";
import { hasAllowedOrigin, hasExactKeys, readJsonBody, readJsonObject } from "../http/request";
import { jsonError, jsonResponse, methodNotAllowedJson, noContent } from "../http/responses";
import { rateLimited, withConfig, withCookie } from "./auth";

/**
 * Owner card routes (docs/API.md "Owner endpoints"):
 *   GET  /api/cards/{id}             the owner DTO of the session's own card
 *   PUT  /api/cards/{id}             SAVE (REDIRECT or BIO), LOST_ON, LOST_OFF → 200 {revision, status}
 *   POST /api/cards/{id}/change-pin  {revision, currentPin, newPin} → 204, all sessions end
 *   POST /api/cards/{id}/wipe        {revision, currentPin, confirm: true} → 204, all sessions end
 *
 * {id} must be the session's card: another ID, valid or not, answers 404 exactly like an unknown
 * card. Bank details (bio.vietQr) are refused with 422 until VietQR is released.
 */
const CARD_PATH = /^\/api\/cards\/([^/]+)(\/change-pin|\/wipe)?$/;
const SAVE_REDIRECT_KEYS = ["revision", "action", "mode", "targetUrl", "consentAccepted", "consentVersion"] as const;
const SAVE_BIO_KEYS = ["revision", "action", "mode", "bio", "consentAccepted", "consentVersion"] as const;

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

/** One complete destination or one Lost action. The action decides which keys are allowed. */
async function updateOwnCard(request: Request, config: RuntimeConfig, cardId: string | null): Promise<Response> {
  if (!hasAllowedOrigin(request, config.appOrigin)) return jsonError(request, "ORIGIN_REJECTED");
  const body = await readJsonBody(request);
  if (!body.ok) return jsonError(request, body.code);
  const now = nowSeconds();
  const owner = await ownSession(request, config, cardId, now);
  if ("error" in owner) return owner.error;

  const value = body.value;
  switch (value.action) {
    case "SAVE":
      return saveOwnDestination(request, config, owner.ctx, value);
    case "LOST_ON":
      return turnLostOn(request, config, owner.ctx, value);
    case "LOST_OFF":
      return turnLostOff(request, config, owner.ctx, value);
    default:
      return unknownChoice(request, value, "action");
  }
}

/**
 * SAVE replaces the whole destination. Every URL goes through the shared policy, with the app's
 * own host refused as well as VagaLab's domains. Consent must be accepted with the current version
 * on every save. The guarded UPDATE activates an UNCLAIMED card; authentication alone never does.
 */
async function saveOwnDestination(request: Request, config: RuntimeConfig, ctx: OwnerContext, value: Record<string, unknown>): Promise<Response> {
  if (value.mode !== "REDIRECT" && value.mode !== "BIO") return unknownChoice(request, value, "mode");
  if (!hasExactKeys(value, value.mode === "BIO" ? SAVE_BIO_KEYS : SAVE_REDIRECT_KEYS)) return jsonError(request, "INVALID_REQUEST");
  if (!isRevision(value.revision)) return jsonError(request, "INVALID_FIELD", "revision");

  const ownHosts = [new URL(config.appOrigin).hostname];
  let content: { mode: "REDIRECT"; targetUrl: string } | { mode: "BIO"; bio: BioProfile };
  if (value.mode === "BIO") {
    const check = checkBio(value.bio, ownHosts);
    if (!check.ok) return check.kind === "SHAPE" ? jsonError(request, "INVALID_REQUEST") : jsonError(request, "INVALID_FIELD", check.field);
    content = { mode: "BIO", bio: check.bio };
  } else {
    const destination = checkDestinationUrl(value.targetUrl, ownHosts);
    if (!destination.ok) return jsonError(request, "INVALID_FIELD", "targetUrl");
    content = { mode: "REDIRECT", targetUrl: destination.url };
  }
  if (value.consentAccepted !== true) return jsonError(request, "CONSENT_REQUIRED", "consentAccepted");
  if (value.consentVersion !== CURRENT_CONSENT_VERSION) return jsonError(request, "CONSENT_REQUIRED", "consentVersion");

  const result = await saveDestination(config.db, ctx, { revision: value.revision, consentVersion: CURRENT_CONSENT_VERSION, ...content });
  return mutationResponse(request, result, (ok) => jsonResponse(request, { revision: ok.revision, status: ok.status }));
}

/**
 * LOST_ON hides the destination and publishes the recovery phone, from ACTIVE or to replace the
 * details while LOST. Publishing the number needs its own confirmation every time.
 */
async function turnLostOn(request: Request, config: RuntimeConfig, ctx: OwnerContext, value: Record<string, unknown>): Promise<Response> {
  const keys = ["revision", "action", "lostPhone", "publishPhone"];
  if (!hasExactKeys(value, Object.hasOwn(value, "lostNote") ? [...keys, "lostNote"] : keys)) return jsonError(request, "INVALID_REQUEST");
  if (!isRevision(value.revision)) return jsonError(request, "INVALID_FIELD", "revision");
  const lostPhone = normalizePhone(value.lostPhone);
  if (lostPhone === null) return jsonError(request, "INVALID_FIELD", "lostPhone");
  let lostNote: string | null = null;
  if (Object.hasOwn(value, "lostNote")) {
    const note = checkText(value.lostNote, LOST_NOTE_LIMITS);
    if (!note.ok) return jsonError(request, "INVALID_FIELD", "lostNote");
    lostNote = note.value;
  }
  if (value.publishPhone !== true) return jsonError(request, "CONSENT_REQUIRED", "publishPhone");
  const result = await enableLost(config.db, ctx, { revision: value.revision, lostPhone, lostNote });
  return mutationResponse(request, result, (ok) => jsonResponse(request, { revision: ok.revision, status: ok.status }));
}

/** LOST_OFF restores the retained destination and removes the phone and note in the same write. */
async function turnLostOff(request: Request, config: RuntimeConfig, ctx: OwnerContext, value: Record<string, unknown>): Promise<Response> {
  if (!hasExactKeys(value, ["revision", "action"])) return jsonError(request, "INVALID_REQUEST");
  if (!isRevision(value.revision)) return jsonError(request, "INVALID_FIELD", "revision");
  const result = await disableLost(config.db, ctx, { revision: value.revision });
  return mutationResponse(request, result, (ok) => jsonResponse(request, { revision: ok.revision, status: ok.status }));
}

/** 400 when the discriminating key is missing, 422 when its value is not one the API knows. */
function unknownChoice(request: Request, value: Record<string, unknown>, key: "action" | "mode"): Response {
  return Object.hasOwn(value, key) ? jsonError(request, "INVALID_FIELD", key) : jsonError(request, "INVALID_REQUEST");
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
