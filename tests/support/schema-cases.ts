import { CARD_LIFECYCLES, type CardLifecycle, type OperatorEventKind } from "../../shared/card-state";
import {
  activateRedirect,
  ensureHardwareRevision,
  FIXTURE_CREDENTIAL,
  insertSession,
  issuedCards,
  nextBatchId,
  nextCardIds,
  provisionBatch,
  recordEvent,
  reconciledBatch,
  syntheticTokenHash,
} from "../fixtures/cards";
import type { SqlRunner, SqlValue } from "./sql-runner";

/**
 * Behaviour suite for the cumulative schema (migrations 0001…N, and the reference in
 * docs/DATABASE.md). CHECK constraints and trigger logic are not visible through PRAGMA, so the
 * same ordered cases run on every engine and schema copy, and the outcomes must match.
 *
 * An expectation is "ok" or a fragment of the error message: CHECK / FOREIGN KEY failures use
 * SQLite's wording, trigger refusals use the trigger's RAISE text.
 */
export type Expectation = "ok" | "CHECK" | "FOREIGN KEY" | string;
export type Outcome = { label: string; expected: Expectation; actual: string; pass: boolean };

const CHECK = "CHECK";
const FK = "FOREIGN KEY";
const BLOB32 = new Uint8Array(32);
const BLOB16 = new Uint8Array(16);

async function attempt(sql: SqlRunner, out: Outcome[], label: string, expected: Expectation, statement: string, ...params: SqlValue[]) {
  let actual = "ok";
  try {
    await sql.run(statement, ...params);
  } catch (error) {
    actual = error instanceof Error ? error.message : String(error);
  }
  const pass = expected === "ok" ? actual === "ok" : actual !== "ok" && actual.includes(expected);
  out.push({ label, expected, actual, pass });
}

async function value(sql: SqlRunner, statement: string, ...params: SqlValue[]): Promise<unknown> {
  const row = await sql.get(statement, ...params);
  return row === null ? null : Object.values(row)[0];
}

function verify(out: Outcome[], label: string, condition: boolean, detail: unknown) {
  out.push({ label, expected: "ok", actual: condition ? "ok" : `unexpected: ${JSON.stringify(detail)}`, pass: condition });
}

