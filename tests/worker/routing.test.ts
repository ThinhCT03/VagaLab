import { describe, expect, it } from "vitest";
import { env, exports } from "cloudflare:workers";
import worker from "../../worker/index";
import { testContext } from "./auth-helpers";

const ORIGIN = "http://localhost:8787";

function incoming(path: string): Request<unknown, IncomingRequestCfProperties> {
  // Direct handler calls expect an incoming request; tests construct a plain one without edge metadata.
  return new Request(`${ORIGIN}${path}`) as unknown as Request<unknown, IncomingRequestCfProperties>;
}

function fetchWorker(path: string, init?: RequestInit): Promise<Response> {
  return exports.default.fetch(new Request(`${ORIGIN}${path}`, init));
}

function expectPrivateHeaders(response: Response): void {
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
}

describe("GET /api/health", () => {
  it("returns ok against the migrated local D1", async () => {
    const response = await fetchWorker("/api/health");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expectPrivateHeaders(response);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("answers HEAD with headers only", async () => {
    const response = await fetchWorker("/api/health", { method: "HEAD" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("rejects other methods with 405 and Allow", async () => {
    const response = await fetchWorker("/api/health", { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
    expect(await response.json()).toEqual({ error: { code: "METHOD_NOT_ALLOWED" } });
  });

  it("fails closed when a secret is missing", async () => {
    const response = await worker.fetch(incoming("/api/health"), { ...env, PIN_PEPPER_V1: "" }, testContext());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "TEMPORARILY_UNAVAILABLE" } });
  });

  it("fails closed when the database is unreachable or unmigrated", async () => {
    const failingDb = {
      prepare: () => ({
        all: () => Promise.reject(new Error("D1_ERROR: no such table: cards")),
      }),
    } as unknown as D1Database;
    const response = await worker.fetch(incoming("/api/health"), { ...env, DB: failingDb }, testContext());
    expect(response.status).toBe(503);
    expectPrivateHeaders(response);
    expect(await response.json()).toEqual({ error: { code: "TEMPORARILY_UNAVAILABLE" } });
  });
});

describe("other Worker routes", () => {
  it("returns JSON 404 for unknown API paths", async () => {
    const response = await fetchWorker("/api/does-not-exist");
    expect(response.status).toBe(404);
    expectPrivateHeaders(response);
    expect(await response.json()).toEqual({ error: { code: "NOT_FOUND" } });
  });

  it("returns the generic branded 404 for tap paths until resolution ships", async () => {
    const response = await fetchWorker("/t/8X92AZ");
    expect(response.status).toBe(404);
    expectPrivateHeaders(response);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-inline");
    const body = await response.text();
    expect(body).toContain("Không tìm thấy trang");
    expect(body).not.toContain("8X92AZ");
  });

  it("serves a body-less HEAD for tap paths", async () => {
    const response = await fetchWorker("/t/8X92AZ", { method: "HEAD" });
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  });
});
