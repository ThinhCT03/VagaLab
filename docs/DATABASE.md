# D1 reference schema and consistency rules

`migrations/0001_initial_schema.sql` is a verbatim copy of this SQL, created in slice 1 to prove the local schema. A unit test fails if the two drift. It applied cleanly to local D1 (Miniflare) and in-memory Node SQLite on 2026-12-13. Data-slice changes go in new numbered migrations, with this reference updated alongside. Remote D1 is still unverified. Use bound parameters, Unix seconds in UTC, UTF-8 JSON and explicit column projections. Enable SQLite foreign keys in local tests.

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
```

## Write contract

- Validate all fields from [API](API.md) before SQL. SQL checks are a second layer. Store only the current destination. Omit absent optional JSON keys. No raw PIN, session token, GPS, buyer details, raw IP or per-visit table.
- Require a live matching session in the write statement, including token digest, card ID, unexpired time and current epoch. Check expected revision, suspension policy and valid starting state. Increment revision and update timestamp on every configuration, PIN, wipe or suspension mutation. Zero rows means recheck authorization and state, then return the appropriate error. No silent retry or success.
- Validate the current PIN against the same epoch and revision used for the mutation. Change PIN with a new salt. Wipe sets status UNCLAIMED, clears mode, destination, Bio, all consent fields and Lost fields, and resets the counter. Preserve PIN, suspension and original ID. Both operations increment auth_epoch in the same guarded UPDATE, so sessions fail immediately even if cleanup is delayed. Delete only obsolete session epochs.
- Perform login session insertion via INSERT SELECT guarded by the verified epoch. Join sessions to current cards on each authenticated call. Logout deletes the exact session. Purge expired sessions and throttle records hourly in bounded batches. Monitor cleanup lag.
- In `waitUntil` increment the counter using `tap_count = tap_count + 1` only for the previously read ID and revision while active or lost and unsuspended. No revision bump. A delayed increment after wipe must affect zero rows.
- A resolver statement projects only current public fields using CASE expressions. Never return the row object. Restrict contact download and QR to current ACTIVE BIO with matching revision. A copied old URL must not become a pointer to a new owner's data.
- Use primary reads and conditional mutations. Use [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) for related operations requiring rollback on SQL errors. A guarded update affecting zero rows is not a SQL error. Never pair it with an unconditional destructive statement.

## Verification

Exercise invalid IDs, empty activation, mixed destinations, missing consent, Lost without a phone, leaked recovery details after restoring, bank fields without opt-in, duplicate provisioning, mismatched session ownership, stale revision, counter races, revoked epochs and suspended wipe. Run against in-memory SQLite and again against local D1 before release.
