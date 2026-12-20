import { API_ERROR_STATUS, type ApiErrorBody, type ApiErrorCode } from "../../shared/api-error";
import { WORKER_CSS_HASH } from "../templates/styles";

/** Required on every API and tap response (docs/API.md). */
const PRIVATE_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

export const WORKER_HTML_CSP = [
  "default-src 'none'",
  `style-src '${WORKER_CSS_HASH}'`,
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

function withPrivateHeaders(extra: Record<string, string>): Headers {
  const headers = new Headers(PRIVATE_HEADERS);
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return headers;
}

/** HEAD responses carry GET headers without a body. */
function bodyFor(request: Request, body: string): string | null {
  return request.method === "HEAD" ? null : body;
}

export function jsonResponse(request: Request, payload: unknown, status = 200): Response {
  return new Response(bodyFor(request, JSON.stringify(payload)), {
    status,
    headers: withPrivateHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

/** 204 with the private headers and no body. */
export function noContent(): Response {
  return new Response(null, { status: 204, headers: withPrivateHeaders({}) });
}

export function jsonError(request: Request, code: ApiErrorCode, field?: string): Response {
  const body: ApiErrorBody = { error: field ? { code, field } : { code } };
  return jsonResponse(request, body, API_ERROR_STATUS[code]);
}

export function methodNotAllowedJson(request: Request, allow: readonly string[]): Response {
  const response = jsonError(request, "METHOD_NOT_ALLOWED");
  response.headers.set("Allow", allow.join(", "));
  return response;
}

/** A file download: private, never cached, never sniffed or rendered inline. */
export function attachmentResponse(request: Request, body: string, contentType: string, filename: string): Response {
  return new Response(bodyFor(request, body), {
    status: 200,
    headers: withPrivateHeaders({ "Content-Type": contentType, "Content-Disposition": `attachment; filename="${filename}"` }),
  });
}

export function htmlResponse(request: Request, body: string, status: number, extra: Record<string, string> = {}): Response {
  return new Response(bodyFor(request, body), {
    status,
    headers: withPrivateHeaders({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": WORKER_HTML_CSP,
      "X-Frame-Options": "DENY",
      ...extra,
    }),
  });
}
