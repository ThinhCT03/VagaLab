// Verify the migrations through the real `wrangler d1 migrations apply --local` path.
//
// Every scenario uses its own fresh temporary directory (config, migrations copy and
// --persist-to state) under the OS temp folder, so the preview state in .wrangler/state and the
// e2e state are never read or changed. Nothing remote is contacted: every command is --local.
// Synthetic data only. The temporary directories are removed at the end.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repoMigrations = resolve(import.meta.dirname, "..", "migrations");
const wranglerBin = resolve(import.meta.dirname, "..", "node_modules", "wrangler", "bin", "wrangler.js");
const migrationFiles = readdirSync(repoMigrations).filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort();
const root = mkdtempSync(join(tmpdir(), "vagalab-migrations-"));
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", CI: "1" };
const failures = [];

const ZERO32 = "zeroblob(32)";
const ZERO16 = "zeroblob(16)";
const SEEDS = {
  UNCLAIMED: [`INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES ('7A7A7A', ${ZERO32}, ${ZERO16})`],
  ACTIVE: [
    `INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version)
     VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')`,
  ],
  LOST: [
    `INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version, lost_phone)
     VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'LOST', 'REDIRECT', 'https://example.com/', 1767225600, 'v1', '+84900000000')`,
  ],
  SESSION: [
    `INSERT INTO cards (card_id, pin_hash, pin_salt, status, mode, target_url, consent_at, consent_version)
     VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')`,
    `INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (${ZERO32}, '7A7A7A', 1, 4102444800)`,
  ],
};

