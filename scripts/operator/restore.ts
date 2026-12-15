import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type OperatorDb, bytesToHex, stmt, toBytes } from "./db/port.ts";
import { createEmptyState, persistPath, requireState, runLocalWrangler, stateConfigPath } from "./db/state.ts";
import { EXIT, OperatorError } from "./errors.ts";
import { type Io, field, heading, note } from "./output.ts";
import { REPO_ROOT, isInside } from "./paths.ts";

/**
 * Local D1 export and restore rehearsal (slice 3C). Proves that a backup made with
 * `wrangler d1 export` can rebuild the isolated synthetic database exactly, triggers included,
 * without touching the source:
 *
 *   1. fingerprint the source (schema text, every row of every table, sqlite_sequence)
 *   2. copy the source's D1 files into a new temporary directory outside the repository and run
 *      `wrangler d1 export --local` there twice: --no-data (schema) and --no-schema (rows).
 *      Export has no --persist-to, it reads <config dir>/.wrangler/state, so it only ever sees
 *      the copy
 *   3. build the restore script: tables, then rows, then indexes and triggers (see below)
 *   4. `wrangler d1 execute --local --file` it into a second new state in the same temporary directory
 *   5. fingerprint the restored copy, probe that its triggers still refuse forbidden writes,
 *      fingerprint it again, and re-check the source
 *   6. delete the temporary directory (it holds synthetic verifiers) unless --keep
 *
 * Why the reordering: a single `wrangler d1 export` writes each table's rows straight after its
 * CREATE TABLE. cards.last_event_id references operator_events, which is created later, and D1
 * enforces foreign keys, so executing that file fails with "no such table: main.operator_events".
 * Rows must also load before the triggers exist, or the insert guards refuse them. Found by this
 * rehearsal on Wrangler 4.173.1.
 */

export type TableFingerprint = { rows: number; sha256: string };
export type Fingerprint = {
  schemaSha256: string;
  objects: { tables: number; indexes: number; triggers: number };
  tables: Record<string, TableFingerprint>;
  sequence: string;
};

