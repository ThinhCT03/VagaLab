# D1 reference schema and consistency rules

This is the cumulative reference schema: what a fresh database looks like after every migration in `migrations/` has run, written as clean `CREATE` statements. Migration 0001 (slice 1) created `cards`, `sessions` and `auth_limits`; migration 0002 (slice 3A) added manufacturing records, the operator lifecycle and audit events, appending its columns to `cards` (shown here at the end of the column list, where `ALTER TABLE` puts them). `tests/unit/schema.test.ts` applies migrations 0001…N and this reference to two in-memory SQLite databases and requires the same structure (PRAGMA columns, foreign keys, indexes, trigger and table text, seed rows) and the same outcome for 151 ordered behaviour cases. `tests/worker/schema.test.ts` runs those cases again on local D1. Remote D1 is still unverified. Use bound parameters, Unix seconds in UTC, UTF-8 JSON and explicit column projections. Enable SQLite foreign keys in local tests.

```sql
CREATE TABLE cards (
  card_id TEXT PRIMARY KEY NOT NULL
    CHECK (length(card_id) = 6 AND card_id NOT GLOB '*[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]*'),
  pin_hash BLOB NOT NULL CHECK (length(pin_hash) = 32),
  pin_salt BLOB NOT NULL CHECK (length(pin_salt) = 16),
  pin_scheme TEXT NOT NULL DEFAULT 'scrypt-v1',
  pepper_version INTEGER NOT NULL DEFAULT 1,
  auth_epoch INTEGER NOT NULL DEFAULT 1 CHECK (auth_epoch > 0),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0,1)),
  status TEXT NOT NULL DEFAULT 'UNCLAIMED'
    CHECK (status IN ('UNCLAIMED','ACTIVE','LOST')),
  mode TEXT CHECK (mode IN ('REDIRECT','BIO')),
  target_url TEXT CHECK (target_url IS NULL OR
    (length(target_url) BETWEEN 9 AND 2048 AND substr(target_url,1,8) = 'https://')),
  bio_json TEXT CHECK (bio_json IS NULL OR
    (json_valid(bio_json) AND json_type(bio_json) = 'object')),
  lost_phone TEXT CHECK (lost_phone IS NULL OR length(lost_phone) BETWEEN 9 AND 16),
  lost_note TEXT CHECK (lost_note IS NULL OR length(lost_note) BETWEEN 1 AND 280),
  consent_at INTEGER,
  consent_version TEXT,
  bank_consent_at INTEGER,
  tap_count INTEGER NOT NULL DEFAULT 0 CHECK (tap_count >= 0),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  -- Manufacturing and operator lifecycle (migration 0002). Non-ISSUED cards hold no owner content.
  batch_id TEXT REFERENCES batches(batch_id),
  lifecycle TEXT NOT NULL DEFAULT 'PROVISIONED'
    CHECK (lifecycle IN ('PROVISIONED','ISSUED','QUARANTINED','RETIRED')
      AND (lifecycle = 'ISSUED' OR (status = 'UNCLAIMED' AND mode IS NULL AND tap_count = 0))),
  qa_result TEXT
    CHECK ((qa_result IS NULL OR qa_result IN ('PASSED','FAILED'))
      AND (lifecycle <> 'ISSUED' OR qa_result = 'PASSED')
      AND (qa_result IS NOT 'FAILED' OR lifecycle IN ('QUARANTINED','RETIRED'))),
  qa_at INTEGER
    CHECK ((qa_at IS NULL) = (qa_result IS NULL) AND (qa_at IS NULL OR qa_at >= 1767225600)),
  issued_at INTEGER
    CHECK ((issued_at IS NULL OR issued_at >= 1767225600) AND CASE lifecycle
      WHEN 'ISSUED' THEN issued_at IS NOT NULL
      WHEN 'RETIRED' THEN 1
      ELSE issued_at IS NULL END),
  retired_at INTEGER
    CHECK (CASE WHEN lifecycle = 'RETIRED'
      THEN retired_at IS NOT NULL AND retired_at >= 1767225600 AND retired_at >= coalesce(issued_at, 0)
      ELSE retired_at IS NULL END),
  last_event_id INTEGER REFERENCES operator_events(event_id),
  CHECK (
    (status = 'UNCLAIMED' AND mode IS NULL AND target_url IS NULL AND bio_json IS NULL
      AND consent_at IS NULL AND consent_version IS NULL AND tap_count = 0)
    OR (status IN ('ACTIVE','LOST') AND mode IS NOT NULL
      AND consent_at IS NOT NULL AND consent_version IS NOT NULL
      AND ((mode = 'REDIRECT' AND target_url IS NOT NULL AND bio_json IS NULL)
        OR (mode = 'BIO' AND target_url IS NULL AND bio_json IS NOT NULL)))
  ),
  CHECK (
    (status = 'LOST' AND lost_phone IS NOT NULL)
    OR (status <> 'LOST' AND lost_phone IS NULL AND lost_note IS NULL)
  ),
  CHECK (
    CASE WHEN json_type(bio_json, '$.vietQr') = 'object'
      THEN bank_consent_at IS NOT NULL
      ELSE bank_consent_at IS NULL AND json_type(bio_json, '$.vietQr') IS NULL
    END
  )
);

CREATE TABLE sessions (
  token_hash BLOB PRIMARY KEY NOT NULL CHECK (length(token_hash) = 32),
  card_id TEXT NOT NULL REFERENCES cards(card_id) ON DELETE CASCADE,
  auth_epoch INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_card ON sessions(card_id, auth_epoch);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE auth_limits (
  bucket BLOB PRIMARY KEY NOT NULL CHECK (length(bucket) = 32),
  attempts INTEGER NOT NULL CHECK (attempts >= 0),
  expires_at INTEGER NOT NULL
);
CREATE INDEX limits_expiry ON auth_limits(expires_at);

-- Product SKU × board revision. Immutable reference rows.
CREATE TABLE hardware_revisions (
  sku TEXT NOT NULL CHECK (length(sku) BETWEEN 4 AND 16 AND sku GLOB 'VL-[A-Z0-9]*'
    AND substr(sku, 4) NOT GLOB '*[^A-Z0-9]*'),
  hw_revision TEXT NOT NULL CHECK (length(hw_revision) BETWEEN 3 AND 7
    AND hw_revision GLOB '[0-9]*.[0-9]*' AND hw_revision GLOB '*[0-9]'
    AND hw_revision NOT GLOB '*[^0-9.]*' AND hw_revision NOT GLOB '*.*.*'),
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80 AND label NOT GLOB '*[' || char(1) || '-' || char(31) || ']*'),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (sku, hw_revision)
);

CREATE TABLE batches (
  batch_id TEXT PRIMARY KEY NOT NULL CHECK (length(batch_id) BETWEEN 4 AND 16
    AND batch_id GLOB 'B[0-9]*-[0-9]*' AND batch_id GLOB '*[0-9]'
    AND substr(batch_id, 2) NOT GLOB '*[^0-9-]*' AND batch_id NOT GLOB '*-*-*'),
  sku TEXT NOT NULL,
  hw_revision TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('SYNTHETIC','PROTOTYPE','PRODUCTION')),
  planned_count INTEGER NOT NULL CHECK (planned_count BETWEEN 1 AND 10000),
  manifest_sha256 BLOB NOT NULL CHECK (length(manifest_sha256) = 32),
  state TEXT NOT NULL DEFAULT 'IMPORTED' CHECK (state IN ('IMPORTED','RECONCILED','VOID')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  reconciled_at INTEGER,
  voided_at INTEGER,
  last_event_id INTEGER,
  FOREIGN KEY (sku, hw_revision) REFERENCES hardware_revisions(sku, hw_revision),
  CHECK (CASE state
    WHEN 'IMPORTED' THEN reconciled_at IS NULL AND voided_at IS NULL
    WHEN 'RECONCILED' THEN reconciled_at IS NOT NULL AND voided_at IS NULL
    ELSE voided_at IS NOT NULL END)
);

-- Event kinds are reference data: new kinds arrive with the migration that gives them meaning.
CREATE TABLE operator_event_kinds (
  kind TEXT PRIMARY KEY NOT NULL CHECK (length(kind) BETWEEN 3 AND 32
    AND kind GLOB '[A-Z]*' AND kind GLOB '*[A-Z]' AND kind NOT GLOB '*[^A-Z_]*'),
  target TEXT NOT NULL CHECK (target IN ('BATCH','CARD')),
  requires_reason INTEGER NOT NULL CHECK (requires_reason IN (0,1))
);
INSERT INTO operator_event_kinds (kind, target, requires_reason) VALUES
  ('BATCH_IMPORTED', 'BATCH', 0),
  ('BATCH_RECONCILED', 'BATCH', 0),
  ('BATCH_VOIDED', 'BATCH', 1),
  ('QA_PASSED', 'CARD', 0),
  ('QA_FAILED', 'CARD', 1),
  ('CARD_ISSUED', 'CARD', 0),
  ('CARD_QUARANTINED', 'CARD', 1),
  ('CARD_SUSPENDED', 'CARD', 1),
  ('CARD_UNSUSPENDED', 'CARD', 1),
  ('CARD_RETIRED', 'CARD', 1);

-- Append-only. Operator codes and reason codes only: no names, contact details or owner content.
CREATE TABLE operator_events (
  event_id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL DEFAULT (unixepoch()) CHECK (at >= 1767225600),
  actor TEXT NOT NULL CHECK (length(actor) BETWEEN 4 AND 16 AND actor GLOB 'op-[a-z0-9]*'
    AND actor GLOB '*[a-z0-9]' AND substr(actor, 4) NOT GLOB '*[^a-z0-9-]*' AND actor NOT GLOB '*--*'),
  kind TEXT NOT NULL REFERENCES operator_event_kinds(kind),
  batch_id TEXT REFERENCES batches(batch_id),
  card_id TEXT REFERENCES cards(card_id),
  reason_code TEXT CHECK (reason_code IS NULL OR (length(reason_code) BETWEEN 2 AND 32
    AND reason_code GLOB '[A-Z]*' AND reason_code GLOB '*[A-Z0-9]'
    AND reason_code NOT GLOB '*[^A-Z0-9_]*')),
  CHECK (batch_id IS NOT NULL OR card_id IS NOT NULL)
);
CREATE INDEX events_card ON operator_events(card_id, event_id);
CREATE INDEX events_batch ON operator_events(batch_id, event_id);

CREATE INDEX cards_batch ON cards(batch_id);

-- Hardware revisions, batches and event kinds: permanent identities.
CREATE TRIGGER hardware_revisions_insert_once BEFORE INSERT ON hardware_revisions
WHEN EXISTS (SELECT 1 FROM hardware_revisions WHERE sku = NEW.sku AND hw_revision = NEW.hw_revision)
BEGIN
  SELECT RAISE(ABORT, 'hardware revision already exists');
END;

CREATE TRIGGER hardware_revisions_immutable BEFORE UPDATE ON hardware_revisions
BEGIN
  SELECT RAISE(ABORT, 'hardware revisions are immutable');
END;

CREATE TRIGGER hardware_revisions_no_delete BEFORE DELETE ON hardware_revisions
BEGIN
  SELECT RAISE(ABORT, 'hardware revisions are permanent');
END;

CREATE TRIGGER event_kinds_immutable BEFORE UPDATE ON operator_event_kinds
BEGIN
  SELECT RAISE(ABORT, 'event kinds are immutable');
END;

CREATE TRIGGER event_kinds_no_delete BEFORE DELETE ON operator_event_kinds
BEGIN
  SELECT RAISE(ABORT, 'event kinds are permanent');
END;

CREATE TRIGGER batches_insert_new BEFORE INSERT ON batches
WHEN EXISTS (SELECT 1 FROM batches WHERE batch_id = NEW.batch_id)
  OR NEW.state IS NOT 'IMPORTED' OR NEW.reconciled_at IS NOT NULL OR NEW.voided_at IS NOT NULL
  OR NEW.last_event_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'batches are created once, in the IMPORTED state');
END;

CREATE TRIGGER batches_identity_fixed BEFORE UPDATE ON batches
WHEN NEW.batch_id IS NOT OLD.batch_id OR NEW.sku IS NOT OLD.sku OR NEW.hw_revision IS NOT OLD.hw_revision
  OR NEW.purpose IS NOT OLD.purpose OR NEW.planned_count IS NOT OLD.planned_count
  OR NEW.manifest_sha256 IS NOT OLD.manifest_sha256 OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'batch identity is fixed');
END;

CREATE TRIGGER batches_void_final BEFORE UPDATE ON batches
WHEN OLD.state = 'VOID'
BEGIN
  SELECT RAISE(ABORT, 'void batches are final');
END;

CREATE TRIGGER batches_state_by_event BEFORE UPDATE ON batches
WHEN NEW.last_event_id IS OLD.last_event_id
  OR NEW.last_event_id IS NOT (SELECT max(event_id) FROM operator_events
    WHERE batch_id = NEW.batch_id AND card_id IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'batch state changes only through operator events');
END;

CREATE TRIGGER batches_state_transition BEFORE UPDATE OF state ON batches
WHEN NEW.state IS NOT OLD.state
  AND (OLD.state || '>' || NEW.state) NOT IN ('IMPORTED>RECONCILED', 'IMPORTED>VOID', 'RECONCILED>VOID')
BEGIN
  SELECT RAISE(ABORT, 'invalid batch state transition');
END;

CREATE TRIGGER batches_no_delete BEFORE DELETE ON batches
BEGIN
  SELECT RAISE(ABORT, 'batches are permanent');
END;

-- Cards: created once in an open batch, never deleted, identity fixed, RETIRED final.
CREATE TRIGGER cards_insert_new BEFORE INSERT ON cards
WHEN EXISTS (SELECT 1 FROM cards WHERE card_id = NEW.card_id)
BEGIN
  SELECT RAISE(ABORT, 'card ID already exists');
END;

CREATE TRIGGER cards_insert_provisioned BEFORE INSERT ON cards
WHEN NEW.batch_id IS NULL OR NEW.lifecycle IS NOT 'PROVISIONED'
  OR NEW.qa_result IS NOT NULL OR NEW.qa_at IS NOT NULL OR NEW.issued_at IS NOT NULL
  OR NEW.retired_at IS NOT NULL OR NEW.last_event_id IS NOT NULL
  OR NEW.suspended IS NOT 0 OR NEW.revision IS NOT 1 OR NEW.auth_epoch IS NOT 1
BEGIN
  SELECT RAISE(ABORT, 'new cards start PROVISIONED in a batch');
END;

CREATE TRIGGER cards_insert_open_batch BEFORE INSERT ON cards
WHEN NEW.batch_id IS NOT NULL AND (
  (SELECT state FROM batches WHERE batch_id = NEW.batch_id) IS NOT 'IMPORTED'
  OR EXISTS (SELECT 1 FROM operator_events WHERE batch_id = NEW.batch_id AND kind = 'BATCH_IMPORTED')
  OR (SELECT count(*) FROM cards WHERE batch_id = NEW.batch_id)
    >= (SELECT planned_count FROM batches WHERE batch_id = NEW.batch_id))
BEGIN
  SELECT RAISE(ABORT, 'batch is not open for new cards');
END;

CREATE TRIGGER cards_no_delete BEFORE DELETE ON cards
BEGIN
  SELECT RAISE(ABORT, 'cards are permanent');
END;

CREATE TRIGGER cards_retired_final BEFORE UPDATE ON cards
WHEN OLD.lifecycle = 'RETIRED'
BEGIN
  SELECT RAISE(ABORT, 'retired cards are final');
END;

CREATE TRIGGER cards_identity_fixed BEFORE UPDATE ON cards
WHEN NEW.card_id IS NOT OLD.card_id OR NEW.batch_id IS NOT OLD.batch_id
BEGIN
  SELECT RAISE(ABORT, 'card identity is fixed');
END;

CREATE TRIGGER cards_operator_fields_by_event BEFORE UPDATE ON cards
WHEN (NEW.lifecycle IS NOT OLD.lifecycle OR NEW.qa_result IS NOT OLD.qa_result
    OR NEW.qa_at IS NOT OLD.qa_at OR NEW.issued_at IS NOT OLD.issued_at
    OR NEW.retired_at IS NOT OLD.retired_at OR NEW.suspended IS NOT OLD.suspended
    OR NEW.last_event_id IS NOT OLD.last_event_id)
  AND (NEW.last_event_id IS OLD.last_event_id
    OR NEW.last_event_id IS NOT (SELECT max(event_id) FROM operator_events WHERE card_id = NEW.card_id))
BEGIN
  SELECT RAISE(ABORT, 'operator fields change only through operator events');
END;

CREATE TRIGGER cards_unissued_frozen BEFORE UPDATE ON cards
WHEN OLD.lifecycle <> 'ISSUED' AND NEW.last_event_id IS OLD.last_event_id
BEGIN
  SELECT RAISE(ABORT, 'cards that are not issued change only through operator events');
END;

CREATE TRIGGER cards_lifecycle_transition BEFORE UPDATE OF lifecycle ON cards
WHEN NEW.lifecycle IS NOT OLD.lifecycle
  AND (OLD.lifecycle || '>' || NEW.lifecycle) NOT IN ('PROVISIONED>ISSUED', 'PROVISIONED>QUARANTINED',
    'PROVISIONED>RETIRED', 'QUARANTINED>ISSUED', 'QUARANTINED>RETIRED', 'ISSUED>RETIRED')
BEGIN
  SELECT RAISE(ABORT, 'invalid lifecycle transition');
END;

CREATE TRIGGER cards_issue_gate BEFORE UPDATE OF lifecycle ON cards
WHEN NEW.lifecycle = 'ISSUED' AND OLD.lifecycle IS NOT 'ISSUED'
  AND (NEW.qa_result IS NOT 'PASSED'
    OR (SELECT state FROM batches WHERE batch_id = NEW.batch_id) IS NOT 'RECONCILED')
BEGIN
  SELECT RAISE(ABORT, 'issue requires a passed QA in a reconciled batch');
END;

-- Sessions only for ISSUED cards at their current epoch.
CREATE TRIGGER sessions_issued_card BEFORE INSERT ON sessions
WHEN NOT EXISTS (SELECT 1 FROM cards
  WHERE card_id = NEW.card_id AND lifecycle = 'ISSUED' AND auth_epoch = NEW.auth_epoch)
BEGIN
  SELECT RAISE(ABORT, 'sessions require an issued card at its current epoch');
END;

-- Operator events: validated before insert, applied after insert, never changed.
CREATE TRIGGER events_target_shape BEFORE INSERT ON operator_events
WHEN ((SELECT target FROM operator_event_kinds WHERE kind = NEW.kind) IS 'BATCH'
    AND (NEW.batch_id IS NULL OR NEW.card_id IS NOT NULL))
  OR ((SELECT target FROM operator_event_kinds WHERE kind = NEW.kind) IS 'CARD' AND NEW.card_id IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'event target does not match its kind');
END;

CREATE TRIGGER events_reason_required BEFORE INSERT ON operator_events
WHEN NEW.reason_code IS NULL
  AND (SELECT requires_reason FROM operator_event_kinds WHERE kind = NEW.kind) = 1
BEGIN
  SELECT RAISE(ABORT, 'event requires a reason code');
END;

CREATE TRIGGER events_card_in_batch BEFORE INSERT ON operator_events
WHEN NEW.card_id IS NOT NULL AND NEW.batch_id IS NOT NULL
  AND NEW.batch_id IS NOT (SELECT batch_id FROM cards WHERE card_id = NEW.card_id)
BEGIN
  SELECT RAISE(ABORT, 'card does not belong to the named batch');
END;

-- The precondition triggers skip events that the shape and reason triggers refuse, so every
-- refusal has exactly one cause whatever order an engine fires triggers in.
CREATE TRIGGER events_batch_preconditions BEFORE INSERT ON operator_events
WHEN NEW.card_id IS NULL AND NEW.batch_id IS NOT NULL
  AND (SELECT target FROM operator_event_kinds WHERE kind = NEW.kind) IS NOT 'CARD'
  AND NOT (NEW.reason_code IS NULL AND (SELECT requires_reason FROM operator_event_kinds WHERE kind = NEW.kind) IS 1)
  AND NOT coalesce((
  SELECT CASE NEW.kind
    WHEN 'BATCH_IMPORTED' THEN b.state = 'IMPORTED'
      AND NOT EXISTS (SELECT 1 FROM operator_events e WHERE e.batch_id = b.batch_id AND e.kind = 'BATCH_IMPORTED')
      AND (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id) = b.planned_count
    WHEN 'BATCH_RECONCILED' THEN b.state = 'IMPORTED'
      AND EXISTS (SELECT 1 FROM operator_events e WHERE e.batch_id = b.batch_id AND e.kind = 'BATCH_IMPORTED')
      AND (SELECT count(*) FROM cards c WHERE c.batch_id = b.batch_id) = b.planned_count
    WHEN 'BATCH_VOIDED' THEN b.state IN ('IMPORTED','RECONCILED')
      AND NOT EXISTS (SELECT 1 FROM cards c WHERE c.batch_id = b.batch_id AND c.issued_at IS NOT NULL)
    ELSE 0 END
  FROM batches b WHERE b.batch_id = NEW.batch_id), 1)
BEGIN
  SELECT RAISE(ABORT, 'batch event is not allowed in the current state');
END;

CREATE TRIGGER events_card_preconditions BEFORE INSERT ON operator_events
WHEN NEW.card_id IS NOT NULL
  AND (SELECT target FROM operator_event_kinds WHERE kind = NEW.kind) IS NOT 'BATCH'
  AND NOT (NEW.reason_code IS NULL AND (SELECT requires_reason FROM operator_event_kinds WHERE kind = NEW.kind) IS 1)
  AND NOT coalesce((
  SELECT CASE NEW.kind
    WHEN 'QA_PASSED' THEN c.lifecycle IN ('PROVISIONED','QUARANTINED') AND b.state = 'RECONCILED'
    WHEN 'QA_FAILED' THEN c.lifecycle IN ('PROVISIONED','QUARANTINED') AND b.state = 'RECONCILED'
    WHEN 'CARD_ISSUED' THEN c.lifecycle IN ('PROVISIONED','QUARANTINED') AND b.state = 'RECONCILED'
      AND c.qa_result IS 'PASSED'
    WHEN 'CARD_QUARANTINED' THEN c.lifecycle = 'PROVISIONED'
    WHEN 'CARD_SUSPENDED' THEN c.lifecycle = 'ISSUED' AND c.suspended = 0
    WHEN 'CARD_UNSUSPENDED' THEN c.lifecycle = 'ISSUED' AND c.suspended = 1
    WHEN 'CARD_RETIRED' THEN c.lifecycle <> 'RETIRED'
    ELSE 0 END
  FROM cards c JOIN batches b ON b.batch_id = c.batch_id WHERE c.card_id = NEW.card_id), 1)
BEGIN
  SELECT RAISE(ABORT, 'card event is not allowed in the current state');
END;

CREATE TRIGGER events_apply_batch AFTER INSERT ON operator_events
WHEN NEW.card_id IS NULL
BEGIN
  UPDATE batches SET
    state = CASE NEW.kind WHEN 'BATCH_RECONCILED' THEN 'RECONCILED' WHEN 'BATCH_VOIDED' THEN 'VOID' ELSE state END,
    reconciled_at = CASE NEW.kind WHEN 'BATCH_RECONCILED' THEN NEW.at ELSE reconciled_at END,
    voided_at = CASE NEW.kind WHEN 'BATCH_VOIDED' THEN NEW.at ELSE voided_at END,
    last_event_id = NEW.event_id
  WHERE batch_id = NEW.batch_id;
END;

CREATE TRIGGER events_apply_card AFTER INSERT ON operator_events
WHEN NEW.card_id IS NOT NULL
BEGIN
  UPDATE cards SET
    lifecycle = CASE NEW.kind
      WHEN 'QA_FAILED' THEN 'QUARANTINED'
      WHEN 'CARD_QUARANTINED' THEN 'QUARANTINED'
      WHEN 'CARD_ISSUED' THEN 'ISSUED'
      WHEN 'CARD_RETIRED' THEN 'RETIRED'
      ELSE lifecycle END,
    -- Quarantine clears any earlier QA pass: issuing again needs a fresh QA_PASSED.
    qa_result = CASE NEW.kind WHEN 'QA_PASSED' THEN 'PASSED' WHEN 'QA_FAILED' THEN 'FAILED'
      WHEN 'CARD_QUARANTINED' THEN NULL ELSE qa_result END,
    qa_at = CASE WHEN NEW.kind IN ('QA_PASSED','QA_FAILED') THEN NEW.at
      WHEN NEW.kind = 'CARD_QUARANTINED' THEN NULL ELSE qa_at END,
    issued_at = CASE NEW.kind WHEN 'CARD_ISSUED' THEN NEW.at ELSE issued_at END,
    retired_at = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NEW.at ELSE retired_at END,
    suspended = CASE NEW.kind WHEN 'CARD_SUSPENDED' THEN 1 WHEN 'CARD_UNSUSPENDED' THEN 0 ELSE suspended END,
    -- Retirement wipes owner content and makes every PIN fail, in the same row update.
    status = CASE NEW.kind WHEN 'CARD_RETIRED' THEN 'UNCLAIMED' ELSE status END,
    mode = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE mode END,
    target_url = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE target_url END,
    bio_json = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE bio_json END,
    lost_phone = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE lost_phone END,
    lost_note = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE lost_note END,
    consent_at = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE consent_at END,
    consent_version = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE consent_version END,
    bank_consent_at = CASE NEW.kind WHEN 'CARD_RETIRED' THEN NULL ELSE bank_consent_at END,
    tap_count = CASE NEW.kind WHEN 'CARD_RETIRED' THEN 0 ELSE tap_count END,
    pin_hash = CASE NEW.kind WHEN 'CARD_RETIRED' THEN randomblob(32) ELSE pin_hash END,
    pin_salt = CASE NEW.kind WHEN 'CARD_RETIRED' THEN randomblob(16) ELSE pin_salt END,
    auth_epoch = auth_epoch + CASE WHEN NEW.kind IN ('CARD_RETIRED','CARD_SUSPENDED') THEN 1 ELSE 0 END,
    revision = revision + CASE WHEN NEW.kind IN ('CARD_RETIRED','CARD_SUSPENDED','CARD_UNSUSPENDED') THEN 1 ELSE 0 END,
    updated_at = NEW.at,
    last_event_id = NEW.event_id
  WHERE card_id = NEW.card_id;
  DELETE FROM sessions WHERE card_id = NEW.card_id AND NEW.kind IN ('CARD_RETIRED','CARD_SUSPENDED');
END;

CREATE TRIGGER events_no_update BEFORE UPDATE ON operator_events
BEGIN
  SELECT RAISE(ABORT, 'operator events are append-only');
END;

CREATE TRIGGER events_no_delete BEFORE DELETE ON operator_events
BEGIN
  SELECT RAISE(ABORT, 'operator events are append-only');
END;
```