export async function runSchemaCases(sql: SqlRunner): Promise<Outcome[]> {
  const out: Outcome[] = [];
  const insertRevision = "INSERT INTO hardware_revisions (sku, hw_revision, label) VALUES (?1, ?2, ?3)";
  const insertBatch =
    "INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES (?1, ?2, ?3, ?4, ?5, ?6)";
  const insertCard = "INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES (?1, ?2, ?3, ?4)";
  const insertEvent = "INSERT INTO operator_events (actor, kind, batch_id, card_id, reason_code) VALUES (?1, ?2, ?3, ?4, ?5)";

  // Hardware revisions: complete-value validation and permanence.
  await ensureHardwareRevision(sql);
  for (const sku of ["VL-SC!", "VL-S 1", "vl-sc1", "VL-", "VL-SC1-X", "VL-ABCDEFGHIJKLMN", "XX-SC1", "VL-SC1\n"]) {
    await attempt(sql, out, `sku ${JSON.stringify(sku)}`, CHECK, insertRevision, sku, "9.9", "x");
  }
  for (const rev of ["1", "1.", ".1", "1.0.1", "v1.0", "1.0 ", "1,0", "1234.567"]) {
    await attempt(sql, out, `hw_revision ${JSON.stringify(rev)}`, CHECK, insertRevision, "VL-SC1", rev, "x");
  }
  await attempt(sql, out, "empty label", CHECK, insertRevision, "VL-SC1", "9.1", "");
  await attempt(sql, out, "label with a newline", CHECK, insertRevision, "VL-SC1", "9.2", "a\nb");
  await attempt(sql, out, "second VL-SC2 revision", "ok", insertRevision, "VL-SC2", "2.10", "Synthetic future generation");
  for (const verb of ["INSERT", "INSERT OR REPLACE", "INSERT OR IGNORE"]) {
    await attempt(sql, out, `${verb} existing revision`, "hardware revision already exists",
      `${verb} INTO hardware_revisions (sku, hw_revision, label) VALUES ('VL-SC1', '1.0', 'other')`);
  }
  await attempt(sql, out, "update a revision", "immutable", "UPDATE hardware_revisions SET label = 'x'");
  await attempt(sql, out, "delete a revision", "permanent", "DELETE FROM hardware_revisions");

  // Batches.
  for (const id of ["B2026", "B-01", "B2026-01-2", "b2026-01", "B2026-0A", "B2026_01", "B2026-01 ", "B123456789012-345"]) {
    await attempt(sql, out, `batch_id ${JSON.stringify(id)}`, CHECK, insertBatch, id, "VL-SC1", "1.0", "SYNTHETIC", 1, BLOB32);
  }
  await attempt(sql, out, "batch for an unknown revision", FK, insertBatch, "B2026-900", "VL-SC1", "7.7", "SYNTHETIC", 1, BLOB32);
  await attempt(sql, out, "batch with planned_count 0", CHECK, insertBatch, "B2026-901", "VL-SC1", "1.0", "SYNTHETIC", 0, BLOB32);
  await attempt(sql, out, "batch with planned_count 10001", CHECK, insertBatch, "B2026-902", "VL-SC1", "1.0", "SYNTHETIC", 10001, BLOB32);
  await attempt(sql, out, "batch with a 31-byte manifest", CHECK, insertBatch, "B2026-903", "VL-SC1", "1.0", "SYNTHETIC", 1, new Uint8Array(31));
  await attempt(sql, out, "batch with unknown purpose", CHECK, insertBatch, "B2026-904", "VL-SC1", "1.0", "TEST", 1, BLOB32);
  await attempt(sql, out, "batch created already reconciled", "created once",
    "INSERT INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256, state, reconciled_at) VALUES ('B2026-905', 'VL-SC1', '1.0', 'SYNTHETIC', 1, zeroblob(32), 'RECONCILED', 1767225600)");

  // Cards enter only as clean PROVISIONED rows of an open batch, within its planned count.
  const open = { batchId: nextBatchId(), ids: nextCardIds(3) };
  await attempt(sql, out, "open batch of 2", "ok", insertBatch, open.batchId, "VL-SC1", "1.0", "SYNTHETIC", 2, BLOB32);
  await attempt(sql, out, "replay the batch row", "created once", insertBatch, open.batchId, "VL-SC1", "1.0", "SYNTHETIC", 2, BLOB32);
  await attempt(sql, out, "INSERT OR REPLACE the batch row", "created once",
    `INSERT OR REPLACE INTO batches (batch_id, sku, hw_revision, purpose, planned_count, manifest_sha256) VALUES ('${open.batchId}', 'VL-SC1', '1.0', 'SYNTHETIC', 9, zeroblob(32))`);
  const [a, b, c] = open.ids as [string, string, string];
  await attempt(sql, out, "card without a batch", "start PROVISIONED", "INSERT INTO cards (card_id, pin_hash, pin_salt) VALUES (?1, ?2, ?3)", a, BLOB32, BLOB16);
  await attempt(sql, out, "card inserted as ISSUED", "start PROVISIONED",
    "INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id, lifecycle) VALUES (?1, ?2, ?3, ?4, 'ISSUED')", a, BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "card inserted suspended", "start PROVISIONED",
    "INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id, suspended) VALUES (?1, ?2, ?3, ?4, 1)", a, BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "card inserted ACTIVE", CHECK,
    "INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id, status, mode, target_url, consent_at, consent_version) VALUES (?1, ?2, ?3, ?4, 'ACTIVE', 'REDIRECT', 'https://example.com/', 1767225600, 'v1')",
    a, BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "card in an unknown batch", "not open", insertCard, a, BLOB32, BLOB16, "B2026-999");
  await attempt(sql, out, "card with an invalid ID", CHECK, insertCard, "8X92A0", BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "card with a 31-byte verifier", CHECK, insertCard, a, new Uint8Array(31), BLOB16, open.batchId);
  await attempt(sql, out, "first card", "ok", insertCard, a, BLOB32, BLOB16, open.batchId);
  for (const [label, statement] of [
    ["plain duplicate ID", `INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('${a}', zeroblob(32), zeroblob(16), '${open.batchId}')`],
    ["INSERT OR REPLACE duplicate ID", `INSERT OR REPLACE INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('${a}', zeroblob(32), zeroblob(16), '${open.batchId}')`],
    ["INSERT OR IGNORE duplicate ID", `INSERT OR IGNORE INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('${a}', zeroblob(32), zeroblob(16), '${open.batchId}')`],
    ["upsert duplicate ID", `INSERT INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('${a}', zeroblob(32), zeroblob(16), '${open.batchId}') ON CONFLICT (card_id) DO UPDATE SET pin_hash = excluded.pin_hash`],
  ] as const) {
    await attempt(sql, out, label, "card ID already exists", statement);
  }
  await attempt(sql, out, "BATCH_IMPORTED before every card is in", "not allowed", insertEvent, "op-test", "BATCH_IMPORTED", open.batchId, null, null);
  await attempt(sql, out, "BATCH_RECONCILED before BATCH_IMPORTED", "not allowed", insertEvent, "op-test", "BATCH_RECONCILED", open.batchId, null, null);
  await attempt(sql, out, "second card", "ok", insertCard, b, BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "card beyond planned_count", "not open", insertCard, c, BLOB32, BLOB16, open.batchId);
  await attempt(sql, out, "QA before reconciliation", "not allowed", insertEvent, "op-test", "QA_PASSED", null, a, null);
  await attempt(sql, out, "BATCH_IMPORTED", "ok", insertEvent, "op-test", "BATCH_IMPORTED", open.batchId, null, null);
  await attempt(sql, out, "BATCH_IMPORTED replay", "not allowed", insertEvent, "op-test", "BATCH_IMPORTED", open.batchId, null, null);
  await attempt(sql, out, "QA in an imported, unreconciled batch", "not allowed", insertEvent, "op-test", "QA_PASSED", null, a, null);
  await attempt(sql, out, "direct batch state change", "only through operator events",
    `UPDATE batches SET state = 'RECONCILED', reconciled_at = 1767225600 WHERE batch_id = '${open.batchId}'`);
  await attempt(sql, out, "direct update of planned_count", "batch", `UPDATE batches SET planned_count = 3 WHERE batch_id = '${open.batchId}'`);
  await attempt(sql, out, "owner-style update of a PROVISIONED card", "not issued", `UPDATE cards SET revision = revision + 1 WHERE card_id = '${a}'`);

  // Event validation: actor, reason, target shape, card-batch consistency, time.
  for (const actor of ["Thinh", "op-", "op-A1", "op-a--b", "op-ab-", "op-a b", "op-a@b.vn", "op-abcdefghijklmn", "OP-01", "op-01\n"]) {
    await attempt(sql, out, `actor ${JSON.stringify(actor)}`, CHECK, insertEvent, actor, "BATCH_RECONCILED", open.batchId, null, null);
  }
  for (const reason of ["X", "lower_case", "A-B", "A B", "_AB", "AB_", "A".repeat(33), "LỖI"]) {
    await attempt(sql, out, `reason ${JSON.stringify(reason)}`, CHECK, insertEvent, "op-test", "CARD_QUARANTINED", null, a, reason);
  }
  await attempt(sql, out, "unknown event kind", "not allowed", insertEvent, "op-test", "BATCH_FINISHED", open.batchId, null, null);
  await attempt(sql, out, "batch event without a batch", "does not match", insertEvent, "op-test", "BATCH_RECONCILED", null, a, null);
  await attempt(sql, out, "batch event naming a card", "does not match", insertEvent, "op-test", "BATCH_RECONCILED", open.batchId, a, null);
  await attempt(sql, out, "card event without a card", "does not match", insertEvent, "op-test", "QA_PASSED", open.batchId, null, null);
  await attempt(sql, out, "QA_FAILED without a reason", "requires a reason", insertEvent, "op-test", "QA_FAILED", null, a, null);
  await attempt(sql, out, "event dated before 2026", CHECK,
    "INSERT INTO operator_events (at, actor, kind, batch_id) VALUES (1, 'op-test', 'BATCH_RECONCILED', ?1)", open.batchId);

  const other = await reconciledBatch(sql, { count: 1 });
  await attempt(sql, out, "card event naming another batch", "does not belong", insertEvent, "op-test", "CARD_QUARANTINED", other.batchId, a, "MISMATCH");
  await attempt(sql, out, "card event naming its own batch", "ok", insertEvent, "op-test", "CARD_QUARANTINED", open.batchId, a, "SCRATCHED");
  await attempt(sql, out, "edit an event", "append-only", "UPDATE operator_events SET actor = 'op-other'");
  await attempt(sql, out, "delete an event", "append-only", "DELETE FROM operator_events");

  // Issue gate: reconciled batch and a passed QA that no later failure has overridden.
  await attempt(sql, out, "reconcile the open batch", "ok", insertEvent, "op-test", "BATCH_RECONCILED", open.batchId, null, null);
  await attempt(sql, out, "issue without QA", "not allowed", insertEvent, "op-test", "CARD_ISSUED", null, b, null);
  await attempt(sql, out, "QA_PASSED", "ok", insertEvent, "op-test", "QA_PASSED", null, b, null);
  await attempt(sql, out, "QA_FAILED after the pass", "ok", insertEvent, "op-test", "QA_FAILED", null, b, "NFC_NO_READ");
  await attempt(sql, out, "issue after a later QA failure", "not allowed", insertEvent, "op-test", "CARD_ISSUED", null, b, null);
  await attempt(sql, out, "QA_PASSED on recheck", "ok", insertEvent, "op-test", "QA_PASSED", null, b, null);
  await attempt(sql, out, "issue after the recheck", "ok", insertEvent, "op-test", "CARD_ISSUED", null, b, null);
  const issued = await sql.get("SELECT lifecycle, qa_result, issued_at IS NOT NULL AS has_issued_at, last_event_id = (SELECT max(event_id) FROM operator_events WHERE card_id = ?1) AS current FROM cards WHERE card_id = ?1", b);
  verify(out, "issued card records QA, issue time and its last event", JSON.stringify(issued) === JSON.stringify({ lifecycle: "ISSUED", qa_result: "PASSED", has_issued_at: 1, current: 1 }), issued);
  await attempt(sql, out, "void a batch holding an issued card", "not allowed", insertEvent, "op-test", "BATCH_VOIDED", open.batchId, null, "IMPORT_UNCERTAIN");

  // Operator columns of an issued card change only through events; identity never changes.
  for (const [label, statement] of [
    ["direct lifecycle change", `UPDATE cards SET lifecycle = 'RETIRED', retired_at = 1767225600 WHERE card_id = '${b}'`],
    ["direct suspension", `UPDATE cards SET suspended = 1 WHERE card_id = '${b}'`],
    ["direct QA change", `UPDATE cards SET qa_result = NULL, qa_at = NULL WHERE card_id = '${b}'`],
    ["replayed last_event_id", `UPDATE cards SET suspended = 1, last_event_id = (SELECT max(event_id) FROM operator_events WHERE card_id = '${b}') WHERE card_id = '${b}'`],
    ["forged last_event_id", `UPDATE cards SET suspended = 1, last_event_id = last_event_id + 1000 WHERE card_id = '${b}'`],
  ] as const) {
    await attempt(sql, out, label, "only through operator events", statement);
  }
  await attempt(sql, out, "change a card ID", "identity is fixed", `UPDATE cards SET card_id = '${c}' WHERE card_id = '${b}'`);
  await attempt(sql, out, "move a card to another batch", "identity is fixed", `UPDATE cards SET batch_id = '${other.batchId}' WHERE card_id = '${b}'`);
  await attempt(sql, out, "delete an issued card", "permanent", `DELETE FROM cards WHERE card_id = '${b}'`);

  // Owner-state CHECKs from 0001 still hold on issued cards.
  await attempt(sql, out, "ACTIVE without consent", CHECK, `UPDATE cards SET status = 'ACTIVE', mode = 'REDIRECT', target_url = 'https://example.com/' WHERE card_id = '${b}'`);
  await attempt(sql, out, "http destination", CHECK,
    `UPDATE cards SET status = 'ACTIVE', mode = 'REDIRECT', target_url = 'http://example.com/', consent_at = 1767225600, consent_version = 'v1' WHERE card_id = '${b}'`);
  await attempt(sql, out, "REDIRECT with Bio JSON", CHECK,
    `UPDATE cards SET status = 'ACTIVE', mode = 'REDIRECT', target_url = 'https://example.com/', bio_json = '{}', consent_at = 1767225600, consent_version = 'v1' WHERE card_id = '${b}'`);
  await attempt(sql, out, "VietQR without bank consent", CHECK,
    `UPDATE cards SET status = 'ACTIVE', mode = 'BIO', bio_json = '{"displayName":"An","links":[],"vietQr":{}}', consent_at = 1767225600, consent_version = 'v1' WHERE card_id = '${b}'`);
  await activateRedirect(sql, b);
  await attempt(sql, out, "LOST without a phone", CHECK, `UPDATE cards SET status = 'LOST' WHERE card_id = '${b}'`);
  await attempt(sql, out, "owner update of an issued card", "ok", `UPDATE cards SET target_url = 'https://example.com/next', revision = revision + 1 WHERE card_id = '${b}'`);

  // Sessions exist only for ISSUED cards at their current epoch.
  await attempt(sql, out, "session for a QUARANTINED card", "require an issued card", "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?1, ?2, 1, 4102444800)", syntheticTokenHash(1), a);
  await attempt(sql, out, "session for a PROVISIONED card", "require an issued card", "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?1, ?2, 1, 4102444800)", syntheticTokenHash(2), other.cardIds[0] ?? "");
  await attempt(sql, out, "session at a stale epoch", "require an issued card", "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?1, ?2, 2, 4102444800)", syntheticTokenHash(3), b);
  await attempt(sql, out, "session with a 31-byte digest", CHECK, "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?1, ?2, 1, 4102444800)", new Uint8Array(31), b);
  await attempt(sql, out, "session for an unknown card", "require an issued card", "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) VALUES (?1, 'ZZZZZZ', 1, 4102444800)", syntheticTokenHash(4));
  await insertSession(sql, b, syntheticTokenHash(5), 4102444800);

  // Quarantine after a pass clears the pass: issuing needs a fresh QA.
  const recheck = other.cardIds[0] ?? "";
  await attempt(sql, out, "QA_PASSED before quarantine", "ok", insertEvent, "op-test", "QA_PASSED", null, recheck, null);
  await attempt(sql, out, "quarantine after the pass", "ok", insertEvent, "op-test", "CARD_QUARANTINED", null, recheck, "DROPPED");
  await attempt(sql, out, "issue on the pre-quarantine pass", "not allowed", insertEvent, "op-test", "CARD_ISSUED", null, recheck, null);
  await attempt(sql, out, "fresh QA_PASSED after quarantine", "ok", insertEvent, "op-test", "QA_PASSED", null, recheck, null);
  await attempt(sql, out, "issue after the fresh pass", "ok", insertEvent, "op-test", "CARD_ISSUED", null, recheck, null);

  // Suspension: epoch and revision bump, sessions removed; owner config kept.
  await attempt(sql, out, "unsuspend a card that is not suspended", "not allowed", insertEvent, "op-test", "CARD_UNSUSPENDED", null, b, "REVIEWED");
  await attempt(sql, out, "suspend", "ok", insertEvent, "op-test", "CARD_SUSPENDED", null, b, "ABUSE_REPORT");
  const suspended = await sql.get(`SELECT suspended, auth_epoch, revision, status, (SELECT count(*) FROM sessions WHERE card_id = ?1) AS sessions FROM cards WHERE card_id = ?1`, b);
  verify(out, "suspension bumps epoch and revision and ends sessions", JSON.stringify(suspended) === JSON.stringify({ suspended: 1, auth_epoch: 2, revision: 4, status: "ACTIVE", sessions: 0 }), suspended);
  await attempt(sql, out, "suspend twice", "not allowed", insertEvent, "op-test", "CARD_SUSPENDED", null, b, "ABUSE_REPORT");
  await attempt(sql, out, "owner wipe while suspended", "ok",
    `UPDATE cards SET status = 'UNCLAIMED', mode = NULL, target_url = NULL, consent_at = NULL, consent_version = NULL, tap_count = 0, auth_epoch = auth_epoch + 1, revision = revision + 1 WHERE card_id = '${b}'`);
  verify(out, "wipe keeps suspension", (await value(sql, "SELECT suspended FROM cards WHERE card_id = ?1", b)) === 1, null);
  await attempt(sql, out, "unsuspend", "ok", insertEvent, "op-test", "CARD_UNSUSPENDED", null, b, "REVIEWED");

  // Retirement: final, wipes content, randomizes the verifier, ends sessions, keeps the ID forever.
  await activateRedirect(sql, b);
  await insertSession(sql, b, syntheticTokenHash(6), 4102444800);
  const before = await sql.get("SELECT auth_epoch, revision, hex(pin_hash) AS pin FROM cards WHERE card_id = ?1", b);
  await attempt(sql, out, "retire without a reason", "requires a reason", insertEvent, "op-test", "CARD_RETIRED", null, b, null);
  await attempt(sql, out, "retire", "ok", insertEvent, "op-test", "CARD_RETIRED", null, b, "COMPROMISED");
  const after = await sql.get(
    `SELECT lifecycle, status, mode, target_url, consent_at, tap_count, issued_at IS NOT NULL AS kept_issued_at, retired_at >= issued_at AS ordered,
       auth_epoch, revision, hex(pin_hash) AS pin, (SELECT count(*) FROM sessions WHERE card_id = ?1) AS sessions FROM cards WHERE card_id = ?1`,
    b,
  );
  verify(out, "retirement wipes, re-keys and ends sessions",
    after !== null && before !== null && after.lifecycle === "RETIRED" && after.status === "UNCLAIMED" && after.mode === null
      && after.target_url === null && after.consent_at === null && after.tap_count === 0 && after.kept_issued_at === 1 && after.ordered === 1
      && after.auth_epoch === Number(before.auth_epoch) + 1 && after.revision === Number(before.revision) + 1
      && after.pin !== before.pin && after.sessions === 0,
    { before, after });
  await attempt(sql, out, "retire twice", "not allowed", insertEvent, "op-test", "CARD_RETIRED", null, b, "COMPROMISED");
  await attempt(sql, out, "suspend a retired card", "not allowed", insertEvent, "op-test", "CARD_SUSPENDED", null, b, "ABUSE_REPORT");
  await attempt(sql, out, "any update of a retired card", "", `UPDATE cards SET tap_count = 0 WHERE card_id = '${b}'`);
  await attempt(sql, out, "session for a retired card", "require an issued card", "INSERT INTO sessions (token_hash, card_id, auth_epoch, expires_at) SELECT ?1, card_id, auth_epoch, 4102444800 FROM cards WHERE card_id = ?2", syntheticTokenHash(7), b);
  await attempt(sql, out, "delete a retired card", "permanent", `DELETE FROM cards WHERE card_id = '${b}'`);
  const reuseBatch = await provisionBatch(sql, { count: 1, recordImport: false, insertCount: 0 });
  await attempt(sql, out, "reuse a retired ID in an open batch", "card ID already exists", insertCard, b, BLOB32, BLOB16, reuseBatch.batchId);
  await attempt(sql, out, "INSERT OR REPLACE over a retired ID", "card ID already exists",
    `INSERT OR REPLACE INTO cards (card_id, pin_hash, pin_salt, batch_id) VALUES ('${b}', zeroblob(32), zeroblob(16), '${reuseBatch.batchId}')`);
  await attempt(sql, out, "a batch whose card was issued and retired still cannot be voided", "not allowed", insertEvent, "op-test", "BATCH_VOIDED", open.batchId, null, "LATE_VOID");

  // Void: explicit, reasoned, final. Its cards can never be issued but can be retired.
  const doomed = await provisionBatch(sql, { count: 2 });
  const [d1, d2] = doomed.cardIds as [string, string];
  await attempt(sql, out, "void an imported batch", "ok", insertEvent, "op-test", "BATCH_VOIDED", doomed.batchId, null, "IMPORT_UNCERTAIN");
  await attempt(sql, out, "reconcile a void batch", "not allowed", insertEvent, "op-test", "BATCH_RECONCILED", doomed.batchId, null, null);
  await attempt(sql, out, "void twice", "not allowed", insertEvent, "op-test", "BATCH_VOIDED", doomed.batchId, null, "IMPORT_UNCERTAIN");
  await attempt(sql, out, "QA in a void batch", "not allowed", insertEvent, "op-test", "QA_PASSED", null, d1, null);
  await attempt(sql, out, "issue in a void batch", "not allowed", insertEvent, "op-test", "CARD_ISSUED", null, d1, null);
  await attempt(sql, out, "retire a card of a void batch", "ok", insertEvent, "op-test", "CARD_RETIRED", null, d2, "IMPORT_VOIDED");
  await attempt(sql, out, "delete a batch", "permanent", `DELETE FROM batches WHERE batch_id = '${doomed.batchId}'`);

  // Audit consistency: refused events left nothing behind; every applied event is the card's or batch's latest.
  const audit = await sql.get(
    `SELECT
       (SELECT count(*) FROM cards c WHERE c.last_event_id IS NOT (SELECT max(event_id) FROM operator_events e WHERE e.card_id = c.card_id)) AS stale_cards,
       (SELECT count(*) FROM batches b WHERE b.last_event_id IS NOT (SELECT max(event_id) FROM operator_events e WHERE e.batch_id = b.batch_id AND e.card_id IS NULL)) AS stale_batches,
       (SELECT count(*) FROM operator_events e WHERE e.card_id IS NOT NULL AND e.batch_id IS NOT NULL
          AND e.batch_id IS NOT (SELECT batch_id FROM cards c WHERE c.card_id = e.card_id)) AS crossed,
       (SELECT count(*) FROM cards WHERE lifecycle = 'ISSUED' AND (qa_result IS NOT 'PASSED' OR issued_at IS NULL)) AS ungated,
       (SELECT count(*) FROM cards c JOIN batches b ON b.batch_id = c.batch_id WHERE c.issued_at IS NOT NULL AND b.state <> 'RECONCILED') AS issued_outside_reconciled`,
  );
  verify(out, "events and state never diverge", JSON.stringify(audit) === JSON.stringify({ stale_cards: 0, stale_batches: 0, crossed: 0, ungated: 0, issued_outside_reconciled: 0 }), audit);
  return out;
}

