import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Screenshot capture for manual design review. Not part of CI or `npm run test:e2e`.
export default defineConfig({
  ...base,
  testDir: "tests/visual",
  fullyParallel: false,
  workers: 2,
  projects: [{ name: "visual", use: { browserName: "chromium", deviceScaleFactor: 1 } }],
});
