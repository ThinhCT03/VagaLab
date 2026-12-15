import type { ApiErrorCode } from "../../shared/api-error";

/**
 * Request checks for state-changing API calls (docs/API.md "Conventions", docs/SECURITY.md):
 * exact Origin, JSON media type, a 16 KiB body cap, UTF-8, an object with exactly the expected
 * keys and no duplicate keys. Failures carry an API error code only; values are never echoed.
 */

export const MAX_JSON_BYTES = 16 * 1024;

export type RequestFailure = { ok: false; code: ApiErrorCode; field?: string };

/** Writes require the exact configured Origin. Missing, "null" and any other origin are rejected. */
export function hasAllowedOrigin(request: Request, appOrigin: string): boolean {
  const origin = request.headers.get("Origin");
  return origin !== null && origin === appOrigin;
}

/** application/json, optionally with charset=utf-8 and nothing else. */
function isJsonMediaType(value: string | null): boolean {
  if (value === null) return false;
  const [type, ...params] = value.split(";").map((part) => part.trim().toLowerCase());
  if (type !== "application/json") return false;
  return params.every((param) => param === "charset=utf-8" || param === 'charset="utf-8"');
}

/** Reads at most `limit` bytes. Returns null when the body is larger, without buffering the rest. */
async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  const declared = request.headers.get("Content-Length");
  if (declared !== null && (!/^[0-9]+$/.test(declared) || Number(declared) > limit)) return null;
  if (request.body === null) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Parses a JSON object body: JSON media type, at most 16 KiB, valid UTF-8, an object, no
 * duplicate keys. Keys are not checked; callers that choose keys by a field (PUT actions) use
 * `hasExactKeys` afterwards.
 */
export async function readJsonBody(request: Request): Promise<{ ok: true; value: Record<string, unknown> } | RequestFailure> {
  if (!isJsonMediaType(request.headers.get("Content-Type"))) return { ok: false, code: "UNSUPPORTED_MEDIA" };
  const bytes = await readCapped(request, MAX_JSON_BYTES);
  if (bytes === null) return { ok: false, code: "TOO_LARGE" };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return { ok: false, code: "INVALID_REQUEST" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, code: "INVALID_REQUEST" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ok: false, code: "INVALID_REQUEST" };
  if (hasDuplicateKeys(text)) return { ok: false, code: "INVALID_REQUEST" };
  return { ok: true, value: parsed as Record<string, unknown> };
}

/** All of `keys` present as own properties and nothing else. */
export function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const present = Object.keys(value);
  return present.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

/**
 * Parses a JSON object body whose keys must be exactly `keys` (all required, no others, no
 * duplicates). Field values are returned unvalidated: callers check each one before use.
 */
export async function readJsonObject<const K extends string>(
  request: Request,
  keys: readonly K[],
): Promise<{ ok: true; value: Record<K, unknown> } | RequestFailure> {
  const body = await readJsonBody(request);
  if (!body.ok) return body;
  if (!hasExactKeys(body.value, keys)) return { ok: false, code: "INVALID_REQUEST" };
  return { ok: true, value: body.value as Record<K, unknown> };
}

/**
 * An empty body: no bytes at all. Used by logout, whose contract has no body. A missing
 * Content-Type is fine; any content is rejected so a request cannot smuggle parameters.
 */
export async function requireEmptyBody(request: Request): Promise<RequestFailure | null> {
  const bytes = await readCapped(request, 0);
  return bytes === null ? { ok: false, code: "INVALID_REQUEST" } : null;
}

/**
 * True when any JSON object in `text` (already known to be valid JSON) repeats a key.
 * JSON.parse keeps the last duplicate silently, so the raw text is scanned. Keys are compared
 * after unescaping, so "pin" and "pin" count as the same key.
 */
export function hasDuplicateKeys(text: string): boolean {
  // Stack of key sets for open containers; null marks an array.
  const stack: (Set<string> | null)[] = [];
  let expectKey = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{") {
      stack.push(new Set());
      expectKey = true;
    } else if (c === "[") {
      stack.push(null);
      expectKey = false;
    } else if (c === "}" || c === "]") {
      stack.pop();
      expectKey = false;
    } else if (c === ",") {
      expectKey = stack.at(-1) instanceof Set;
    } else if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      if (expectKey) {
        const key = JSON.parse(text.slice(i, j + 1)) as string;
        const keys = stack.at(-1);
        if (keys instanceof Set) {
          if (keys.has(key)) return true;
          keys.add(key);
        }
        expectKey = false;
      }
      i = j;
    }
  }
  return false;
}
