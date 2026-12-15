# Operator runbook · synthetic manufacturing workflow (slice 3C)

The procedure an operator follows to take a **synthetic** batch from plan to issued cards, and to recover when something goes wrong. Commands belong to the local operator CLI described in [OPERATOR](OPERATOR.md). Everything here runs against an isolated local D1 with synthetic data. It is a rehearsal of the production process, not that process: production issuance, key custody, the print handoff and remote D1 remain unauthorized and undesigned ([SECURITY](SECURITY.md#issuance-and-ownership), [ROADMAP](ROADMAP.md#decisions-requiring-real-evidence)).

## Ground rules

- Use your operator code (`--actor op-…`), never a name or email address. The default is `op-synthetic`.
- Every change is one row in `operator_events`. The database checks it and applies it in the same statement. No command updates a card or batch directly, and nothing is retried, voided or retired automatically.
- Repeating a command is safe. If its effect is already in place, it prints `no change … nothing recorded` and exits 0.
- An invalid transition is refused with exit 6 and leaves nothing behind. Exit 5 means **stop**: the outcome or state needs a person to look at it.
- Reason codes come from a reviewed list per event kind (`scripts/operator/reasons.ts`). Use `SYNTHETIC_DRILL` for rehearsal events.
- Never print, hand out or scan a card whose batch is not RECONCILED, or whose last QA failed.
- Retirement (`retire`) and voiding (`void`) are permanent. Both need `--yes`; without it they only describe what would happen.

## Lifecycle at a glance

```text
plan → import → BATCH_IMPORTED → reconcile → BATCH_RECONCILED
                                              │
card:  PROVISIONED ── qa pass ──► (QA PASSED) ── issue-card ──► ISSUED ⇄ suspend / unsuspend
          │  └─ qa fail ─► QUARANTINED (QA FAILED) ── qa pass ──► QUARANTINED (QA PASSED) ── issue-card
          │                        ▲                                   │
          │                        └──────────── qa fail ──────────────┘  (quarantine is refused here)
          └─ quarantine ─► QUARANTINED (QA cleared)
       any state except RETIRED ── retire --yes ──► RETIRED (final)
batch: IMPORTED or RECONCILED ── void --yes ──► VOID (final; only while no card was ever issued)
```

| Command | Event | Allowed from | Repeat |
| --- | --- | --- | --- |
| `qa --result pass` | QA_PASSED | PROVISIONED or QUARANTINED card, batch RECONCILED | no change if QA already PASSED |
| `qa --result fail --reason R` | QA_FAILED | same | no change if already QUARANTINED with QA FAILED |
| `issue-card` | CARD_ISSUED | PROVISIONED or QUARANTINED, batch RECONCILED, QA PASSED | no change if ISSUED |
| `quarantine --reason R` | CARD_QUARANTINED | PROVISIONED | no change if QUARANTINED with QA FAILED or no QA; **refused (exit 6) if QUARANTINED with QA PASSED**, see below |
| `suspend --reason R` | CARD_SUSPENDED | ISSUED, not suspended | no change if suspended |
| `unsuspend --reason R` | CARD_UNSUSPENDED | ISSUED, suspended | no change if not suspended |
| `retire --reason R --yes` | CARD_RETIRED | anything but RETIRED | no change if RETIRED |
| `void --reason R --yes` | BATCH_VOIDED | IMPORTED or RECONCILED, no card ever issued | no change if VOID |

`--card` accepts one ID or a comma-separated list (up to 100). Cards are processed in order. The first refusal stops the command; cards before it keep their events.

## Standard workflow

1. **Prepare.** `npm run operator:init` creates the operator home and the isolated database. Check `npm run operator:list`.
2. **Plan, import, reconcile.** `npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count N`, or the three steps separately ([OPERATOR](OPERATOR.md#workflow)). Continue only when `operator:status -- --batch B0-n` exits 0 with `RECONCILED`.
3. **Physical QA, per unit.** Follow [HARDWARE · Release each unit](HARDWARE.md#release-each-unit): decoded NFC, scanned QR, insert ID and the batch record must match one-to-one. For synthetic rehearsals the checks are simulated.
   - All passed: `npm run operator:qa -- --batch B0-n --card ID[,ID…] --result pass`
   - Any check failed: `npm run operator:qa -- --batch B0-n --card ID --result fail --reason NFC_NO_READ` (or `NFC_WRONG_URL`, `QR_UNREADABLE`, `QR_WRONG_URL`, `ID_MISMATCH`, `INSERT_MISMATCH`, `PCB_DAMAGE`, `LED_FAULT`, `WRITE_LOCK_FAILED`, `DUPLICATE_UNIT`, `INSERT_DAMAGED`, `PACKAGING_DAMAGE`, `HELD_FOR_REVIEW`). The card becomes QUARANTINED with QA FAILED.
   - Duplicate unit, damaged or mismatched insert, damaged packaging, or a unit held for review, on a **PROVISIONED** card: `npm run operator:quarantine -- --batch B0-n --card ID --reason DUPLICATE_UNIT` (or `INSERT_DAMAGED`, `INSERT_MISMATCH`, `PACKAGING_DAMAGE`, `HELD_FOR_REVIEW`). Any earlier pass on that PROVISIONED card is cleared.
4. **Issue.** `npm run operator:issue-card -- --batch B0-n --card ID[,ID…]`. From this moment the card is the only kind that may resolve publicly or accept a login (from slices 4 and 5 on). Issue a card only when it is physically ready to leave the studio.
5. **Check.** `npm run operator:cards -- --batch B0-n` lists every card. `--card ID` shows one card's event history (time, kind, operator, reason). No credential is ever shown.
6. **Destroy private files** once every card is issued, quarantined or retired: `npm run operator:cleanup -- --batch B0-n --yes` removes the sealed activation inserts (the database rows stay).

A quarantined card can return: after the cause is fixed and every check passes again, `qa --result pass`, then `issue-card`. A unit that cannot be fixed is retired (`retire --reason QA_UNRECOVERABLE --yes`).

**Holding a quarantined card again after its retest passed.** A QUARANTINED card with QA PASSED can be issued. `quarantine` cannot hold it again: the database accepts quarantine only from PROVISIONED, so the command is **refused with exit 6**. Nothing is recorded, and the pass is **not** cleared; the message says so and prints the command to use instead. Record a failed QA with the reason, which holds the card until a fresh pass:

```text
npm run operator:qa -- --batch B0-n --card ID --result fail --reason INSERT_DAMAGED
```

Every quarantine reason is also a QA failure reason. Afterwards `issue-card` is refused (exit 6) until the card passes QA again. `quarantine` on a QUARANTINED card with QA FAILED, or with no QA, reports `no change`: it is already held. The new reason is not recorded.

## After issue

| Situation | Command | Effect |
| --- | --- | --- |
| Abuse report, security review, owner request | `suspend --reason ABUSE_REPORT` (or `SECURITY_REVIEW`, `OWNER_REQUEST`) | The public URL answers 404 and the card cannot publish (sign-in, PIN change, logout and wipe still work, per SPEC), auth epoch and revision bump, every session is removed. A wipe by the owner cannot undo it. |
| Review cleared, owner verified | `unsuspend --reason REVIEW_CLEARED` (or `OWNER_VERIFIED`) | Revision bump. Sessions stay ended; the owner logs in again. |
| Card returned, destroyed, credential exposed | `retire --reason RETURNED --yes` (or `DESTROYED`, `CREDENTIAL_EXPOSED`, `LOST_IN_PRODUCTION`) | Permanent tombstone: owner content wiped, PIN verifier and salt replaced with random bytes, so the printed PIN never works again; sessions removed; `issued_at` kept for audit. The ID is never reissued. |

A returned card is **never** reissued or re-provisioned. Its replacement is a new card from a new batch.

Once issued, an UNCLAIMED card's URL `/t/<id>` sends the holder to `/manage?cardId=<id>&setup=1`. It redirects only after the owner signs in, accepts the publication consent and saves an HTTPS destination. To rehearse the owner side end to end with synthetic cards, run `npm run test:e2e:auth -- --isolated`. It uses its own temporary operator home and D1, never the ones used here (see [OPERATOR](OPERATOR.md#development-seed)).

## Recovery

| Symptom (command, exit) | Meaning | Do this |
| --- | --- | --- |
| `import` exit 5 UNCERTAIN, or the import was interrupted | The write's outcome is unknown | Do not print and do not import again. Run `status`. If COMMITTED: `reconcile --after-review`. If ABSENT (from a successful read): `reconcile` records ABSENT_CONFIRMED, then `import --after-review` once the cause is understood. If INCOMPLETE: next row. |
| `status` / `reconcile` exit 5 INCOMPLETE | A batch row exists without every planned card, or without BATCH_IMPORTED | Stop printing. Review `status`. Then **either** complete it from the same plan, `complete --batch B0-n --after-review` (inserts only the missing planned cards with their sealed credentials, plus BATCH_IMPORTED, atomically), then `reconcile`. **Or** void it, `void --batch B0-n --reason IMPORT_INCOMPLETE --yes`. |
| `complete` exit 6 | A missing planned ID now exists elsewhere, or the database refused the completion | The plan can no longer be completed. Void the batch (`IMPORT_INCOMPLETE`). |
| `status` / `reconcile` / `complete` exit 5 MISMATCH | The database differs from the plan (hash, count, IDs or credentials) | Never complete or reconcile it. Void it (`IMPORT_MISMATCH`), keep the artifacts for review, investigate how it happened. |
| Card command exit 5 UNCERTAIN | The event was sent but the read-back failed | Nothing is retried. When the database is reachable, `cards --batch B0-n --card ID` shows whether the event exists. Then run the same command again: it reports `no change` if the event was recorded, and records it once if not. |
| `void` exit 5 UNCERTAIN | Same, for a batch | Run `status`, then repeat the `void`: a recorded void reports `no change`. |
| Card command exit 6 "refused" | Invalid transition (the message says why), or the database refused it after a stale read | Nothing was recorded. Read the reason; check `cards`. Do not work around it with SQL. |
| `quarantine` exit 6 "latest QA result is PASSED" | The card is QUARANTINED but its retest passed, so it is still issuable; the pass was not cleared | Run the printed `qa --result fail --reason R` to hold it. Do not issue it until it passes QA again. |
| `void` exit 6 "issued cards" | A card of the batch was issued at some point | A batch with issued cards is never voided. Suspend or retire the affected cards individually. |
| Exit 3 purpose not SYNTHETIC | The database holds a batch this tooling must not touch | Stop and investigate. |
| Exit 4 not ready | No operator home, no isolated database or migrations differ | `operator:init`, see [OPERATOR](OPERATOR.md#failure-handling-and-recovery). |

After voiding a batch: cards in it can never pass QA or be issued, and `operator:inserts` refuses the batch (exit 3). Retire the physical units that exist (`retire --reason BATCH_VOIDED --yes`) and destroy its sealed inserts with `cleanup --yes`. Retired cards are always left out of `operator:inserts`.

## Replays and reprints

- **Import replay.** Refused twice over: by the local journal and by the database (the batch row and every card ID already exist). A voided or reconciled batch cannot be imported again.
- **Event replay.** Re-sending an event that already took effect (issue, suspend, retire, void, reconcile) is refused by the database's precondition triggers. The tooling reports it as `no change` before it gets that far.
- **Reprinting an activation insert.** Not a supported operation. A damaged or mismatched insert is a QA failure (`INSERT_MISMATCH`, `INSERT_DAMAGED`), or a quarantine (`INSERT_DAMAGED`) while the card is still PROVISIONED. If the card cannot be released with its original insert, retire it. A retired card's original PIN no longer verifies, so a stray copy of its insert is useless (tested). The synthetic tooling cannot stop someone from decrypting inserts of a void batch again (`operator:inserts` reads local files only). The production print handoff must close that gap.
- **ID reuse.** The database refuses to insert any existing card ID, retired ones included, through INSERT, INSERT OR REPLACE, INSERT OR IGNORE or an upsert. The planner never generates an ID that exists.

## Drills

Run each drill in the operator state, or better in a temporary one, at least once per tooling change and before any real issuance rehearsal. A drill creates the failure on purpose through the real import or event code with an injected fault. It checks that the tooling stopped in the expected state, then prints the recovery steps. Drill batches stay in the database for good. Drills refuse the dev seed database.

```text
npm run operator:drill -- --scenario incomplete-import [--count 5] [--missing 2]
npm run operator:drill -- --scenario uncertain-import [--count 5]
npm run operator:drill -- --scenario uncertain-event --batch B0-n --card ID
```

| Drill | What it does | Expected stop | Recovery to practise |
| --- | --- | --- | --- |
| incomplete-import | Plans a new batch, sends the batch row and all but `--missing` cards, never BATCH_IMPORTED | Journal IMPORT_UNCERTAIN; status INCOMPLETE (exit 5) | `reconcile` → STOPPED, then `complete --after-review` → `reconcile`; or `void --reason IMPORT_INCOMPLETE --yes` |
| uncertain-import | Plans a new batch; the atomic import commits, then reports an error | Journal IMPORT_UNCERTAIN; status COMMITTED (exit 5) | `import` refused; `reconcile --after-review` |
| uncertain-event | Records QA_FAILED (`SYNTHETIC_DRILL`) for a PROVISIONED card without QA in a RECONCILED batch, and refuses any other card before writing. The write commits, then every read fails. Afterwards the drill checks the real database: the card must be held. | Exit 5 UNCERTAIN; card QUARANTINED with QA FAILED, not issuable | `cards --card ID`, then repeat `qa --result fail --reason SYNTHETIC_DRILL` → `no change`. Release the card only after real checks pass (`qa --result pass`, then `issue-card`), or retire it. |

## Backup and restore rehearsal

`npm run operator:rehearse-restore [-- --state <dir>] [--keep]` proves that a `wrangler d1 export` backup rebuilds the isolated database exactly:

1. Fingerprints the source: schema text, every row of every table, `sqlite_sequence`.
2. Copies the source's D1 files into a new temporary directory outside the repository. It runs `wrangler d1 export --local` there twice, schema-only and data-only. Export has no `--persist-to`, so it reads only the copy.
3. Builds the restore script in this order: tables, rows, indexes and triggers.
4. Runs `wrangler d1 execute --local --file` into a second new state in the same temporary directory.
5. Fingerprints the copy, probes five forbidden writes that its triggers must refuse, fingerprints again and re-checks the source.
6. Deletes the temporary directory unless `--keep` is given. It holds synthetic verifiers.

Exit 0 means identical. Exit 5 lists every difference. Run it after each migration and before relying on a backup. The rehearsal found two things a plain restore gets wrong:

- **Table order.** A single full export cannot be executed as-is. It writes each table's rows straight after its `CREATE TABLE`. `cards` (from migration 0001) references `operator_events` (from 0002), and D1 enforces foreign keys, so execution fails with `no such table: main.operator_events`.
- **Line endings.** SQLite stores each `CREATE` text verbatim. On this Windows checkout migration 0001 has CRLF line endings, and an exact restore must keep them.

A production backup procedure must handle both before it is trusted.

## Sign-off for a synthetic rehearsal

- [ ] `operator:status` exit 0 for the batch; `operator:list` counts match the plan.
- [ ] Every card is ISSUED, QUARANTINED or RETIRED, with a reason code on every QA failure, quarantine, suspension and retirement.
- [ ] `operator:cards` shows no unexpected events and every actor is an operator code.
- [ ] All three drills run and recovered.
- [ ] `operator:rehearse-restore` exit 0.
- [ ] `operator:cleanup --yes` run; no decrypted inserts file is left anywhere.