/** Card event kinds, in matrix order. */
export const CARD_EVENTS = [
  "QA_PASSED",
  "QA_FAILED",
  "CARD_ISSUED",
  "CARD_QUARANTINED",
  "CARD_SUSPENDED",
  "CARD_UNSUSPENDED",
  "CARD_RETIRED",
] as const satisfies readonly OperatorEventKind[];

export type MatrixStart = CardLifecycle | "PROVISIONED+QA_PASSED" | "QUARANTINED+QA_PASSED" | "ISSUED+SUSPENDED";
export const MATRIX_STARTS: readonly MatrixStart[] = [...CARD_LIFECYCLES, "PROVISIONED+QA_PASSED", "QUARANTINED+QA_PASSED", "ISSUED+SUSPENDED"];

/** Resulting lifecycle per (start, event), or null where the database must refuse the event. */
export const EXPECTED_MATRIX: Record<MatrixStart, Record<(typeof CARD_EVENTS)[number], CardLifecycle | null>> = {
  PROVISIONED: { QA_PASSED: "PROVISIONED", QA_FAILED: "QUARANTINED", CARD_ISSUED: null, CARD_QUARANTINED: "QUARANTINED", CARD_SUSPENDED: null, CARD_UNSUSPENDED: null, CARD_RETIRED: "RETIRED" },
  "PROVISIONED+QA_PASSED": { QA_PASSED: "PROVISIONED", QA_FAILED: "QUARANTINED", CARD_ISSUED: "ISSUED", CARD_QUARANTINED: "QUARANTINED", CARD_SUSPENDED: null, CARD_UNSUSPENDED: null, CARD_RETIRED: "RETIRED" },
  QUARANTINED: { QA_PASSED: "QUARANTINED", QA_FAILED: "QUARANTINED", CARD_ISSUED: null, CARD_QUARANTINED: null, CARD_SUSPENDED: null, CARD_UNSUSPENDED: null, CARD_RETIRED: "RETIRED" },
  "QUARANTINED+QA_PASSED": { QA_PASSED: "QUARANTINED", QA_FAILED: "QUARANTINED", CARD_ISSUED: "ISSUED", CARD_QUARANTINED: null, CARD_SUSPENDED: null, CARD_UNSUSPENDED: null, CARD_RETIRED: "RETIRED" },
  ISSUED: { QA_PASSED: null, QA_FAILED: null, CARD_ISSUED: null, CARD_QUARANTINED: null, CARD_SUSPENDED: "ISSUED", CARD_UNSUSPENDED: null, CARD_RETIRED: "RETIRED" },
  "ISSUED+SUSPENDED": { QA_PASSED: null, QA_FAILED: null, CARD_ISSUED: null, CARD_QUARANTINED: null, CARD_SUSPENDED: null, CARD_UNSUSPENDED: "ISSUED", CARD_RETIRED: "RETIRED" },
  RETIRED: { QA_PASSED: null, QA_FAILED: null, CARD_ISSUED: null, CARD_QUARANTINED: null, CARD_SUSPENDED: null, CARD_UNSUSPENDED: null, CARD_RETIRED: null },
};