function wrangler(dir, args) {
  // Run Wrangler's own entry point without a shell, so SQL arguments reach it unsplit on Windows.
  const result = spawnSync(process.execPath, [wranglerBin, ...args, "--config", join(dir, "wrangler.jsonc"), "--persist-to", join(dir, "state")], {
    cwd: dir, env, encoding: "utf8",
  });
  return { ok: result.status === 0, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function scenario(name, files) {
  const dir = join(root, name);
  mkdirSync(join(dir, "migrations"), { recursive: true });
  writeFileSync(join(dir, "wrangler.jsonc"), JSON.stringify({
    name: "vagalab-migration-check",
    compatibility_date: "2026-12-01",
    d1_databases: [{ binding: "DB", database_name: "vagalab-migration-check", database_id: "00000000-0000-4000-8000-000000000001", migrations_dir: "migrations" }],
  }));
  for (const file of files) copyFileSync(join(repoMigrations, file), join(dir, "migrations", file));
  return dir;
}

function apply(dir) {
  return wrangler(dir, ["d1", "migrations", "apply", "DB", "--local"]);
}

function query(dir, sql) {
  const { ok, out } = wrangler(dir, ["d1", "execute", "DB", "--local", "--json", "--command", sql]);
  if (!ok) return { ok, out };
  const start = out.indexOf("[");
  return { ok, rows: JSON.parse(out.slice(start))[0]?.results ?? [], out };
}

function schemaSnapshot(dir) {
  const result = query(dir, "SELECT type, name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name");
  return result.ok ? JSON.stringify(result.rows) : `query failed: ${result.out}`;
}

function check(label, condition, detail = "") {
  console.log(`${condition ? "ok  " : "FAIL"} ${label}${detail && !condition ? `\n     ${detail.trim().split("\n").slice(-6).join("\n     ")}` : ""}`);
  if (!condition) failures.push(label);
}

try {
  // 1. Fresh database: every migration applies and every trigger is present.
  const fresh = scenario("fresh", migrationFiles);
  const applied = apply(fresh);
  check("fresh: all migrations apply", applied.ok, applied.out);
  const objects = query(fresh, "SELECT type, count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' GROUP BY type ORDER BY type");
  const expectedTriggers = migrationFiles
    .map((file) => readFileSync(join(repoMigrations, file), "utf8").match(/^CREATE TRIGGER /gm)?.length ?? 0)
    .reduce((sum, n) => sum + n, 0);
  const triggerCount = objects.rows?.find((row) => row.type === "trigger")?.n ?? 0;
  check(`fresh: ${expectedTriggers} triggers loaded`, triggerCount === expectedTriggers, JSON.stringify(objects.rows ?? objects.out));
  const recorded = query(fresh, "SELECT name FROM d1_migrations ORDER BY id");
  check("fresh: d1_migrations records every file", JSON.stringify(recorded.rows?.map((row) => row.name)) === JSON.stringify(migrationFiles), recorded.out);
  // Trigger bodies with several statements must survive Wrangler's statement splitter.
  const lifecycle = [
    "INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'Synthetic check')",
    "INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B2026-99', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))",
    `INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'B2026-99')`,
    "INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-check', 'BATCH_IMPORTED', 'B2026-99')",
    "INSERT INTO operator_events (actor, kind, batch_id) VALUES ('op-check', 'BATCH_RECONCILED', 'B2026-99')",
    "INSERT INTO operator_events (actor, kind, card_id) VALUES ('op-check', 'QA_PASSED', '7A7A7A')",
    "INSERT INTO operator_events (actor, kind, card_id) VALUES ('op-check', 'CARD_ISSUED', '7A7A7A')",
    `INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (${ZERO32}, '7A7A7A', 1, 4102444800)`,
    "INSERT INTO operator_events (actor, kind, card_id, reason_code) VALUES ('op-check', 'CARD_RETIRED', '7A7A7A', 'SYNTHETIC_CHECK')",
  ];
  let lifecycleOk = true;
  for (const sql of lifecycle) {
    const result = query(fresh, sql);
    if (!result.ok) { lifecycleOk = false; check(`fresh: ${sql.slice(0, 60)}`, false, result.out); break; }
  }
  const retired = query(fresh, "SELECT lifecycle, status, auth_epoch, (SELECT count(*) FROM sessions) AS sessions, (SELECT count(*) FROM operator_events) AS events FROM cards");
  check("fresh: event-driven lifecycle runs in D1 (issue, session, retire)", lifecycleOk
    && JSON.stringify(retired.rows) === JSON.stringify([{ lifecycle: "RETIRED", status: "UNCLAIMED", auth_epoch: 2, sessions: 0, events: 5 }]), JSON.stringify(retired.rows ?? retired.out));
  const refusals = [
    ["delete a card", "DELETE FROM cards WHERE card_id = '7A7A7A'", "cards are permanent"],
    // B2026-98 is open, so the ID guard is the only reason left to refuse the insert.
    ["reuse a retired ID in an open batch", `INSERT OR REPLACE INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'B2026-98')`, "card ID already exists"],
    ["upsert over a retired ID", `INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('7A7A7A', ${ZERO32}, ${ZERO16}, 'B2026-98') ON CONFLICT (card_id) DO UPDATE SET lifecycle = 'ISSUED'`, "card ID already exists"],
    ["update a retired card", "UPDATE cards SET tap_count = 0 WHERE card_id = '7A7A7A'", "change only through operator events"],
    ["edit an event", "UPDATE operator_events SET actor = 'op-other'", "append-only"],
    ["void a batch with an issued card", "INSERT INTO operator_events (actor, kind, batch_id, reason_code) VALUES ('op-check', 'BATCH_VOIDED', 'B2026-99', 'SYNTHETIC_CHECK')", "not allowed"],
  ];
  query(fresh, "INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('B2026-98', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32))");
  for (const [label, sql, message] of refusals) {
    const result = query(fresh, sql);
    check(`fresh: D1 refuses to ${label}`, !result.ok && result.out.includes(message), result.out);
  }

  // 2. Preconditions: 0002 refuses any existing card or session, and changes nothing.
  for (const [name, statements] of Object.entries(SEEDS)) {
    const dir = scenario(`pre-${name.toLowerCase()}`, migrationFiles.slice(0, 1));
    apply(dir);
    for (const sql of statements) {
      const seeded = query(dir, sql);
      if (!seeded.ok) check(`precondition ${name}: seed`, false, seeded.out);
    }
    const before = schemaSnapshot(dir);
    for (const file of migrationFiles.slice(1)) copyFileSync(join(repoMigrations, file), join(dir, "migrations", file));
    const result = apply(dir);
    const after = schemaSnapshot(dir);
    const rows = query(dir, "SELECT (SELECT count(*) FROM cards) AS cards, (SELECT count(*) FROM sessions) AS sessions, (SELECT count(*) FROM d1_migrations) AS migrations");
    check(`precondition ${name}: 0002 refused`, !result.ok && result.out.includes("malformed JSON"), result.out);
    check(`precondition ${name}: schema unchanged, data kept, 0002 not recorded`, before === after
      && JSON.stringify(rows.rows) === JSON.stringify([{ cards: 1, sessions: name === "SESSION" ? 1 : 0, migrations: 1 }]), `${before}\n${after}\n${JSON.stringify(rows.rows ?? rows.out)}`);
  }

  // 3. Atomicity: a failure at the very end of 0002 leaves none of its objects behind.
  const late = scenario("late-failure", migrationFiles.slice(0, 1));
  apply(late);
  const before = schemaSnapshot(late);
  const migration = readFileSync(join(repoMigrations, migrationFiles[1]), "utf8");
  writeFileSync(join(late, "migrations", migrationFiles[1]), `${migration}\nSELECT json('synthetic late failure');\n`);
  const lateResult = apply(late);
  const after = schemaSnapshot(late);
  const recordedLate = query(late, "SELECT count(*) AS n FROM d1_migrations");
  check("atomicity: a late failure is reported", !lateResult.ok, lateResult.out);
  check("atomicity: no partial schema and 0002 not recorded", before === after && recordedLate.rows?.[0]?.n === 1, `${before}\n${after}`);
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${failures.length} migration check(s) failed.`);
  process.exit(1);
}
console.log("\nAll migration checks passed on the local Wrangler path.");
