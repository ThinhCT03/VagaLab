#!/usr/bin/env node
/**
 * Slice 4 owner-authentication E2E against an integrated local preview with real synthetic cards.
 *
 *   npm run test:e2e:auth                 build, then run tests/e2e-auth
 *   npm run test:e2e:auth -- --isolated   build and serve the isolated export (.build/site/out)
 *   ... --no-build                        reuse the existing export
 *   ... --serve                           set everything up and keep the preview running for manual
 *                                         testing (prints the fixture path); stop with Ctrl+C
 *   ... --keep                            keep the temporary directory afterwards
 *   VAGALAB_AUTH_PORT=8799 (environment)  use 8799 and 8800 instead of 8789 and 8790, for example
 *                                         while a --serve preview is running
 *   other arguments go to Playwright
 *
 * Every run uses a new temporary directory outside the repository:
 *   home/        operator home (marker, synthetic pepper, artifact key) via VAGALAB_OPERATOR_HOME
 *   state/       isolated local D1 created by `operator init`; the preview opens the same file
 *   wrangler.jsonc + .dev.vars   preview config: placeholder operator database ID, absolute paths,
 *                the batch's synthetic pepper and a fresh limiter key (secrets stay out of argv)
 *   inserts.csv, fixture.json    synthetic card IDs and PINs for the browser tests
 *
 * The synthetic batch goes through the real operator workflow: init → issue (plan, import,
 * reconcile) → inserts → qa → issue-card → suspend. The user's .wrangler states, operator home and
 * preview are never touched. The directory is removed at the end unless --keep or --serve.
 *
 * The Playwright and Wrangler output (Wrangler's request log included) is captured and checked:
 * the run fails if any synthetic PIN or session cookie value appears in it.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const isolated = flag("--isolated");
const serveOnly = flag("--serve");
const keep = flag("--keep") || serveOnly;
const playwrightArgs = args.filter((arg) => !["--isolated", "--no-build", "--serve", "--keep"].includes(arg));

export const AUTH_PORT = Number(process.env.VAGALAB_AUTH_PORT ?? 8789);
export const SECOND_PORT = AUTH_PORT + 1;
if (!Number.isInteger(AUTH_PORT) || AUTH_PORT < 1024 || AUTH_PORT > 65534) throw new Error("VAGALAB_AUTH_PORT must be a port from 1024 to 65534");
const PROJECTS = ["mobile-360", "desktop-1280"];
const PER_PROJECT = ["flow", "wrong", "limit", "mismatch", "keyboard", "suspended", "storage", "redirect", "editor", "bio", "lost"];
const SHARED_ISSUED = ["multi", "retired"];
const SHARED_HELD = ["quarantined", "provisioned"];

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...options });
  return result.status ?? 1;
}

/** Runs the operator CLI; its output never contains PINs. Throws with the output on failure. */
function operator(env, ...commandArgs) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", "operator", "cli.ts"), ...commandArgs], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    throw new Error(`operator ${commandArgs[0]} exited with ${result.status}`);
  }
}

function forward(p) {
  return p.split(path.sep).join("/");
}

/** The repository's wrangler.jsonc re-rooted at absolute paths, on the isolated operator database. */
function writePreviewConfig(dir, assetsDir) {
  const text = readFileSync(path.join(root, "wrangler.jsonc"), "utf8");
  const replacements = [
    ['"main": "worker/index.ts"', `"main": "${forward(path.join(root, "worker", "index.ts"))}"`],
    ['"directory": "./out"', `"directory": "${forward(assetsDir)}"`],
    ['"migrations_dir": "migrations"', `"migrations_dir": "${forward(path.join(root, "migrations"))}"`],
    // Same placeholder ID the operator tooling gives its isolated database, so both open one file.
    ['"database_id": "00000000-0000-4000-8000-000000000000"', '"database_id": "00000000-0000-4000-8000-000000000003"'],
    ['"APP_ORIGIN": "http://localhost:8787"', `"APP_ORIGIN": "http://localhost:${AUTH_PORT}"`],
  ];
  let config = text;
  for (const [from, to] of replacements) {
    if (!config.includes(from)) throw new Error(`wrangler.jsonc no longer contains ${from}; update scripts/e2e-auth.mjs`);
    config = config.replace(from, to);
  }
  writeFileSync(path.join(dir, "wrangler.jsonc"), `// Generated by scripts/e2e-auth.mjs. Local synthetic test only; never deploy.\n${config}`);
}

