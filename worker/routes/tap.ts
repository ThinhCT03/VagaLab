import { normalizeCardId } from "../../shared/card-id";
import { checkDestinationUrl } from "../../shared/destination-url";
import { incrementTapCount, readResolution } from "../db/cards";
import { htmlResponse } from "../http/responses";
import { renderNotFoundPage, renderUnavailablePage } from "../templates/pages";

/**
 * Public card resolution, GET or HEAD /t/{id} (docs/API.md "Public resolution"). NFC and the QR
 * on the card carry this same URL, so the Worker cannot and does not tell them apart.
 *
 *   malformed, unknown, not ISSUED, suspended → generic branded 404
 *   UNCLAIMED                                  → 302 /manage?cardId={id}&setup=1
 *   ACTIVE REDIRECT                            → 302 to the stored destination, revalidated now
 *   ACTIVE BIO, LOST                           → generic 404 until slice 6 serves those pages
 *   database failure                           → 503 page; nothing stale is ever served
 *
 * Only the stored destination is used; the query string is ignored. The best-effort open counter
 * is incremented after a successful GET redirect only (not HEAD, setup, errors), in waitUntil and
 * only for the revision that was served, so a delayed increment after an edit or wipe changes
 * nothing. It counts URL opens, not physical taps or people.
 */
const TAP_PATH = /^\/t\/([^/]+)$/;

export async function handleTap(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return htmlResponse(request, renderNotFoundPage(), 405, { Allow: "GET, HEAD" });
  }
  const match = TAP_PATH.exec(new URL(request.url).pathname);
  const cardId = match?.[1] === undefined ? null : normalizeCardId(decodeSegment(match[1]));
  if (cardId === null) return notFound(request);

  const db = env.DB as D1Database | undefined;
  if (!db || typeof db.prepare !== "function") return unavailable(request);
  let resolution: Awaited<ReturnType<typeof readResolution>>;
  try {
    resolution = await readResolution(db, cardId);
  } catch {
    console.error("tap_unavailable");
    return unavailable(request);
  }

  switch (resolution.kind) {
    case "SETUP":
      return redirect(request, `/manage?cardId=${resolution.cardId}&setup=1`);
    case "REDIRECT": {
      // Revalidate on every redirect: a stored value that no longer passes the policy is not followed.
      const destination = checkDestinationUrl(resolution.targetUrl, ownHosts(env));
      if (!destination.ok || destination.url !== resolution.targetUrl) {
        console.error("tap_destination_refused");
        return notFound(request);
      }
      if (request.method === "GET") {
        ctx.waitUntil(
          incrementTapCount(db, resolution.cardId, resolution.revision).then(
            () => undefined,
            () => console.error("tap_count_failed"),
          ),
        );
      }
      return redirect(request, destination.url);
    }
    default:
      return notFound(request);
  }
}

/** The app's own host, refused as a destination like VagaLab's domains (no loops back into /t/). */
function ownHosts(env: Env): string[] {
  try {
    return [new URL(String(env.APP_ORIGIN)).hostname];
  } catch {
    return [];
  }
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
}

function notFound(request: Request): Response {
  return htmlResponse(request, renderNotFoundPage(), 404);
}

function unavailable(request: Request): Response {
  return htmlResponse(request, renderUnavailablePage(), 503, { "Retry-After": "30" });
}

/** 302 with the private headers: never cached, no referrer passed on to the destination. */
function redirect(request: Request, location: string): Response {
  const response = htmlResponse(request, "", 302, { Location: location });
  response.headers.delete("Content-Type");
  return response;
}
