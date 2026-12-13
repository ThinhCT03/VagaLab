import { htmlResponse } from "../http/responses";
import { renderNotFoundPage } from "../templates/pages";

/**
 * /t/* placeholder for slice 1. Card resolution arrives in slice 5; until then every tap path
 * returns the generic branded 404, which is also the contract for malformed, absent or suspended IDs.
 */
export function handleTap(request: Request): Response {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return htmlResponse(request, renderNotFoundPage(), 405, { Allow: "GET, HEAD" });
  }
  return htmlResponse(request, renderNotFoundPage(), 404);
}
