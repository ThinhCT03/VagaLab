-- Migration 0002 · manufacturing records, operator lifecycle and audit events (slice 3A)
--
-- Additive only. Never edit once applied: migrations.lock.json records its checksum.
-- Precondition: no card or session exists (true for every database today: no remote database
-- exists and local databases are not seeded). Nothing is backfilled, reset or deleted. The first
-- statement fails with an error and no side effects when the precondition does not hold.
--
-- Operator lifecycle changes happen only by inserting into operator_events. BEFORE INSERT triggers
-- check each event's preconditions and AFTER INSERT triggers apply it, inside the same statement,
-- so a refused operation leaves neither a state change nor an event. Direct updates of operator
-- columns are refused unless they carry the event that caused them (last_event_id).

SELECT CASE WHEN EXISTS (SELECT 1 FROM cards) OR EXISTS (SELECT 1 FROM sessions)
  THEN json('migration 0002 requires empty cards and sessions tables') END;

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

-- Operator columns on cards. Non-ISSUED cards hold no owner configuration.
ALTER TABLE cards ADD COLUMN batch_id TEXT REFERENCES batches(batch_id);
ALTER TABLE cards ADD COLUMN lifecycle TEXT NOT NULL DEFAULT 'PROVISIONED'
  CHECK (lifecycle IN ('PROVISIONED','ISSUED','QUARANTINED','RETIRED')
    AND (lifecycle = 'ISSUED' OR (status = 'UNCLAIMED' AND mode IS NULL AND tap_count = 0)));
ALTER TABLE cards ADD COLUMN qa_result TEXT
  CHECK ((qa_result IS NULL OR qa_result IN ('PASSED','FAILED'))
    AND (lifecycle <> 'ISSUED' OR qa_result = 'PASSED')
    AND (qa_result IS NOT 'FAILED' OR lifecycle IN ('QUARANTINED','RETIRED')));
ALTER TABLE cards ADD COLUMN qa_at INTEGER
  CHECK ((qa_at IS NULL) = (qa_result IS NULL) AND (qa_at IS NULL OR qa_at >= 1767225600));
ALTER TABLE cards ADD COLUMN issued_at INTEGER
  CHECK ((issued_at IS NULL OR issued_at >= 1767225600) AND CASE lifecycle
    WHEN 'ISSUED' THEN issued_at IS NOT NULL
    WHEN 'RETIRED' THEN 1
    ELSE issued_at IS NULL END);
ALTER TABLE cards ADD COLUMN retired_at INTEGER
  CHECK (CASE WHEN lifecycle = 'RETIRED'
    THEN retired_at IS NOT NULL AND retired_at >= 1767225600 AND retired_at >= coalesce(issued_at, 0)
    ELSE retired_at IS NULL END);
ALTER TABLE cards ADD COLUMN last_event_id INTEGER REFERENCES operator_events(event_id);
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