const START_PATH: Record<MatrixStart, { kind: OperatorEventKind; reason?: string }[]> = {
  PROVISIONED: [],
  "PROVISIONED+QA_PASSED": [{ kind: "QA_PASSED" }],
  QUARANTINED: [{ kind: "CARD_QUARANTINED", reason: "SCRATCHED" }],
  "QUARANTINED+QA_PASSED": [{ kind: "CARD_QUARANTINED", reason: "SCRATCHED" }, { kind: "QA_PASSED" }],
  ISSUED: [{ kind: "QA_PASSED" }, { kind: "CARD_ISSUED" }],
  "ISSUED+SUSPENDED": [{ kind: "QA_PASSED" }, { kind: "CARD_ISSUED" }, { kind: "CARD_SUSPENDED", reason: "ABUSE_REPORT" }],
  RETIRED: [{ kind: "CARD_RETIRED", reason: "DAMAGED" }],
};

export type MatrixCell = { start: MatrixStart; event: (typeof CARD_EVENTS)[number]; result: CardLifecycle | null; eventsAdded: number; message: string };

/**
 * Drives one fresh card into each start state through events, then tries every card event once.
 * A refused event must leave the card and the event log untouched.
 */
export async function runLifecycleMatrix(sql: SqlRunner): Promise<MatrixCell[]> {
  const cells: MatrixCell[] = [];
  const batch = await reconciledBatch(sql, { count: MATRIX_STARTS.length * CARD_EVENTS.length });
  let index = 0;
  for (const start of MATRIX_STARTS) {
    for (const event of CARD_EVENTS) {
      const cardId = batch.cardIds[index++] ?? "";
      for (const step of START_PATH[start]) await recordEvent(sql, { kind: step.kind, cardId, reason: step.reason });
      const before = await sql.get("SELECT lifecycle, (SELECT count(*) FROM operator_events) AS events FROM cards WHERE card_id = ?1", cardId);
      let message = "ok";
      try {
        await recordEvent(sql, { kind: event, cardId, reason: OPERATOR_REASON[event] });
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      const after = await sql.get("SELECT lifecycle, (SELECT count(*) FROM operator_events) AS events FROM cards WHERE card_id = ?1", cardId);
      const eventsAdded = Number(after?.events) - Number(before?.events);
      cells.push({ start, event, result: message === "ok" ? (after?.lifecycle as CardLifecycle) : null, eventsAdded, message });
    }
  }
  return cells;
}

const OPERATOR_REASON: Partial<Record<OperatorEventKind, string>> = {
  QA_FAILED: "NFC_NO_READ",
  CARD_QUARANTINED: "SCRATCHED",
  CARD_SUSPENDED: "ABUSE_REPORT",
  CARD_UNSUSPENDED: "REVIEWED",
  CARD_RETIRED: "DAMAGED",
};

/** Seeds one card in each lifecycle state (plus an ACTIVE issued card), for gating tests. */
export async function seedEveryLifecycle(sql: SqlRunner) {
  const issued = await issuedCards(sql, 1);
  const issuedId = issued.cardIds[0] ?? "";
  await activateRedirect(sql, issuedId);
  const batch = await reconciledBatch(sql, { count: 3 });
  const [provisioned, quarantined, retired] = batch.cardIds as [string, string, string];
  await recordEvent(sql, { kind: "CARD_QUARANTINED", cardId: quarantined, reason: "SCRATCHED" });
  await recordEvent(sql, { kind: "QA_PASSED", cardId: retired });
  await recordEvent(sql, { kind: "CARD_ISSUED", cardId: retired });
  await activateRedirect(sql, retired);
  await recordEvent(sql, { kind: "CARD_RETIRED", cardId: retired, reason: "COMPROMISED" });
  return { issued: issuedId, provisioned, quarantined, retired, credential: FIXTURE_CREDENTIAL };
}
