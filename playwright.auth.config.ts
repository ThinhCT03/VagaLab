import { defineConfig, devices } from "@playwright/test";

/**
 * Owner-authentication E2E (slice 4). Run through `npm run test:e2e:auth`, which creates a
 * temporary operator home and isolated D1 with issued synthetic cards, writes the preview config
 * and .dev.vars there, and passes their paths in VAGALAB_AUTH_E2E_*. Two `wrangler dev` instances
 * open the same database so the limiter can be tested across instances. Nothing here touches the
 * user's .wrangler states or the preview on 8787.
 */
const config = process.env.VAGALAB_AUTH_E2E_CONFIG;
const state = process.env.VAGALAB_AUTH_E2E_STATE;
if (!config || !state || !process.env.VAGALAB_AUTH_E2E_FIXTURE) {
  throw new Error("Run the auth E2E through `npm run test:e2e:auth` (scripts/e2e-auth.mjs), which prepares the synthetic database.");
}

const firstPort = Number(process.env.VAGALAB_AUTH_PORT ?? 8789);

const server = (port: number) => ({
  command: `npx wrangler dev --config "${config}" --port ${port} --persist-to "${state}" --show-interactive-dev-session=false`,
  url: `http://localhost:${port}/api/health`,
  reuseExistingServer: false,
  timeout: 120_000,
  // Wrangler's request log goes to the output, which scripts/e2e-auth.mjs checks for leaks.
  stdout: "pipe" as const,
  env: { WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" },
});

export default defineConfig({
  testDir: "tests/e2e-auth",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${firstPort}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile-360",
      testIgnore: "**/multi-instance.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, hasTouch: true },
    },
    {
      name: "desktop-1280",
      testIgnore: "**/multi-instance.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    // Runs alone after the browser projects: the only writes through the second instance.
    { name: "multi-instance", testMatch: "**/multi-instance.spec.ts", dependencies: ["mobile-360", "desktop-1280"] },
  ],
  webServer: [server(firstPort), server(firstPort + 1)],
});
