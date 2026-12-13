-- Migration 0001 · initial schema
-- Verbatim copy of the reference SQL in docs/DATABASE.md (checked by tests/unit/schema.test.ts).
-- Never edit an applied migration: schema changes go in a new numbered migration and the reference.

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
