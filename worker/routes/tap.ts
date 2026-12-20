import { publicLinks } from "../../shared/bio";
import { normalizeCardId } from "../../shared/card-id";
import { checkDestinationUrl } from "../../shared/destination-url";
import type { PublicResolution } from "../../shared/dto";
import { isE164 } from "../../shared/phone";
import { incrementTapCount, readResolution } from "../db/cards";
import { attachmentResponse, htmlResponse } from "../http/responses";
import { renderBioPage, renderLostPage } from "../templates/card-pages";
import { pageLocale } from "../templates/document";
import { renderNotFoundPage, renderUnavailablePage } from "../templates/pages";
import { renderVCard } from "../vcard";

/**
 * Public card resolution, GET or HEAD /t/{id} (docs/API.md "Public resolution"). NFC and the QR
 * on the card carry this same URL, so the Worker cannot and does not tell them apart.
 *
 *   malformed, unknown, not ISSUED, suspended → generic branded 404
 *   UNCLAIMED                                  → 302 /manage?cardId={id}&setup=1
 *   ACTIVE REDIRECT                            → 302 to the stored destination, revalidated now
 *   ACTIVE BIO                                 → 200 profile page with the links that still pass
 *   LOST                                       → 200 recovery page: note and phone only
 *   database failure                           → 503 page; nothing stale is ever served
 *
 * /t/{id}/contact.vcf?v={revision} serves the vCard of an ACTIVE BIO card at exactly that
 * revision, so a copied link stops working after any edit, Lost or wipe.
 *
 * ?lang=en shows VagaLab's own labels in English (Vietnamese otherwise); it never changes what is
 * served or where a card leads. Apart from these two parameters the query string is ignored. The best-effort open counter is incremented
 * after a successful GET of the main URL in ACTIVE or LOST only (not HEAD, setup, downloads,
 * errors), in waitUntil and only for the revision that was served, so a delayed increment after an
 * edit or wipe changes nothing. It counts URL opens, not physical taps or people.
 */
const TAP_PATH = /^\/t\/([^/]+)(\/contact\.vcf)?$/;

export async function handleTap(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return htmlResponse(request, renderNotFoundPage(), 405, { Allow: "GET, HEAD" });
  }
  const url = new URL(request.url);
  const match = TAP_PATH.exec(url.pathname);
  const cardId = match?.[1] === undefined ? null : normalizeCardId(decodeSegment(match[1]));
  if (cardId === null) return notFound(request);

  const db = env.DB as D1Database | undefined;
  if (!db || typeof db.prepare !== "function") return unavailable(request);
  let resolution: PublicResolution;
  try {
    resolution = await readResolution(db, cardId);
  } catch {
    console.error("tap_unavailable");
    return unavailable(request);
  }
  if (match?.[2] !== undefined) return contactCard(request, env, resolution, url.searchParams.getAll("v"));

  const counted = (served: { cardId: string; revision: number }, response: Response): Response => {
    if (request.method === "GET") {
      ctx.waitUntil(
        incrementTapCount(db, served.cardId, served.revision).then(
          () => undefined,
          () => console.error("tap_count_failed"),
        ),
      );
    }
    return response;
  };

  const locale = pageLocale(url);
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
      return counted(resolution, redirect(request, destination.url));
    }
    case "BIO": {
      const links = allowedLinks(env, resolution);
      const { cardId, revision, bio } = resolution;
      return counted(resolution, htmlResponse(request, renderBioPage({ cardId, revision, bio, links, locale }), 200));
    }
    case "LOST":
      // The only value that becomes a tel: link. The API stores E.164 only; anything else is a fault.
      if (!isE164(resolution.lostPhone)) {
        console.error("tap_phone_refused");
        return notFound(request);
      }
      return counted(resolution, htmlResponse(request, renderLostPage({ cardId: resolution.cardId, lostPhone: resolution.lostPhone, lostNote: resolution.lostNote, locale }), 200));
    default:
      return notFound(request);
  }
}

/** Only the current revision of an ACTIVE BIO card; every other case is the generic 404. */
function contactCard(request: Request, env: Env, resolution: PublicResolution, versions: readonly string[]): Response {
  if (resolution.kind !== "BIO" || versions.length !== 1 || versions[0] !== String(resolution.revision)) return notFound(request);
  const { displayName, role } = resolution.bio;
  const urls = allowedLinks(env, resolution).map((link) => link.url);
  return attachmentResponse(request, renderVCard({ displayName, role, urls }), "text/vcard; charset=utf-8", `vagalab-${resolution.cardId}.vcf`);
}

/** Bio links revalidated for this request. A link that no longer passes is left out, not followed. */
function allowedLinks(env: Env, resolution: Extract<PublicResolution, { kind: "BIO" }>) {
  const links = publicLinks(resolution.bio.links, ownHosts(env));
  if (links.length !== resolution.bio.links.length) console.error("tap_link_refused");
  return links;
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
  return htmlResponse(request, renderNotFoundPage(pageLocale(new URL(request.url))), 404);
}

function unavailable(request: Request): Response {
  return htmlResponse(request, renderUnavailablePage(pageLocale(new URL(request.url))), 503, { "Retry-After": "30" });
}

/** 302 with the private headers: never cached, no referrer passed on to the destination. */
function redirect(request: Request, location: string): Response {
  const response = htmlResponse(request, "", 302, { Location: location });
  response.headers.delete("Content-Type");
  return response;
}
