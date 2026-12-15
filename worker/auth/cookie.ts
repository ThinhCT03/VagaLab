/**
 * The owner session cookie (docs/SECURITY.md): __Host-vagalab_session, Secure, HttpOnly,
 * SameSite=Lax, Path=/, no Domain, Max-Age equal to the two-hour absolute session lifetime.
 *
 * The same attributes are used in every environment, local preview included: browsers treat
 * http://localhost as a secure context and accept Secure and __Host- cookies from it (verified
 * with Chromium in tests/e2e). No environment gets a weaker cookie.
 */
export const SESSION_COOKIE = "__Host-vagalab_session";
export const SESSION_TTL_SECONDS = 2 * 60 * 60;

const ATTRIBUTES = "Path=/; Secure; HttpOnly; SameSite=Lax";

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${ATTRIBUTES}; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; ${ATTRIBUTES}; Max-Age=0`;
}

/**
 * The session cookie value from a Cookie header. Returns null when absent or when the name
 * appears more than once (an injected duplicate must not choose which session is used).
 */
export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("Cookie");
  if (header === null) return null;
  let found: string | null = null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== SESSION_COOKIE) continue;
    if (found !== null) return null;
    found = part.slice(eq + 1).trim();
  }
  return found;
}
