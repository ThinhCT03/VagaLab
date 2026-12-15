# Operator guide · synthetic batches (slices 3B and 3C)

The operator CLI in `scripts/operator/` plans, imports and reconciles **synthetic** NFC card batches in an isolated local D1 (slice 3B). It also records the manufacturing workflow there as operator events: QA, issue, quarantine, suspend, unsuspend, retire and void (slice 3C). Failure drills and a backup restore rehearsal are part of it too. It is local development tooling, not part of the website or the Worker bundle, and it never contacts Cloudflare. Production issuance is not authorized.

Read with [DATABASE](DATABASE.md#batch-manifest) (import contract, manifest v1) and [SECURITY](SECURITY.md#issuance-and-ownership). The step-by-step procedure, recovery playbook and drills are in the [operator runbook](RUNBOOK.md).

## Environment

- Node ≥ 22.18 (tested on 24.11). Node runs the TypeScript directly through type stripping, so there is no build step and no `tsx`. Relative imports in modules Node loads carry explicit `.ts` extensions (`shared/`, `worker/crypto/`, `scripts/operator/`). Only erasable syntax is allowed there (`erasableSyntaxOnly` in `scripts/operator/tsconfig.json`).
- Run `npm ci` first. Wrangler from `node_modules` provides local D1 (Miniflare).

| Location | Content | Default | Override |
| --- | --- | --- | --- |
| Isolated database | `operator-state.json` marker, generated `operator.wrangler.jsonc` (local only, placeholder ID `…0003`, no account), D1 under `v3/` | `.wrangler/operator-state/` (gitignored) | `--state <dir>` |
| Operator home | `operator-home.json` marker, `keys/pepper-v1.hex` (synthetic pepper), `keys/artifact-key.hex` (AES-256-GCM key), `batches/<batch>/` | `~/.vagalab-operator/synthetic/`, **outside the repository** | `VAGALAB_OPERATOR_HOME` (absolute path, never inside the repository) |
| Dev seed database | One reconciled batch for `npm run preview:seed` | `.wrangler/dev-seed-state/` | none |
| Staging operator home | Same layout; its marker says `target: staging`. Its `keys/pepper-v1.hex` becomes the staging Worker's `PIN_PEPPER_V1`. | none: `init --target staging` needs `VAGALAB_OPERATOR_HOME` set explicitly to a new directory | `VAGALAB_OPERATOR_HOME` |
| Staging state | Marker role `staging`, placeholder ID `…0004`, local only | `.wrangler/staging-operator-state/` (gitignored) | `--state <dir>` |

The keys are random local values that `init` creates once and never overwrites. A local home's keys are synthetic only: never reuse them for staging or production. A staging home's pepper is used for the staging Worker only, and never for production ([STAGING](STAGING.md#staging-pepper-handoff-remote-step-untested)). The pepper is never stored with D1.

A home and a state have a target, local or staging, and the tool refuses to mix them: a local home with a staging state, or the reverse, is exit 3 for plan, import and issue. A home never changes target. A staging home's batches always use the URL base `https://staging.vagalab.vn`; `--url-base staging` with a local home, or `local` or `invalid` with a staging home, is exit 2. Production URLs are never accepted.

### What the tool refuses

| Request | Result |
| --- | --- |
| `--remote`, `--env`, `--preview`, `--account-id`, `--database-id` | exit 3 |
| `--purpose` other than `SYNTHETIC` | exit 3 |
| A batch ID outside the synthetic namespace `B0-<n>` (production uses `B<year>-<n>`) | exit 3 |
| A `--state` equal to, inside or containing `.wrangler/state` (preview) or `.wrangler/e2e-state` (browser tests) | exit 3, before any IO |
| An operator home or decrypted file inside the repository | exit 3 |
| A state directory without the operator marker or without a database | exit 4. Nothing is created, there is no fallback. |
| A database whose `d1_migrations` differs from `migrations.lock.json` | exit 4 |

Child Wrangler processes run with every `CLOUDFLARE_*` and `CF_*` variable removed. Migrations use `wrangler d1 migrations apply DB --local --persist-to <state>`. Data access goes through Wrangler's local platform proxy with remote bindings disabled. Wrangler keeps D1 under `<state>/v3`, and the proxy is pointed at exactly that directory.

## Commands

All commands accept `--help`. Use `npm run operator -- <command> …` or the aliases below.

| npm script | Purpose |
| --- | --- |
| `operator:init [-- --target local\|staging]` | Create the operator home and isolated database, then apply migrations. Idempotent. `--target staging` needs an explicit `VAGALAB_OPERATOR_HOME` and defaults the state to `.wrangler/staging-operator-state`. |
| `operator:plan -- --sku VL-SC1 --revision 1.0 --count N [--batch B0-n] [--url-base invalid\|local\|staging] [--concurrency 1-8] [--dry-run]` | Plan a batch. Writes local artifacts only. |
| `operator:import -- --batch B0-n [--actor op-…] [--dry-run] [--after-review]` | Atomic import, then read-back verification. |
| `operator:reconcile -- --batch B0-n [--actor op-…] [--dry-run] [--after-review]` | Record `BATCH_RECONCILED` for a confirmed COMMITTED batch. |
| `operator:status -- --batch B0-n` | Read-only comparison of plan, journal and database. Exit 0 when consistent, 5 when there is something to review. |
| `operator:list` | Batches in the database, plus local plans that are not in it. |
| `issue:synthetic -- --sku VL-SC1 --revision 1.0 --count N` | plan → import → reconcile. Stops at the first unexpected result. |
| `operator:seed [-- --count N]` | Optional dev seed in `.wrangler/dev-seed-state` (default 3 cards). |
| `operator:inserts -- --batch B0-n --decrypt-to <file> [--state <dir>]` | Decrypt activation inserts to a new 0600 file outside the repository. It first reads the isolated database: the batch must be SYNTHETIC and RECONCILED. A VOID batch exits 3, and an IMPORTED one exits 5. RETIRED cards and cards missing from the database are left out. Prints only the path and counts. |
| `operator:cleanup -- --batch B0-n [--yes]` | Delete a batch's local artifacts. Database rows are permanent. |
| `operator:reset [-- --state <dir>] [--yes]` | Delete an isolated database directory that has the operator marker. |
| `preview:seed` | `wrangler dev --port 8788 --persist-to .wrangler/dev-seed-state`. The normal preview on 8787 is untouched. |

Manufacturing workflow (slice 3C). Each records one operator event per card or batch. A repeat reports `no change` and records nothing. An invalid transition exits 6 and records nothing. All take `--actor`, `--dry-run` and `--state`, and `--card` accepts a comma-separated list.

| npm script | Purpose |
| --- | --- |
| `operator:qa -- --batch B0-n --card ID --result pass\|fail [--reason R]` | QA_PASSED, or QA_FAILED with a reason (the card becomes QUARANTINED). Needs a RECONCILED batch. |
| `operator:issue-card -- --batch B0-n --card ID` | CARD_ISSUED for cards with a passed QA. |
| `operator:quarantine -- --batch B0-n --card ID --reason R` | CARD_QUARANTINED for PROVISIONED cards; clears any QA pass. A QUARANTINED card whose retest passed is refused (exit 6) and keeps its pass: hold it with `operator:qa --result fail --reason R` ([runbook](RUNBOOK.md#standard-workflow)). |
| `operator:suspend` / `operator:unsuspend -- --batch B0-n --card ID --reason R` | CARD_SUSPENDED (epoch and revision bump, sessions removed) / CARD_UNSUSPENDED, for ISSUED cards. |
| `operator:retire -- --batch B0-n --card ID --reason R --yes` | CARD_RETIRED. Permanent; without `--yes` it only describes. |
| `operator:void -- --batch B0-n --reason R --yes` | BATCH_VOIDED for a batch none of whose cards was ever issued. Final; without `--yes` it only describes. |
| `operator:complete -- --batch B0-n --after-review` | Completes an INCOMPLETE import from its own plan and sealed material, atomically. |
| `operator:cards -- --batch B0-n [--card ID]` | Read-only: lifecycle, QA and suspension per card, or one card's event history. |
| `operator:drill -- --scenario incomplete-import\|uncertain-import\|uncertain-event …` | Creates a failure on purpose and prints the recovery steps ([runbook](RUNBOOK.md#drills)). The uncertain-event drill records a failed QA (`SYNTHETIC_DRILL`), so its card is left held, never ready for issue. |
| `operator:rehearse-restore [-- --keep]` | `wrangler d1 export` → restore into a new temporary state → identical? ([runbook](RUNBOOK.md#backup-and-restore-rehearsal)). |
| `operator:staging-sql -- --batch B0-n --out <file> [--state <dir>] [--keep]` | Staging home and staging state only. Writes one reconciled SYNTHETIC batch (at most 20 cards, none RETIRED) as SQL, applies it twice to a fresh local D1 to prove it (second apply refused), and only then publishes it to `--out` (outside the repository, never overwriting). Any rehearsal failure, exception or cleanup failure leaves `--out` unwritten (exit 5). No PIN or pepper in the file; verifiers and salts are, so it is sensitive. Never contacts Cloudflare ([STAGING](STAGING.md#synthetic-cards-on-staging)). |

Reason codes must come from the reviewed list per event kind in `scripts/operator/reasons.ts` (for example `NFC_NO_READ`, `INSERT_DAMAGED`, `ABUSE_REPORT`, `RETURNED`, `IMPORT_INCOMPLETE`, `SYNTHETIC_DRILL`). The database accepts any well-formed code; the tooling narrows it so a code can never carry a name or free text.

`--count` is a plain integer from 1 to `PILOT_BATCH_LIMIT` (100). Supported products: SKU `VL-SC1`, revision `1.0`. The default actor is `op-synthetic`. Actors are operator codes, never names or email addresses.

Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | ok |
| 1 | internal error (type only; set `VAGALAB_OPERATOR_DEBUG=1` for a stack) |
| 2 | usage |
| 3 | refused by policy |
| 4 | environment not ready |
| 5 | stopped for review |
| 6 | conflict (exists, replay, collision) |

Arguments are validated before the environment is checked.

## Workflow

```text
npm run operator:init
npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 10
# or step by step:
npm run operator:plan -- --sku VL-SC1 --revision 1.0 --count 10
npm run operator:import -- --batch B0-1
npm run operator:reconcile -- --batch B0-1
npm run operator:status -- --batch B0-1
```

### Planning

1. Card IDs come from `randomBytes`: one byte per symbol, masked to 5 bits. 256 is a multiple of 32, so the IDs are uniform over the 32-symbol alphabet. Duplicates within the batch are regenerated. So are IDs that already exist in the database in any lifecycle, retired ones included. The planner gives up with exit 6 after 10 rounds.
2. Each card gets a PIN from `randomInt(0, 1 000 000)`, zero-padded and kept as a string, so `000042` survives. Each card also gets an independent 16-byte salt.
3. Verifiers come from the production `derivePinVerifier` (scrypt-v1, N=16384, r=8, p=5, HMAC-SHA-256 with the synthetic pepper v1). They run with bounded concurrency: the default is min(4, cores) and `--concurrency` allows 1–8. The KDF is never weakened. Only unit tests swap it, through the module API.
4. The manifest is `canonicalManifest` and `manifestSha256` from `shared/manifest.ts`.
5. The batch ID must be unused in both the database and the operator home. When `--batch` is omitted, the next free `B0-<n>` is chosen.

### Import

1. **Pre-checks.** The journal must say `PLANNED`, or `IMPORT_FAILED` / `ABSENT_CONFIRMED` together with `--after-review`. The plan's manifest hash is recomputed. The sealed import material must match the plan's IDs. A successful read must find no such batch (otherwise exit 6, replay refused). No planned card ID may exist in the database.
2. The journal records `IMPORT_STARTED`.
3. One atomic D1 batch runs, in this order:
   - Hardware revision, only if missing.
   - The batch, with purpose literal `'SYNTHETIC'`.
   - The cards: PROVISIONED, UNCLAIMED, scrypt-v1, pepper version 1.
   - `BATCH_IMPORTED` last.

   Plain INSERTs only. The migration 0002 triggers are unchanged and still enforce every rule.
4. **Read-back.** Success requires a resolved write *and* a COMMITTED assessment that passes every check listed under Reconciliation. A refused write counts as `IMPORT_FAILED` (exit 6) only when a successful read shows ABSENT. Every other combination counts as `IMPORT_UNCERTAIN` (exit 5): the write errored after committing, a read failed, or a resolved write did not assess as COMMITTED.

### Reconciliation

`assessImport()` receives neither the observed batch ID nor the purpose, so `scripts/operator/assess.ts` checks these explicitly first:

- The observed batch ID equals the requested one.
- The purpose is SYNTHETIC. Anything else is refused with exit 3.
- SKU, revision and planned count equal the plan.
- The card IDs contain nothing unplanned.
- The stored manifest SHA-256 equals the plan's.
- `BATCH_IMPORTED` exists.

While the batch is still IMPORTED, it also checks:

- Every card is PROVISIONED and UNCLAIMED, and there are no sessions.
- Scheme and pepper version match the plan.
- Each salt and verifier equals the sealed import material. This is compared in memory and never printed.

| Assessment | Action |
| --- | --- |
| COMMITTED | Insert `BATCH_RECONCILED`, read back, and require `RECONCILED` with cards still PROVISIONED/UNCLAIMED and no sessions. Journal `RECONCILED`, then delete the sealed import material (`MATERIAL_REMOVED`). If the import outcome was uncertain, `--after-review` is required first. |
| RECONCILED | Report only. Idempotent, no event. |
| ABSENT | Nothing committed. After an uncertain import the journal records `ABSENT_CONFIRMED`, and `import --after-review` may be used after review. Exit 5. |
| INCOMPLETE / MISMATCH | Journal `STOPPED`, exit 5. No printing or issuance. An operator decides: complete an INCOMPLETE batch from the same plan (`complete --after-review`) or void it (`void --reason … --yes`). A MISMATCH is only ever voided. |
| VOID | Exit 5. Final. |
| Read failure | Exit 5, journal unchanged. **Never ABSENT.** Only a successful query that returns no row means ABSENT. |

Nothing is ever voided, replayed, overwritten or retried automatically.

### Card events and their outcome (slice 3C)

`scripts/operator/lifecycle.ts` reads the card and its batch first. Then it decides, with the same rules as the `events_card_preconditions` trigger: the action applies, it is a repeat (`no change`, exit 0, no event), or it is refused (exit 6, nothing written). Every card must belong to the named batch, and the batch purpose must be SYNTHETIC (otherwise exit 3). The event names both batch and card, so the database checks membership too. After the write, the read-back decides:

| Write | Read-back | Result |
| --- | --- | --- |
| any | newest event of the card is this one | applied, exit 0 (a reported error is noted, not trusted) |
| error | no new event | refused by the database, exit 6, with the trigger's reason |
| ok | no new event | stop for review, exit 5 |
| any | read failed | UNCERTAIN, exit 5. Nothing is retried; repeating the command later reports `no change` if the event was recorded |

`void` follows the same rules for BATCH_VOIDED and journals `VOIDED`. `complete` runs only on a fresh INCOMPLETE assessment. Every present card must match the plan and its sealed salt and verifier, and no missing ID may exist anywhere else. It journals `IMPORT_STARTED`, then `IMPORTED`, `STOPPED` or `IMPORT_UNCERTAIN`, exactly like an import.

### Expected state after reconciliation

```text
batch    B0-1  purpose SYNTHETIC  state RECONCILED  planned_count 10
cards    10 × lifecycle PROVISIONED, status UNCLAIMED, no QA, not issued, no sessions
events   BATCH_IMPORTED, BATCH_RECONCILED (actor op-synthetic)
```

PROVISIONED cards resolve to the generic 404 and refuse login, exactly like unknown IDs. `issue-card` (slice 3C) makes a card ISSUED in the isolated database. The data layer then treats it as resolvable and eligible for login (`tests/worker/issuance.test.ts`), but no server serves that database. The Worker route `/t/{id}` still returns the generic 404 for every ID until slice 5.

## Artifacts (`<operator home>/batches/<batch>/`)

| File | Content | Sensitivity | Lifetime |
| --- | --- | --- | --- |
| `plan.json` | Format, `purpose: SYNTHETIC`, notice, batch, SKU, revision, sorted card IDs, manifest SHA-256, test URL base, scheme, pepper version | public | kept |
| `SYNTHETIC-<batch>-manufacturing-manifest.csv` | `purpose,batch_id,sku,hw_revision,card_id,nfc_url`. Every row says `SYNTHETIC`. The URL is `https://synthetic.vagalab.invalid/t/<ID>` (reserved TLD, never resolves) or, with `--url-base local`, `http://localhost:8787/t/<ID>`. Never `vagalab.vn`. | public | kept |
| `import-material.sealed.json` | Card ID, salt, verifier | private, sealed | deleted after RECONCILED |
| `activation-inserts.sealed.json` | Card ID, PIN | private, sealed | until `cleanup` |
| `journal.jsonl` | Append-only events (PLANNED … RECONCILED) | public | kept |

Sealed files use envelope `vagalab-sealed-v1`: AES-256-GCM with a random 96-bit IV. The AAD binds format, purpose, batch and kind. Any edit, a wrong key, a wrong batch or a wrong kind fails closed with one generic message. Every artifact is created with `wx` (never overwritten) and mode 0600. On Windows, the home directory's ACL applies instead.

PINs, salts, verifiers, keys and pepper never appear in terminal output, error messages, public files, Git, the website or the Worker bundle. Unexpected errors print only their type. `operator:inserts` is the only path to plaintext PINs. It writes a new file outside the repository and prints the path and count. Delete that file after use.

## Failure handling and recovery

| Situation | What to do |
| --- | --- |
| Exit 4 "no operator home / isolated database" | Run `npm run operator:init`. |
| Exit 4 migrations differ | Run `operator:init` again to apply new migrations. If that fails, `operator:reset -- --yes`, then `init`. Synthetic data is disposable. |
| Exit 6 on plan | The batch ID is taken, or IDs kept colliding. Choose a new `--batch` or let the tool pick one. |
| Exit 6 on import, "refused … nothing committed" | Read the reason (e.g. `card ID already exists`). The plan cannot succeed. Leave it, and plan a new batch. Never edit `plan.json`. |
| Exit 5 UNCERTAIN on import | Do not print and do not re-import. Run `operator:status`. If it shows COMMITTED, run `reconcile --after-review`. If a successful read shows ABSENT, `reconcile` records `ABSENT_CONFIRMED`, and `import --after-review` may be used after the cause is understood. |
| Exit 5 "database read failed" | The state is unknown, not absent. Fix access to `.wrangler/operator-state` (another process holding it, disk), then run `status` again. |
| Exit 5 INCOMPLETE / MISMATCH | Stop. Keep the artifacts. INCOMPLETE: `complete --after-review`, then `reconcile`, or void it. MISMATCH: void it (`IMPORT_MISMATCH`). See the [runbook](RUNBOOK.md#recovery). |
| Exit 3 purpose not SYNTHETIC | The database holds a batch this tooling must not touch. Investigate how it got there. |
| Damaged journal or sealed file | Exit 5. Review by hand. Never re-create a key: sealed files would become unreadable. |
| Exit 5 UNCERTAIN on a card event or void | Check with `operator:cards` or `status`, then repeat the same command: `no change` if it was recorded. |
| Exit 6 on a card event | Invalid transition or refused by the database; the message says why. Nothing was recorded. |

**Cleanup.** `operator:cleanup -- --batch B0-n --yes` removes one batch's local files. `operator:reset -- --yes` removes the whole isolated database, and `operator:reset -- --state .wrangler/dev-seed-state --yes` removes the seed. To discard everything synthetic, reset both states and delete `~/.vagalab-operator/synthetic/`. Database rows can never be deleted individually: the triggers keep cards, batches and events permanent.

## Development seed

`npm run operator:seed` creates `.wrangler/dev-seed-state` with one reconciled batch (default 3 cards, `B0-<n>` numbering shared with the operator home). It uses the preview's placeholder database ID, so `npm run preview:seed` (port 8788) serves it. The cards stay PROVISIONED, so `/t/<id>` answers 404 by design.

The seed's verifiers use the operator's synthetic pepper, not the preview's `PIN_PEPPER_V1` from `.dev.vars`, so seeded cards cannot sign in on `preview:seed`. The supported path for login and redirect testing is `npm run test:e2e:auth`. It creates its own operator home and D1 state in a temporary directory, issues cards there, and starts `wrangler dev` with a generated `.dev.vars` carrying that run's synthetic pepper. `npm run test:e2e:auth -- --isolated --serve` leaves the server running on http://localhost:8789 for manual checks and keeps the directory (`--serve` implies `--keep`) (its `fixture.json` holds the synthetic IDs and PINs; delete the directory when done). Never copy the operator pepper into the repository `.dev.vars` or into any staging or production secret.

## Known limitations

- The artifact key sits in the same operator home as the sealed files. That is adequate for synthetic data only. Production key custody, print handoff and real manufacturing files are out of scope.
- QA is an operator assertion: the tooling records the outcome but cannot check the physical unit. The per-unit checks in [HARDWARE](HARDWARE.md#release-each-unit) stay manual.
- `operator:inserts` refuses a VOID batch and leaves RETIRED cards out (since the 2026-12-15 review). It decides from the database it is pointed at (`--state`), so a state directory that is out of date with the batch would still show stale lifecycles. The sealed file itself stays on disk until `cleanup`, so anyone holding the home and its key can still decrypt it by other means. The production print handoff must keep custody of both.
- Since slice 5, an ISSUED card in `.wrangler/dev-seed-state` resolves on `preview:seed` (UNCLAIMED → 302 to `/manage` setup). Card commands accept that state, drills refuse it.
- The restore rehearsal depends on `wrangler d1 export` reading `<config dir>/.wrangler/state` (it has no `--persist-to`) and on its current statement layout. Re-run it after Wrangler upgrades.
- On Windows, file modes are advisory; the home directory's ACL is what protects it.
- `operator:staging-sql` output is a one-time copy. Card events recorded locally after the export do not reach staging, and there is no tool yet for staging-side operator events (decision S11 in [STAGING](STAGING.md#open-decisions)).
- The CLI was tested on Windows 10 with Node 24.11 and Wrangler 4.173.1. Linux and macOS have not been tested.
- Stopping a `wrangler dev` preview on Windows can leave `wrangler`/`workerd` running. Stop only your own process tree.
