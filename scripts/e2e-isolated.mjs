#!/usr/bin/env node
/**
 * `npm run test:e2e` through the isolated build (scripts/isolated-build.mjs): builds .build/site/out
 * and runs the normal Playwright suite against it with --config .build/wrangler.jsonc. Use it when
 * the root .next or out folders cannot be rewritten (see docs/handoff, "build-folder permissions").
 * Same tests, same isolated .wrangler/e2e-state, same fresh synthetic secrets. Extra arguments go
 * to Playwright; --no-build reuses the existing isolated export.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const playwrightArgs = args.filter((arg) => arg !== "--no-build");

function run(command, commandArgs, env = process.env, shell = false) {
  return spawnSync(command, commandArgs, { cwd: root, env, stdio: "inherit", shell }).status ?? 1;
}

let status = 0;
if (!args.includes("--no-build")) status = run(process.execPath, [path.join(root, "scripts", "isolated-build.mjs")]);
if (status === 0) {
  status = run("npx", ["playwright", "test", ...playwrightArgs], { ...process.env, VAGALAB_E2E_WRANGLER_CONFIG: ".build/wrangler.jsonc" }, process.platform === "win32");
}
process.exit(status);