const SAFE_TABLE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function canonicalValue(value: unknown): unknown {
  if (value instanceof Uint8Array || value instanceof ArrayBuffer || Array.isArray(value)) {
    const bytes = toBytes(value);
    return bytes === null ? { unexpected: true } : { blob: bytesToHex(bytes) };
  }
  return value;
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Order-independent digest of everything the database holds. Values never leave this function. */
export async function fingerprint(db: OperatorDb): Promise<Fingerprint> {
  const schema = await db.all(
    `SELECT type, name, tbl_name, sql FROM sqlite_schema
     WHERE substr(name, 1, 7) <> 'sqlite_' AND substr(name, 1, 4) <> '_cf_' ORDER BY type, name`,
  );
  const tables: Record<string, TableFingerprint> = {};
  const count = (type: string) => schema.filter((row) => row.type === type).length;
  for (const row of schema.filter((r) => r.type === "table")) {
    const name = String(row.name);
    if (!SAFE_TABLE.test(name)) throw new OperatorError(EXIT.REVIEW, "unexpected table name in the database");
    const rows = await db.all(`SELECT * FROM "${name}"`);
    const lines = rows
      .map((r) => JSON.stringify(Object.keys(r).sort().map((key) => [key, canonicalValue(r[key])])))
      .sort();
    tables[name] = { rows: rows.length, sha256: sha256(lines.join("\n")) };
  }
  const sequence = await db.all("SELECT name, seq FROM sqlite_sequence ORDER BY name");
  return {
    schemaSha256: sha256(JSON.stringify(schema)),
    objects: { tables: count("table"), indexes: count("index"), triggers: count("trigger") },
    tables,
    sequence: JSON.stringify(sequence),
  };
}

/** Human-readable differences between two fingerprints; empty when identical. */
export function compareFingerprints(expected: Fingerprint, actual: Fingerprint): string[] {
  const problems: string[] = [];
  if (expected.schemaSha256 !== actual.schemaSha256) problems.push("schema (tables, indexes, triggers) differs");
  const names = new Set([...Object.keys(expected.tables), ...Object.keys(actual.tables)]);
  for (const name of [...names].sort()) {
    const a = expected.tables[name];
    const b = actual.tables[name];
    if (a === undefined || b === undefined) problems.push(`table ${name} ${a === undefined ? "is extra" : "is missing"}`);
    else if (a.rows !== b.rows) problems.push(`table ${name}: ${a.rows} rows expected, ${b.rows} found`);
    else if (a.sha256 !== b.sha256) problems.push(`table ${name}: row content differs`);
  }
  if (expected.sequence !== actual.sequence) problems.push("sqlite_sequence differs");
  return problems;
}

/**
 * Builds the restore script from the two exports: schema statements that create tables, then the
 * rows (with sqlite_sequence reset just before its own rows, as a full export does), then every
 * index and trigger. Refuses any export it does not recognise instead of guessing.
 */
export function buildRestoreScript(schemaSql: string, dataSql: string): string {
  // Statements end at a line ending in ";", or for triggers at "END;". Anything outside a
  // recognised statement is refused, so nothing unexpected can ride along into the restore.
  const statements: string[][] = [];
  let current: string[] | null = null;
  let inTrigger = false;
  for (const line of schemaSql.split("\n")) {
    if (current === null) {
      if (line.trim() === "") continue;
      if (!/^(CREATE |PRAGMA |DELETE FROM sqlite_sequence;)/.test(line)) {
        throw new OperatorError(EXIT.REVIEW, "the schema export has an unexpected format; restore rehearsal stopped");
      }
      current = [line];
      inTrigger = line.startsWith("CREATE TRIGGER ");
    } else {
      current.push(line);
    }
    const end = line.trim();
    if (inTrigger ? end === "END;" : end.endsWith(";")) {
      statements.push(current);
      current = null;
    }
  }
  if (current !== null) throw new OperatorError(EXIT.REVIEW, "the schema export ends inside a statement; restore rehearsal stopped");
  const before: string[] = [];
  const after: string[] = [];
  for (const parts of statements) {
    const text = parts.join("\n").trimEnd();
    if (text === "") continue;
    if (/^(CREATE TABLE |PRAGMA )/.test(text)) before.push(text);
    else if (/^CREATE (UNIQUE )?INDEX |^CREATE TRIGGER |^CREATE VIEW /.test(text)) after.push(text);
    else if (text.trimEnd() !== "DELETE FROM sqlite_sequence;") throw new OperatorError(EXIT.REVIEW, "the schema export has an unexpected statement; restore rehearsal stopped");
  }
  const data = dataSql;
  const firstLine = data.split("\n").find((line) => line.trim() !== "") ?? "";
  if (!/^(PRAGMA |INSERT INTO )/.test(firstLine) || /^(CREATE|DROP|ALTER|DELETE|UPDATE|ATTACH|DETACH|BEGIN|COMMIT) /m.test(data)) {
    throw new OperatorError(EXIT.REVIEW, "the data export has an unexpected statement; restore rehearsal stopped");
  }
  const marker = '\nINSERT INTO "sqlite_sequence"';
  const at = data.indexOf(marker);
  const rows = at === -1 ? data : `${data.slice(0, at)}\nDELETE FROM sqlite_sequence;${data.slice(at)}`;
  return [before.join("\n"), rows.trimEnd(), after.join("\n")].join("\n") + "\n";
}

/** Writes that the restored triggers must refuse. Each leaves the database unchanged. */
const PROBES: { sql: string; expect: string; when?: (fp: Fingerprint) => boolean }[] = [
  { sql: "DELETE FROM operator_event_kinds", expect: "event kinds are permanent" },
  { sql: "UPDATE hardware_revisions SET label = label", expect: "hardware revisions are immutable", when: (fp) => (fp.tables.hardware_revisions?.rows ?? 0) > 0 },
  { sql: "DELETE FROM cards", expect: "cards are permanent", when: (fp) => (fp.tables.cards?.rows ?? 0) > 0 },
  { sql: "DELETE FROM batches", expect: "batches are permanent", when: (fp) => (fp.tables.batches?.rows ?? 0) > 0 },
  { sql: "UPDATE operator_events SET actor = actor", expect: "operator events are append-only", when: (fp) => (fp.tables.operator_events?.rows ?? 0) > 0 },
];

async function probe(db: OperatorDb, fp: Fingerprint): Promise<{ run: number; failed: string[] }> {
  let run = 0;
  const failed: string[] = [];
  for (const p of PROBES) {
    if (p.when && !p.when(fp)) continue;
    run++;
    try {
      await db.batch([stmt(p.sql)]);
      failed.push(`${p.expect}: the write was accepted`);
    } catch (error) {
      if (!(error instanceof Error && error.message.includes(p.expect))) failed.push(`${p.expect}: refused for another reason`);
    }
  }
  return { run, failed };
}

export type RehearsalDeps = { io: Io; openDb(stateDir: string): Promise<OperatorDb>; keep: boolean };

async function withOpen<T>(deps: RehearsalDeps, stateDir: string, fn: (db: OperatorDb) => Promise<T>): Promise<T> {
  const db = await deps.openDb(stateDir);
  try {
    return await fn(db);
  } finally {
    await db.close();
  }
}

function writePrivate(file: string, content: string): void {
  writeFileSync(file, content, { encoding: "utf8", mode: 0o600, flag: "wx" });
}

export async function rehearseRestore(deps: RehearsalDeps, sourceDir: string): Promise<{ problems: string[]; workDir: string | null }> {
  const { io } = deps;
  const marker = requireState(sourceDir);
  const started = Date.now();
  const source = await withOpen(deps, sourceDir, fingerprint);

  const work = mkdtempSync(path.join(tmpdir(), "vagalab-restore-"));
  if (isInside(work, REPO_ROOT) || isInside(work, sourceDir)) {
    rmSync(work, { recursive: true, force: true });
    throw new OperatorError(EXIT.REFUSED, "the temporary directory must be outside the repository and the source state");
  }
  const problems: string[] = [];
  try {
    heading(io, `restore rehearsal · ${marker.role} database`);
    field(io, "source", sourceDir);
    field(io, "workspace", work);

    // 2. Export from a copy: wrangler d1 export reads <config dir>/.wrangler/state.
    const exportRoot = path.join(work, "export-root");
    cpSync(persistPath(sourceDir), path.join(exportRoot, ".wrangler", "state", "v3"), { recursive: true });
    const exportConfig = path.join(exportRoot, "wrangler.jsonc");
    writePrivate(exportConfig, readFileSync(stateConfigPath(sourceDir), "utf8"));
    const schemaFile = path.join(work, "export-schema.sql");
    const dataFile = path.join(work, "export-data.sql");
    for (const [flag, file] of [["--no-data", schemaFile], ["--no-schema", dataFile]] as const) {
      const result = runLocalWrangler(["d1", "export", "DB", "--local", "--config", exportConfig, flag, "--output", file], exportRoot);
      if (!result.ok || !existsSync(file)) throw new OperatorError(EXIT.REVIEW, `wrangler d1 export ${flag} failed: ${result.tail}`);
      chmodSync(file, 0o600);
    }
    field(io, "export", `wrangler d1 export --local · schema ${statSync(schemaFile).size} B, data ${statSync(dataFile).size} B`);

    // 3–4. Restore into a new state.
    const restoreFile = path.join(work, "restore.sql");
    writePrivate(restoreFile, buildRestoreScript(readFileSync(schemaFile, "utf8"), readFileSync(dataFile, "utf8")));
    const restoredDir = path.join(work, "restored-state");
    createEmptyState(restoredDir, marker.role);
    const executed = runLocalWrangler(
      ["d1", "execute", "DB", "--local", "--config", stateConfigPath(restoredDir), "--persist-to", restoredDir, "--file", restoreFile, "--yes"],
      restoredDir,
    );
    if (!executed.ok) throw new OperatorError(EXIT.REVIEW, `wrangler d1 execute of the restore script failed: ${executed.tail}`);
    field(io, "restore", `wrangler d1 execute --local --file into ${restoredDir}`);

    // 5. Compare, probe, compare again, re-check the source.
    const { restored, probes, restoredAfter } = await withOpen(deps, restoredDir, async (db) => {
      const first = await fingerprint(db);
      const result = await probe(db, first);
      return { restored: first, probes: result, restoredAfter: await fingerprint(db) };
    });
    const sourceAfter = await withOpen(deps, sourceDir, fingerprint);
    problems.push(...compareFingerprints(source, restored).map((p) => `restored copy: ${p}`));
    problems.push(...probes.failed.map((p) => `trigger probe: ${p}`));
    problems.push(...compareFingerprints(restored, restoredAfter).map((p) => `restored copy changed during probes: ${p}`));
    problems.push(...compareFingerprints(source, sourceAfter).map((p) => `source changed during the rehearsal: ${p}`));

    const { tables, indexes, triggers } = restored.objects;
    field(io, "schema", `${tables} tables, ${indexes} indexes, ${triggers} triggers ${source.schemaSha256 === restored.schemaSha256 ? "· identical" : "· DIFFERENT"}`);
    for (const [name, table] of Object.entries(source.tables)) {
      const copy = restored.tables[name];
      field(io, `  ${name}`, `${table.rows} rows ${copy && copy.sha256 === table.sha256 && copy.rows === table.rows ? "· identical" : "· DIFFERENT"}`);
    }
    field(io, "trigger probes", `${probes.run - probes.failed.length}/${probes.run} forbidden writes refused, copy unchanged`);
    field(io, "source", compareFingerprints(source, sourceAfter).length === 0 ? "unchanged" : "CHANGED");
    field(io, "duration", `${((Date.now() - started) / 1000).toFixed(1)} s`);
    for (const problem of problems) note(io, `problem: ${problem}`);
    field(io, "result", problems.length === 0 ? "PASSED: the export restores to an identical database" : "FAILED: see problems above");
    return { problems, workDir: deps.keep ? work : null };
  } finally {
    if (deps.keep) {
      note(io, `kept ${work}: it holds synthetic verifiers and salts; delete it after inspection`);
    } else {
      rmSync(work, { recursive: true, force: true });
      field(io, "workspace", "deleted");
    }
  }
}
