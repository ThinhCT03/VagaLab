import { htmlResponse, jsonError } from "./http/responses";
import { handleHealth } from "./routes/health";
import { handleTap } from "./routes/tap";
import { renderUnavailablePage } from "./templates/pages";

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isTapPath(pathname: string): boolean {
  return pathname === "/t" || pathname.startsWith("/t/");
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/health") return handleHealth(request, env);
  if (isApiPath(pathname)) return jsonError(request, "NOT_FOUND");
  if (isTapPath(pathname)) return handleTap(request);

  // assets.run_worker_first only sends /api/* and /t/* here; anything else goes to static assets.
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env): Promise<Response> {
    try {
      return await route(request, env);
    } catch {
      // Never expose stack traces or values. Fail closed with a generic outage response.
      console.error("unhandled_worker_error");
      const { pathname } = new URL(request.url);
      return isApiPath(pathname)
        ? jsonError(request, "TEMPORARILY_UNAVAILABLE")
        : htmlResponse(request, renderUnavailablePage(), 503);
    }
  },
} satisfies ExportedHandler<Env>;
