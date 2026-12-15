import { readRuntimeConfig } from "./config";
import { htmlResponse, jsonError } from "./http/responses";
import { handleAuth } from "./routes/auth";
import { handleCards } from "./routes/cards";
import { handleHealth } from "./routes/health";
import { handleTap } from "./routes/tap";
import { purgeExpired } from "./scheduled/purge";
import { renderUnavailablePage } from "./templates/pages";

/*
 * Only the default export may live here: workerd treats every named export of the main module as
 * an entrypoint and refuses to start if one is not a handler (a constant, a helper). Helpers that
 * tests need live in their own modules, such as ./scheduled/purge.
 */

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isTapPath(pathname: string): boolean {
  return pathname === "/t" || pathname.startsWith("/t/");
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/health") return handleHealth(request, env);
  if (pathname.startsWith("/api/auth/")) return handleAuth(request, env, pathname);
  if (pathname.startsWith("/api/cards/")) return handleCards(request, env, pathname);
  if (isApiPath(pathname)) return jsonError(request, "NOT_FOUND");
  if (isTapPath(pathname)) return handleTap(request, env, ctx);

  // assets.run_worker_first only sends /api/* and /t/* here; anything else goes to static assets.
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      return await route(request, env, ctx);
    } catch {
      // Never expose stack traces or values. Fail closed with a generic outage response.
      console.error("unhandled_worker_error");
      const { pathname } = new URL(request.url);
      return isApiPath(pathname)
        ? jsonError(request, "TEMPORARILY_UNAVAILABLE")
        : htmlResponse(request, renderUnavailablePage(), 503);
    }
  },

  async scheduled(_controller, env): Promise<void> {
    const config = readRuntimeConfig(env);
    if (!config) {
      console.error("purge_skipped", "config");
      return;
    }
    // Counts only: cleanup lag is visible without logging any identifier.
    const { sessions, limits } = await purgeExpired(config.db, Math.floor(Date.now() / 1000));
    console.log("purge_done", sessions, limits);
  },
} satisfies ExportedHandler<Env>;
