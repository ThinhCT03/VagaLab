import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Integrated local preview: static export + Worker + local D1 on one origin.
// Uses its own persisted D1 state and fresh synthetic secrets, separate from `npm run preview`.
const PORT = 8788;
const ORIGIN = `http://localhost:${PORT}`;
const STATE = ".wrangler/e2e-state";
const pepper = randomBytes(32).toString("hex");
// Set by scripts/e2e-isolated.mjs to serve the isolated export (.build/site/out) instead of out/.
const wranglerConfig = process.env.VAGALAB_E2E_WRANGLER_CONFIG ? ` --config ${process.env.VAGALAB_E2E_WRANGLER_CONFIG}` : "";
const rateLimitKey = randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: ORIGIN,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile-360", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 } } },
    { name: "desktop-1280", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command:
      `npx wrangler d1 migrations apply DB --local${wranglerConfig} --persist-to ${STATE} && ` +
      `npx wrangler dev${wranglerConfig} --port ${PORT} --persist-to ${STATE} --show-interactive-dev-session=false ` +
      `--var APP_ORIGIN:${ORIGIN} --var PIN_PEPPER_V1:${pepper} --var RATE_LIMIT_KEY:${rateLimitKey}`,
    url: `${ORIGIN}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" },
  },
});