/** Runs a command, mirroring its output, and returns the full text for the leak check. */
function runCaptured(command, commandArgs, env) {
  return new Promise((resolve) => {
    const child = spawn(command, commandArgs, { cwd: root, env, shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    const collect = (stream, target) =>
      stream.on("data", (chunk) => {
        text += chunk.toString("utf8");
        target.write(chunk);
      });
    collect(child.stdout, process.stdout);
    collect(child.stderr, process.stderr);
    child.on("close", (code) => resolve({ status: code ?? 1, text }));
  });
}

/** Any synthetic PIN (as a separate 6-digit number) or session cookie value in the run's output. */
function findLeaks(text, cards) {
  const leaks = [];
  for (const card of cards) {
    if (new RegExp(`(?<![0-9])${card.pin}(?![0-9])`).test(text)) leaks.push(`PIN of ${card.cardId}`);
  }
  if (/__Host-vagalab_session=[A-Za-z0-9_-]{43}/.test(text)) leaks.push("a session cookie value");
  return leaks;
}

function removeTemp(dir) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    console.log(`Removed temporary test directory ${dir}`);
  } catch (error) {
    console.error(`Could not remove ${dir} (${error.code ?? error.message}). It holds only synthetic test data; delete it by hand.`);
  }
}

let status = 0;
if (!flag("--no-build")) {
  status = isolated ? run(process.execPath, [path.join(root, "scripts", "isolated-build.mjs")], { shell: false }) : run("npm", ["run", "build"]);
  if (status !== 0) process.exit(status);
}
const assetsDir = isolated ? path.join(root, ".build", "site", "out") : path.join(root, "out");
if (!existsSync(path.join(assetsDir, "manage.html")) && !existsSync(path.join(assetsDir, "manage", "index.html"))) {
  console.error(`No static export with /manage in ${assetsDir}. Build first.`);
  process.exit(4);
}

const temp = mkdtempSync(path.join(os.tmpdir(), "vagalab-auth-e2e-"));
const home = path.join(temp, "home");
const state = path.join(temp, "state");
const operatorEnv = { ...process.env, VAGALAB_OPERATOR_HOME: home };
console.log(`Temporary synthetic test directory: ${temp}`);

