import { readRuntimeConfig } from "../config";
import { jsonError, jsonResponse, methodNotAllowedJson } from "../http/responses";

const ALLOWED = ["GET", "HEAD"] as const;

/**
 * GET /api/health · readiness probe documented in docs/API.md.
 * 200 only when bindings and secrets are valid and the migrated schema is reachable on the primary.
 * Returns no row data and no reason for failure.
 */
export async function handleHealth(request: Request, env: Env): Promise<Response> {
  if (!ALLOWED.includes(request.method as (typeof ALLOWED)[number])) return methodNotAllowedJson(request, ALLOWED);

  const config = readRuntimeConfig(env);
  if (!config) {
    console.error("health_check_failed", "config");
    return jsonError(request, "TEMPORARILY_UNAVAILABLE");
  }

  try {
    // Fails if the cards table is missing; LIMIT 0 reads no rows.
    await config.db.prepare("SELECT card_id FROM cards LIMIT 0").all();
  } catch {
    console.error("health_check_failed", "db");
    return jsonError(request, "TEMPORARILY_UNAVAILABLE");
  }

  return jsonResponse(request, { status: "ok" });
}
