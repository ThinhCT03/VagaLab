#!/usr/bin/env node
/**
 * Inquiry state B check (sales closed, verified channel configured) without touching real config.
 *
 * 1. Builds the static export with a synthetic Zalo URL and an invalid Messenger URL.
 * 2. Runs tests/e2e/inquiry-channels.spec.ts (and, with --screenshots, the inquiry and /b2b visual captures).
 * 3. Always rebuilds the normal export afterwards, so out/ never keeps the synthetic channel.
 *
 * With --isolated the same steps use the isolated build (.build/site/out, scripts/isolated-build.mjs)
 * for hosts where the root .next or out folders cannot be rewritten.
 *
 * The synthetic values are placeholders, not VagaLab's channels. Extra arguments go to Playwright.
 */
import { spawnSync } from "node:child_process";

const SYNTHETIC = {
  NEXT_PUBLIC_ZALO_URL: "https://zalo.me/0000000000",
  // Plain HTTP must be rejected, so only the Zalo button may render.
  NEXT_PUBLIC_MESSENGER_URL: "http://m.me/vagalab.example",
  E2E_SYNTHETIC_CHANNELS: "1",
};

const args = process.argv.slice(2);
const screenshots = args.includes("--screenshots");
const isolated = args.includes("--isolated");
const playwrightArgs = args.filter((arg) => arg !== "--screenshots" && arg !== "--isolated");
const build = (env) => (isolated ? run("node", ["scripts/isolated-build.mjs"], env) : run("npm", ["run", "build"], env));

function run(command, commandArgs, env) {
  const result = spawnSync(command, commandArgs, { stdio: "inherit", env, shell: process.platform === "win32" });
  return result.status ?? 1;
}

function normalEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(SYNTHETIC)) delete env[key];
  return env;
}

const syntheticEnv = { ...process.env, ...SYNTHETIC, ...(isolated ? { VAGALAB_E2E_WRANGLER_CONFIG: ".build/wrangler.jsonc" } : {}) };
let status = build(syntheticEnv);
if (status === 0) {
  status = run("npx", ["playwright", "test", "tests/e2e/inquiry-channels.spec.ts", ...playwrightArgs], syntheticEnv);
}
if (status === 0 && screenshots) {
  status = run(
    "npx",
    [
      "playwright",
      "test",
      "--config",
      "playwright.visual.config.ts",
      "tests/visual/inquiry.spec.ts",
      "tests/visual/supporting.spec.ts",
      "--grep",
      "channels",
    ],
    syntheticEnv,
  );
}

console.log(`\nRebuilding the normal export so ${isolated ? ".build/site/out" : "out/"} holds the shipped configuration…`);
const restore = build(normalEnv());
if (restore !== 0) console.error(`Normal rebuild failed: run \`npm run ${isolated ? "build:isolated" : "build"}\` before previewing.`);
process.exit(status !== 0 ? status : restore);
