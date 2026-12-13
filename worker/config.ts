import { decodeHexSecret } from "./crypto/pin-verifier";

export type RuntimeConfig = {
  appOrigin: string;
  pinPepperV1: Uint8Array;
  rateLimitKey: Uint8Array;
  db: D1Database;
};

/** Loose view of the environment: bindings may be absent in a misconfigured deployment. */
type UncheckedEnv = Partial<Record<keyof Env, unknown>>;

/**
 * Validates bindings and secrets. Any missing or malformed value yields null so routes fail closed.
 * The reason is never returned to clients.
 */
export function readRuntimeConfig(env: UncheckedEnv): RuntimeConfig | null {
  const db = env.DB as D1Database | undefined;
  if (!db || typeof db.prepare !== "function") return null;

  const appOrigin = parseExactOrigin(env.APP_ORIGIN);
  if (!appOrigin) return null;

  const pinPepperV1 = decodeHexSecret(env.PIN_PEPPER_V1);
  const rateLimitKey = decodeHexSecret(env.RATE_LIMIT_KEY);
  if (!pinPepperV1 || !rateLimitKey) return null;
  // The two keys must be independent values.
  if (bytesEqual(pinPepperV1, rateLimitKey)) return null;

  return { appOrigin, pinPepperV1, rateLimitKey, db };
}

function parseExactOrigin(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const isLocalHttp = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !isLocalHttp) return null;
  // APP_ORIGIN must be an exact origin: no path, query, fragment or credentials.
  return url.origin === value ? url.origin : null;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
  return true;
}
