#!/usr/bin/env node
/**
 * Offline checks before any staging step (docs/STAGING.md). Reads local files only: it never
 * contacts Cloudflare, reads no secret value and changes nothing.
 *
 *   npm run staging:preflight                       check wrangler.staging.jsonc, migrations and the build
 *   ... -- --config <file>                          check another staging config (used by tests)
 *   ... -- --skip-build                             leave out the static export check
 *
 * Exit 0 when every check passes, 1 otherwise. The placeholders in the committed
 * wrangler.staging.jsonc make it fail until the account values are filled in, by design.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMigrations } from "./migrations-lock.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
const configPath = path.resolve(root, option("--config") ?? "wrangler.staging.jsonc");
const skipBuild = args.includes("--skip-build");

const LOCAL_PLACEHOLDER_IDS = /^00000000-0000-4000-8000-0000000000[0-9a-f]{2}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUIRED_SECRETS = ["PIN_PEPPER_V1", "RATE_LIMIT_KEY"];

/** JSONC to JSON: drops // and /* *\/ comments outside strings and trailing commas. */
function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (inString) {
      out += char;
      if (char === "\\") out += text[++i] ?? "";
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
      out += char;
    } else if (char === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (char === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else {
      out += char;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

const results = [];
const check = (ok, label, detail) => results.push({ ok: Boolean(ok), label, detail });

function newestMtime(dir) {
  let newest = 0;
  if (!existsSync(dir)) return newest;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    newest = Math.max(newest, entry.isDirectory() ? newestMtime(full) : statSync(full).mtimeMs);
  }
  return newest;
}

if (!existsSync(configPath)) {
  console.error(`staging preflight: ${path.relative(root, configPath)} not found`);
  process.exit(1);
}
const raw = readFileSync(configPath, "utf8");
const config = parseJsonc(raw);
const local = parseJsonc(readFileSync(path.join(root, "wrangler.jsonc"), "utf8"));

// Account values filled in.
const placeholders = raw.match(/REPLACE_WITH_[A-Z0-9_]+/g) ?? [];
check(placeholders.length === 0, "account values filled in", placeholders.length ? `still to replace: ${[...new Set(placeholders)].join(", ")}` : "no placeholders left");

// Separate from local and from any production name.
check(typeof config.name === "string" && config.name.endsWith("-staging") && config.name !== local.name, "Worker name is a staging name", String(config.name));
check(config.env === undefined, "no nested environments", "staging is its own file; production is not defined here");
check(config.workers_dev === false && config.preview_urls === false, "workers.dev and preview URLs off", "only the custom domain serves staging");

// Origin and route agree.
let origin = null;
try {
  origin = new URL(String(config.vars?.APP_ORIGIN));
} catch {
  origin = null;
}
const routes = Array.isArray(config.routes) ? config.routes : [];
const domains = routes.filter((route) => route && route.custom_domain === true).map((route) => route.pattern);
check(origin !== null && origin.protocol === "https:" && origin.pathname === "/" && !origin.port, "APP_ORIGIN is a bare https origin", String(config.vars?.APP_ORIGIN));
check(origin !== null && domains.length === 1 && domains[0] === origin.hostname, "the one custom domain matches APP_ORIGIN", domains.join(", ") || "no custom domain");
check(routes.length === domains.length, "no zone routes besides the custom domain", `${routes.length} route(s)`);
check(origin !== null && origin.hostname !== "vagalab.vn" && origin.hostname !== "www.vagalab.vn", "not the production hostname", origin?.hostname ?? "-");

// D1.
const databases = Array.isArray(config.d1_databases) ? config.d1_databases : [];
const db = databases.find((entry) => entry.binding === "DB");
const localDb = (local.d1_databases ?? []).find((entry) => entry.binding === "DB");
check(databases.length === 1 && db !== undefined, "exactly one D1 binding named DB", `${databases.length} binding(s)`);
check(db && /staging/.test(db.database_name ?? ""), "D1 database name says staging", db?.database_name ?? "-");
check(db && UUID.test(db.database_id ?? "") && !LOCAL_PLACEHOLDER_IDS.test(db.database_id) && db.database_id !== localDb?.database_id, "D1 database ID is a real, non-local ID", db && UUID.test(db.database_id ?? "") ? "set" : "missing or placeholder");
check(db && db.migrations_dir === "migrations", "migrations come from ./migrations", db?.migrations_dir ?? "-");

// Secrets are declared, never present as plain vars.
const required = config.secrets?.required ?? [];
check(REQUIRED_SECRETS.every((name) => required.includes(name)), "secrets declared as required", required.join(", "));
const leaked = Object.keys(config.vars ?? {}).filter((name) => /PEPPER|KEY|SECRET|TOKEN|PASSWORD/i.test(name));
check(leaked.length === 0, "no secret-like names in vars", leaked.join(", ") || "none");

// Same runtime settings as the locally verified Worker.
check(config.main === local.main && config.compatibility_date === local.compatibility_date, "same entry and compatibility date as local", `${config.main} · ${config.compatibility_date}`);
check(JSON.stringify(config.assets?.run_worker_first) === JSON.stringify(local.assets?.run_worker_first), "same Worker-first routes as local", JSON.stringify(config.assets?.run_worker_first));

// The local config stays local-only.
check(local.routes === undefined && local.env === undefined && LOCAL_PLACEHOLDER_IDS.test(localDb?.database_id ?? ""), "wrangler.jsonc is still local-only", "no routes, no environments, placeholder D1 ID");

// Migrations match the lock.
const lock = JSON.parse(readFileSync(path.join(root, "migrations.lock.json"), "utf8")).migrations;
const actual = readMigrations(path.join(root, "migrations"));
check(JSON.stringify(lock) === JSON.stringify(actual), "migrations match migrations.lock.json", actual.map((entry) => entry.name).join(", "));

// The static export is newer than its sources.
if (!skipBuild) {
  const assetsDir = path.resolve(path.dirname(configPath), config.assets?.directory ?? "./out");
  const index = path.join(assetsDir, "index.html");
  const built = existsSync(index) ? statSync(index).mtimeMs : 0;
  const sources = Math.max(...["src", "shared", "public"].map((dir) => newestMtime(path.join(root, dir))));
  check(built > 0 && built >= sources, "static export is newer than src, shared and public", built ? (built >= sources ? "fresh" : "stale: run npm run build") : `no ${path.relative(root, index)}`);
}

let failed = 0;
for (const { ok, label, detail } of results) {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${detail ? ` · ${detail}` : ""}`);
}
console.log(failed === 0 ? "\nstaging preflight passed. Nothing was contacted or changed." : `\nstaging preflight: ${failed} check(s) failed. Nothing was contacted or changed.`);
process.exit(failed === 0 ? 0 : 1);