## Operator lifecycle and manufacturing records

Two independent state axes live on each card. `lifecycle` belongs to the operator; `status` (UNCLAIMED, ACTIVE, LOST) belongs to the owner and only means something while the card is ISSUED. `suspended` stays a separate flag (see [SPEC](SPEC.md#state-model)).

| Lifecycle | Meaning | Public `/t/{id}` | Login and owner API |
| --- | --- | --- | --- |
| PROVISIONED | Imported in a batch, not yet released | Generic 404 | Refused like an unknown ID |
| QUARANTINED | Failed QA, damaged or mismatched; may return to ISSUED only after a fresh QA pass | Generic 404 | Refused like an unknown ID |
| ISSUED | Passed QA in a reconciled batch; the only live state | Per owner status | Allowed (suspension rules apply) |
| RETIRED | Permanent tombstone: owner content wiped, verifier and salt replaced with random bytes, epoch bumped, sessions removed | Generic 404 | Impossible |

Allowed transitions: PROVISIONED → ISSUED, QUARANTINED or RETIRED; QUARANTINED → ISSUED or RETIRED; ISSUED → RETIRED. A card returned to the studio is retired, never reissued. Batches move IMPORTED → RECONCILED → VOID, or IMPORTED → VOID; VOID is final. `shared/card-state.ts` carries the same tables for code.

Operator changes happen only by inserting a row into `operator_events`. BEFORE INSERT triggers check the event (kind, target, reason, card-in-batch, current state); AFTER INSERT triggers apply it to `cards` or `batches` and set `last_event_id`. Both run inside the inserting statement, so a refused event leaves no row and no state change, and an applied change always has its event. Direct updates of operator columns are refused unless they carry the newest event for that card or batch, which only the apply trigger can do.

| Event | Target | Reason | Precondition | Effect |
| --- | --- | --- | --- | --- |
| BATCH_IMPORTED | batch | – | IMPORTED, not yet recorded, all planned cards inserted | Seals the batch: no further cards |
| BATCH_RECONCILED | batch | – | IMPORTED, import recorded, count matches | RECONCILED, `reconciled_at` |
| BATCH_VOIDED | batch | required | IMPORTED or RECONCILED, no card ever issued | VOID, `voided_at` |
| QA_PASSED | card | – | PROVISIONED or QUARANTINED, batch RECONCILED | `qa_result` PASSED |
| QA_FAILED | card | required | PROVISIONED or QUARANTINED, batch RECONCILED | FAILED, QUARANTINED (overrides any earlier pass) |
| CARD_ISSUED | card | – | PROVISIONED or QUARANTINED, batch RECONCILED, `qa_result` PASSED | ISSUED, `issued_at` |
| CARD_QUARANTINED | card | required | PROVISIONED | QUARANTINED, clears the QA result |
| CARD_SUSPENDED | card | required | ISSUED, not suspended | Suspended, epoch and revision bump, sessions removed |
| CARD_UNSUSPENDED | card | required | ISSUED, suspended | Unsuspended, revision bump |
| CARD_RETIRED | card | required | Not RETIRED | RETIRED as described above; `issued_at` kept |

Enforced in the database, not only in code:

- New cards enter only as clean PROVISIONED rows (no QA, timestamps, suspension or bumped counters) of an existing IMPORTED batch that is still open and below `planned_count`. Every card has a batch.
- A card ID can never be inserted twice, including through `INSERT OR REPLACE`, `INSERT OR IGNORE` or an upsert: a BEFORE INSERT trigger refuses before conflict handling runs, so a retired ID is never reused. Cards, batches, hardware revisions, event kinds and events cannot be deleted. Card ID and batch, and every batch's SKU, revision, purpose, count, manifest and creation time, never change. RETIRED rows and VOID batches cannot be updated at all.
- CHECK constraints tie the columns together: non-ISSUED cards hold no owner content; ISSUED requires a PASSED QA and `issued_at`; RETIRED requires `retired_at` (not before `issued_at`); FAILED QA only on QUARANTINED or RETIRED cards; batch timestamps match the batch state.
- Sessions can only be inserted for an ISSUED card at its current epoch.
- Identifiers are validated as complete values: SKU `VL-` plus 1–13 of A–Z/0–9; revision `digits.digits` (3–7 characters); batch `B<digits>-<digits>` (4–16); operator code `op-` plus lowercase letters, digits and single inner hyphens (4–16), never a name or email address; reason code A–Z, 0–9 and inner underscores (2–32). `shared/manufacturing.ts` mirrors each rule and a unit test compares them with SQLite on thousands of generated strings.
- Events never contain owner content, contact details or credentials: only operator code, kind, target IDs, reason code and time.

Policy limits stay out of CHECK constraints because SQLite can only change a CHECK by rebuilding the table: the pilot cap of 100 cards per batch (`PILOT_BATCH_LIMIT`) is enforced by tooling, the database allows up to 10 000.

## Batch manifest

Each batch stores the SHA-256 of its manifest, canonical form v1 (`shared/manifest.ts`): ASCII text, so its UTF-8 bytes are identical; every line ends with one LF, including the last; no CR, BOM or other whitespace.

```text
vagalab-manifest-v1
batch:B2026-01
sku:VL-SC1
hw:1.0
count:3
22222A
3ABCDE
8X92AZ
```

Card IDs are canonical (uppercase, from the alphabet), sorted ascending by character code and unique; the count is decimal without leading zeroes. Non-canonical input is refused, never normalized.

An import inserts the batch, then its cards, then `BATCH_IMPORTED` as its last statement. Afterwards the operator compares the plan with the database (`assessImport`): ABSENT (nothing committed, the plan may be imported again), INCOMPLETE (batch row without every card or without `BATCH_IMPORTED`), MISMATCH (identity, count, IDs or hash differ), COMMITTED, RECONCILED or VOID. Only COMMITTED proceeds to `BATCH_RECONCILED`. INCOMPLETE and MISMATCH stop printing and issuance; the database itself refuses QA and issue until reconciliation. An operator reviews the case and either completes the missing rows from the same plan or records `BATCH_VOIDED` with a reason. Nothing is voided or retired automatically. Replaying an import fails on its first statement because the batch row already exists.

**Operator tooling (slice 3B).** `scripts/operator/` implements this contract for synthetic batches only; see [OPERATOR](OPERATOR.md). An import runs as one atomic D1 batch: the hardware revision row only if missing (`INSERT … SELECT … WHERE NOT EXISTS`), the batch with purpose `'SYNTHETIC'`, the PROVISIONED cards (scrypt-v1, pepper version 1), then `BATCH_IMPORTED`. Plain INSERTs only, so a conflict fails instead of overwriting. `assessImport` does not receive the observed batch ID or purpose, so the tooling checks those explicitly, together with SKU, revision, planned count, card IDs, stored manifest hash, the import event, fresh PROVISIONED/UNCLAIMED cards without sessions, and each stored salt and verifier against the sealed plan. Only a successful query that returns no row is ABSENT; a failed read stops for review. Synthetic batch IDs use the reserved namespace `B0-<n>`, so they never collide with production IDs (`B<year>-<n>`). The pilot cap of 100 cards is enforced there.

**Manufacturing workflow tooling (slice 3C).** The same CLI records QA_PASSED, QA_FAILED, CARD_ISSUED, CARD_QUARANTINED, CARD_SUSPENDED, CARD_UNSUSPENDED, CARD_RETIRED and BATCH_VOIDED as plain event inserts. Card events name both batch and card, so `events_card_in_batch` checks membership. The tooling repeats the trigger preconditions only to explain refusals and to report repeats as "no change"; the triggers stay the authority. Each outcome is decided by a read-back of the card's `last_event_id`, never by the write's error alone. Reason codes are narrowed to a reviewed list per kind. Completing an INCOMPLETE batch inserts only the missing planned cards from the sealed plan, plus `BATCH_IMPORTED` if missing, in one atomic batch. It runs only when every present card matches the plan and its credentials and no missing ID exists elsewhere. See [OPERATOR](OPERATOR.md) and the [runbook](RUNBOOK.md).

**Backups.** `wrangler d1 export --local` of this schema cannot be executed back as a single file. The export writes each table's rows right after its `CREATE TABLE`, and `cards.last_event_id` references `operator_events`, which is created later. D1 enforces foreign keys, so execution stops with `no such table: main.operator_events`. Rows must also load before the triggers exist. The restore rehearsal (`operator:rehearse-restore`) therefore exports schema and data separately. It executes tables, then rows, then indexes and triggers into a new state, and compares schema text, every row and `sqlite_sequence` with the source. Stored `CREATE` text keeps the line endings of the checked-out migration (CRLF for 0001 on Windows), so a restore must not normalise them. Remote D1 export, Time Travel and restore remain unverified.

## Migration policy

- Applied migrations are frozen. `migrations.lock.json` (outside `migrations/`, so Wrangler and the Vitest loader never read it) records the SHA-256 of each file's UTF-8 text after removing a leading BOM and converting CRLF and lone CR to LF, so Windows and Linux checkouts agree while any other change, comments included, is caught. `tests/unit/migrations-lock.test.ts` fails on an edited, missing or unrecorded file. Record a new, final migration with `npm run db:lock`; the script never rewrites an existing entry.
- Changes are additive: new tables, columns, indexes and triggers. Card rows and IDs are never deleted or renumbered, so every printed URL keeps its meaning. If a table rebuild is ever unavoidable, use SQLite's 12-step procedure with `PRAGMA defer_foreign_keys`, test it on a copy holding sessions and every lifecycle state, ship it alone and before the code that relies on it.
- A migration that cannot run safely on existing data starts with a side-effect-free guard. 0002 requires empty `cards` and `sessions` tables (true for every database so far: no remote database exists and local ones are unseeded); otherwise its first statement fails with `malformed JSON`, before any change. Nothing is backfilled, reset, reassigned or retired to make a migration pass. Wrangler applies each file in one transaction, so a later failure also leaves no partial schema (`npm run db:verify` proves both).
- No `BEGIN`, `COMMIT` or `SAVEPOINT` in migration files: D1 manages transactions. Keep GLOB and LIKE patterns short: local D1 refuses long patterns ("LIKE or GLOB pattern too complex") that Node SQLite accepts, which the D1 test run catches.
- After a migration, update this reference in the same change. The drift tests compare structure and behaviour, not text, so the reference can stay readable.

## Write contract

- Every resolver, credential, session and owner statement requires `lifecycle = 'ISSUED'` in the same SQL. Cards in any other lifecycle behave exactly like unknown IDs. Operator lifecycle changes go only through `operator_events`; owner statements never touch operator columns.
- Validate all fields from [API](API.md) before SQL. SQL checks are a second layer. Store only the current destination. Omit absent optional JSON keys. No raw PIN, session token, GPS, buyer details, raw IP or per-visit table.
- Require a live matching session in the write statement, including token digest, card ID, unexpired time and current epoch. Check expected revision, suspension policy and valid starting state. Increment revision and update timestamp on every configuration, PIN, wipe or suspension mutation. Zero rows means recheck authorization and state, then return the appropriate error. No silent retry or success.
- Validate the current PIN against the same epoch and revision used for the mutation. Change PIN with a new salt. Wipe sets status UNCLAIMED, clears mode, destination, Bio, all consent fields and Lost fields, and resets the counter. Preserve PIN, suspension and original ID. Both operations increment auth_epoch in the same guarded UPDATE, so sessions fail immediately even if cleanup is delayed. Delete only obsolete session epochs.
- Perform login session insertion via INSERT SELECT guarded by the verified epoch. Join sessions to current cards on each authenticated call. Logout deletes the exact session. Purge expired sessions and throttle records hourly in bounded batches. Monitor cleanup lag.
- In `waitUntil` increment the counter using `tap_count = tap_count + 1` only for the previously read ID and revision while active or lost and unsuspended. No revision bump. A delayed increment after wipe must affect zero rows.
- A resolver statement projects only current public fields using CASE expressions. Never return the row object. Restrict contact download and QR to current ACTIVE BIO with matching revision. A copied old URL must not become a pointer to a new owner's data.
- `worker/db/` implements these rules (slice 3A): `credentials.ts` is the only module that selects `pin_hash` and `pin_salt`; `cards.ts` holds the resolver projection, owner read and every guarded mutation, each returning the new revision or SESSION_REQUIRED, NOT_FOUND, SUSPENDED, REVISION_CONFLICT or INVALID_STATE from a fresh diagnostic read; `sessions.ts` creates, reads, revokes and purges sessions. Internal row types (`rows.ts`) may only be imported inside `worker/db` and `worker/auth`; routes use `shared/dto.ts`.
- Use primary reads and conditional mutations. Use [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) for related operations requiring rollback on SQL errors. A guarded update affecting zero rows is not a SQL error. Never pair it with an unconditional destructive statement.

## Verification

Exercise invalid IDs, empty activation, mixed destinations, missing consent, Lost without a phone, leaked recovery details after restoring, bank fields without opt-in, duplicate provisioning, mismatched session ownership, stale revision, counter races, revoked epochs and suspended wipe. Run against in-memory SQLite and again against local D1 before release.

Slice 3A covers this with `npm test` (schema cases, lifecycle matrix, precondition and rollback on Node SQLite and on local D1 through the Vitest loader; repository tests on local D1) and `npm run db:verify`, which applies the migrations through the real `wrangler d1 migrations apply --local` path in temporary persistence directories (never the preview or e2e state) and checks trigger loading, D1 refusals, the 0002 precondition on UNCLAIMED, ACTIVE and LOST cards and on sessions, and rollback of a late failure. Fixtures are synthetic: `tests/fixtures/cards.ts` drives cards through the event path with the test-only PIN verifier.

Slice 3B adds `tests/unit/operator/`: import, reconciliation and every assessment outcome on in-memory SQLite (including uncertain writes, failed reads, wrong observed batch ID and purpose, and credential drift), plus a real local D1 run of the CLI under plain `node` in temporary directories, which also checks that `.wrangler/state` and `.wrangler/e2e-state` are unchanged.

Slice 3C adds three test files:

- `tests/unit/operator/lifecycle.test.ts` runs on in-memory SQLite. It covers the workflow, repeats, invalid transitions (including a stale read refused by the trigger), reason codes, purpose and membership guards, replayed events and imports, and permanent retirement: the PIN no longer verifies, sessions end, and the ID can never be reinserted or changed. It also covers uncertain event and void outcomes, completion, void and the three drills.
- `cli-lifecycle-node.test.ts` runs the same flows and the export → restore rehearsal on real local D1.
- `tests/worker/issuance.test.ts` drives a batch to ISSUED with the tooling's own SQL in workerd. It checks the resolver and credential reads for every lifecycle, and that `/t/{id}` answers each lifecycle correctly (since slice 5: 302 to setup for ISSUED UNCLAIMED, generic 404 otherwise).

Slices 4 and 5 add no migration; `migrations.lock.json` is unchanged. The routes use the slice 3A functions as they were:

- `worker/routes/auth.ts` uses the credential read, `createSession`, `readSession` and `revokeSession`.
- `worker/routes/cards.ts` uses `readOwnCard`, `saveDestination`, `changePin` and `wipeCard`.
- `worker/routes/tap.ts` uses `readResolution` and `incrementTapCount`.
- The only new SQL is the limiter in `worker/db/limits.ts` (one conditional upsert per bucket on `auth_limits`, plus the bounded purge).

The worker tests (`tests/worker/auth.test.ts`, `change-pin.test.ts` and `redirect-flow.test.ts`) exercise these guarantees through HTTP:

- the session guard inside each write;
- zero-row diagnosis into 401, 403 or 409;
- epoch bumps ending sessions;
- concurrent saves with one revision, where exactly one wins;
- concurrent change-PIN and wipe, where exactly one wins and the other gets 401 or 409;
- a counter increment delayed past an edit or wipe changing nothing.