try {
  const batch = `B0-${randomInt(8000, 9000)}`;
  const issued = PROJECTS.length * PER_PROJECT.length + SHARED_ISSUED.length;
  const count = issued + SHARED_HELD.length;

  operator(operatorEnv, "init", "--state", state);
  operator(operatorEnv, "issue", "--sku", "VL-SC1", "--revision", "1.0", "--count", String(count), "--batch", batch, "--state", state);
  const insertsFile = path.join(temp, "inserts.csv");
  operator(operatorEnv, "inserts", "--batch", batch, "--decrypt-to", insertsFile, "--state", state);
  const cards = readFileSync(insertsFile, "utf8")
    .split("\n")
    .filter((line) => /^[0-9A-Z]{6},[0-9]{6}$/.test(line))
    .map((line) => {
      const [cardId, pin] = line.split(",");
      return { cardId, pin };
    });
  if (cards.length !== count) throw new Error(`expected ${count} activation inserts, found ${cards.length}`);

  const issuedCards = cards.slice(0, issued);
  const [quarantined, provisioned] = cards.slice(issued);
  const ids = (list) => list.map((card) => card.cardId).join(",");
  operator(operatorEnv, "qa", "--batch", batch, "--card", ids(issuedCards), "--result", "pass", "--state", state);
  operator(operatorEnv, "issue-card", "--batch", batch, "--card", ids(issuedCards), "--state", state);
  operator(operatorEnv, "qa", "--batch", batch, "--card", quarantined.cardId, "--result", "fail", "--reason", "NFC_NO_READ", "--state", state);

  const fixture = { origin: `http://localhost:${AUTH_PORT}`, secondOrigin: `http://localhost:${SECOND_PORT}`, projects: {}, shared: {} };
  let next = 0;
  for (const project of PROJECTS) {
    fixture.projects[project] = {};
    for (const role of PER_PROJECT) fixture.projects[project][role] = issuedCards[next++];
  }
  for (const role of SHARED_ISSUED) fixture.shared[role] = issuedCards[next++];
  fixture.shared.quarantined = quarantined;
  fixture.shared.provisioned = provisioned;

  const suspended = PROJECTS.map((project) => fixture.projects[project].suspended.cardId).join(",");
  operator(operatorEnv, "suspend", "--batch", batch, "--card", suspended, "--reason", "SECURITY_REVIEW", "--state", state);
  operator(operatorEnv, "retire", "--batch", batch, "--card", fixture.shared.retired.cardId, "--reason", "RETURNED", "--yes", "--state", state);

  const fixtureFile = path.join(temp, "fixture.json");
  writeFileSync(fixtureFile, `${JSON.stringify(fixture, null, 2)}\n`, { mode: 0o600 });

  writePreviewConfig(temp, assetsDir);
  const pepper = readFileSync(path.join(home, "keys", "pepper-v1.hex"), "utf8").trim();
  writeFileSync(path.join(temp, ".dev.vars"), `PIN_PEPPER_V1=${pepper}\nRATE_LIMIT_KEY=${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });

  const childEnv = {
    ...process.env,
    VAGALAB_AUTH_E2E_DIR: temp,
    VAGALAB_AUTH_E2E_FIXTURE: fixtureFile,
    VAGALAB_AUTH_E2E_CONFIG: path.join(temp, "wrangler.jsonc"),
    VAGALAB_AUTH_E2E_STATE: state,
    VAGALAB_AUTH_PORT: String(AUTH_PORT),
  };
  console.log(`Synthetic batch ${batch}: ${issued} issued (2 suspended, 1 retired), 1 quarantined, 1 provisioned.`);

  if (serveOnly) {
    console.log(`\nServing http://localhost:${AUTH_PORT}/manage on the isolated synthetic database.`);
    console.log(`Card IDs and PINs: ${fixtureFile} (synthetic; delete ${temp} when done). Ctrl+C stops.\n`);
    const server = spawn(
      "npx",
      ["wrangler", "dev", "--config", childEnv.VAGALAB_AUTH_E2E_CONFIG, "--port", String(AUTH_PORT), "--persist-to", state, "--show-interactive-dev-session=false"],
      { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...childEnv, WRANGLER_SEND_METRICS: "false" } },
    );
    await new Promise((resolve) => server.on("exit", resolve));
  } else {
    const output = await runCaptured("npx", ["playwright", "test", "--config", "playwright.auth.config.ts", ...playwrightArgs], childEnv);
    status = output.status;
    const leaks = findLeaks(output.text, cards);
    if (leaks.length > 0) {
      console.error(`\nLeak check FAILED: ${leaks.join("; ")}`);
      status = status === 0 ? 1 : status;
    } else {
      console.log("\nLeak check passed: no synthetic PIN or session token in the Playwright or Wrangler output.");
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  status = 1;
} finally {
  if (keep) console.log(`Kept ${temp} (synthetic data only). Delete it when you are done.`);
  else removeTemp(temp);
}
process.exit(status);
