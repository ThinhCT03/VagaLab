import type { ApiErrorCode } from "@shared/api-error";
import type { BioProfile, OwnerCardDto, SessionDto } from "@shared/dto";

/**
 * Browser calls to the same-origin owner API (docs/API.md). The session lives only in the
 * HttpOnly cookie the Worker sets: nothing here reads, stores or forwards a token, and PINs exist
 * only in the request body of the call that needs them. Responses are reduced to the few outcomes
 * the UI distinguishes; values from the server are never echoed into messages.
 */

export type ApiFailure =
  | { kind: "INVALID_CREDENTIALS"; field?: string }
  | { kind: "SESSION_REQUIRED" }
  | { kind: "RATE_LIMITED"; retryAfter: number }
  | { kind: "REVISION_CONFLICT" }
  | { kind: "CONSENT_REQUIRED"; field?: string }
  | { kind: "SUSPENDED" }
  | { kind: "INVALID_STATE" }
  | { kind: "INVALID_FIELD"; field?: string }
  | { kind: "NOT_FOUND" }
  | { kind: "UNAVAILABLE" }
  | { kind: "NETWORK" }
  | { kind: "UNEXPECTED" };

export type ApiResult<T> = { ok: true; value: T } | { ok: false; failure: ApiFailure };

const JSON_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };

async function send(path: string, init: RequestInit): Promise<Response | null> {
  try {
    return await fetch(path, { ...init, credentials: "same-origin", cache: "no-store", redirect: "error" });
  } catch {
    return null;
  }
}

async function failureOf(response: Response): Promise<ApiFailure> {
  let code: ApiErrorCode | undefined;
  let field: string | undefined;
  try {
    const body = (await response.json()) as { error?: { code?: ApiErrorCode; field?: string } };
    code = body.error?.code;
    field = typeof body.error?.field === "string" ? body.error.field : undefined;
  } catch {
    code = undefined;
  }
  switch (code) {
    case "INVALID_CREDENTIALS":
      return { kind: "INVALID_CREDENTIALS", field };
    case "SESSION_REQUIRED":
      return { kind: "SESSION_REQUIRED" };
    case "RATE_LIMITED": {
      const seconds = Number(response.headers.get("Retry-After"));
      return { kind: "RATE_LIMITED", retryAfter: Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60 };
    }
    case "REVISION_CONFLICT":
      return { kind: "REVISION_CONFLICT" };
    case "CONSENT_REQUIRED":
      return { kind: "CONSENT_REQUIRED", field };
    case "SUSPENDED":
      return { kind: "SUSPENDED" };
    case "INVALID_STATE":
      return { kind: "INVALID_STATE" };
    case "INVALID_FIELD":
      return { kind: "INVALID_FIELD", field };
    case "NOT_FOUND":
      return { kind: "NOT_FOUND" };
    case "TEMPORARILY_UNAVAILABLE":
      return { kind: "UNAVAILABLE" };
    default:
      return response.status >= 500 ? { kind: "UNAVAILABLE" } : { kind: "UNEXPECTED" };
  }
}

async function json<T>(response: Response | null, expected: number): Promise<ApiResult<T>> {
  if (response === null) return { ok: false, failure: { kind: "NETWORK" } };
  if (response.status !== expected) return { ok: false, failure: await failureOf(response) };
  try {
    return { ok: true, value: (await response.json()) as T };
  } catch {
    return { ok: false, failure: { kind: "UNEXPECTED" } };
  }
}

async function empty(response: Response | null): Promise<ApiResult<null>> {
  if (response === null) return { ok: false, failure: { kind: "NETWORK" } };
  if (response.status !== 204) return { ok: false, failure: await failureOf(response) };
  return { ok: true, value: null };
}

export async function fetchSession(): Promise<ApiResult<SessionDto>> {
  return json<SessionDto>(await send("/api/auth/session", { method: "GET", headers: { Accept: "application/json" } }), 200);
}

export async function fetchOwnCard(cardId: string): Promise<ApiResult<OwnerCardDto>> {
  return json<OwnerCardDto>(
    await send(`/api/cards/${encodeURIComponent(cardId)}`, { method: "GET", headers: { Accept: "application/json" } }),
    200,
  );
}

export async function verifyPin(cardId: string, pin: string): Promise<ApiResult<SessionDto>> {
  return json<SessionDto>(await send("/api/auth/verify-pin", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ cardId, pin }) }), 200);
}

export async function logout(): Promise<ApiResult<null>> {
  return empty(await send("/api/auth/logout", { method: "POST" }));
}

export async function changePin(cardId: string, input: { revision: number; currentPin: string; newPin: string }): Promise<ApiResult<null>> {
  return empty(
    await send(`/api/cards/${encodeURIComponent(cardId)}/change-pin`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ revision: input.revision, currentPin: input.currentPin, newPin: input.newPin }),
    }),
  );
}

type Saved = ApiResult<{ revision: number; status: string }>;

async function putCard(cardId: string, body: Record<string, unknown>): Promise<Saved> {
  return json<{ revision: number; status: string }>(
    await send(`/api/cards/${encodeURIComponent(cardId)}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(body) }),
    200,
  );
}

export type SaveContent = { mode: "REDIRECT"; targetUrl: string } | { mode: "BIO"; bio: BioProfile };

/** SAVE replaces the whole destination. The Worker normalises and checks every value again. */
export function saveContent(cardId: string, revision: number, content: SaveContent, consentVersion: string): Promise<Saved> {
  return putCard(cardId, { revision, action: "SAVE", ...content, consentAccepted: true, consentVersion });
}

/** LOST_ON, also used to replace the details while LOST. An empty note is left out. */
export function turnLostOn(cardId: string, input: { revision: number; lostPhone: string; lostNote: string | null }): Promise<Saved> {
  const { revision, lostPhone, lostNote } = input;
  return putCard(cardId, { revision, action: "LOST_ON", lostPhone, publishPhone: true, ...(lostNote === null ? {} : { lostNote }) });
}

export function turnLostOff(cardId: string, revision: number): Promise<Saved> {
  return putCard(cardId, { revision, action: "LOST_OFF" });
}

/** Wipe: current PIN and explicit confirmation. 204 ends every session of the card. */
export async function wipeCard(cardId: string, input: { revision: number; currentPin: string }): Promise<ApiResult<null>> {
  return empty(
    await send(`/api/cards/${encodeURIComponent(cardId)}/wipe`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ revision: input.revision, currentPin: input.currentPin, confirm: true }),
    }),
  );
}
