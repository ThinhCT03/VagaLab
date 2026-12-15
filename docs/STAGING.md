# Staging plan · proposed, not created

Status on 2026-12-15:

- **Prepared for review only.** No Cloudflare resource exists, nothing has been deployed, and no remote migration has run.
- **What exists in the repository:**
  - `wrangler.staging.jsonc`, with placeholders;
  - `npm run staging:preflight`, an offline check;
  - `npm run staging:dry-run` and `npm run staging:dry-run:isolated`, Wrangler bundle checks that never upload;
  - `npm run operator:staging-sql`, which prepares synthetic cards for staging as a SQL file and proves it on a fresh local D1 (added 2026-12-15, after review of the S4 proposal).
- **Who signs off:** the owner reviews the open decisions at the end, then an operator runs the steps below by hand. No test script or CI job may run them.

## Goal and boundaries

Staging exists to test, before any customer card exists:

- the slices 4–5 Worker on real Cloudflare;
- HTTPS cookies;
- the real `CF-Connecting-IP`;
- scrypt-v1 cost under load;
- remote D1;
- a rewritable NFC tag and a QR code on real phones.

It holds synthetic cards only, never customer data or production cards. Everything public on it says nothing about prices or orders beyond what the static site already shows.

## Separation from production

| Concern | Staging | Production (not defined yet) |
| --- | --- | --- |
| Wrangler config | `wrangler.staging.jsonc`, always passed with `--config`. `wrangler.jsonc` stays local-only, so a bare `wrangler deploy` never reaches staging. | A future, separate reviewed file. Nothing in the repository can deploy production today. |
| Worker name | `vagalab-staging` | `vagalab` (proposed) |
| Hostname | `staging.vagalab.vn` (proposed, decision S1) | `vagalab.vn` |
| D1 | `vagalab-staging`, its own database ID | Its own database. Never shared, never copied from staging. |
| Secrets | Generated for staging only | Generated separately. Never equal to staging, local or test values. |
| Cards | Synthetic batches only, with staging-only PINs | Real batches after the release checks in [ROADMAP](ROADMAP.md) |
| workers.dev / preview URLs | Off: one origin, so the exact-Origin check stays meaningful | Off |

The preflight refuses:

- a non-staging Worker name;
- the production hostname;
- workers.dev or preview URLs;
- a mismatch between `APP_ORIGIN` and the custom domain;
- a local placeholder D1 ID;
- secret-like names in `vars`;
- migrations that differ from `migrations.lock.json`;
- a stale static export.

It also checks that `wrangler.jsonc` still has no routes or environments.

Proposed account layout (decision S2): one Cloudflare account for staging and later production. Workers Paid is billed per account and the `vagalab.vn` zone lives there. API tokens are separate per purpose. A separate account isolates better but needs its own Paid plan and zone or subdomain delegation.

## Architecture

```
phone / browser ──HTTPS──> staging.vagalab.vn  (Workers custom domain, automatic certificate)
                               │
                               ├─ /api/*, /t/*  → Worker vagalab-staging (worker/index.ts) → D1 vagalab-staging (binding DB)
                               ├─ everything else → static assets from ./out (same build as local)
                               └─ cron 17 * * * * → purge expired sessions and limiter buckets
```

This is the same code and settings as the locally verified Worker: entry point, compatibility date `2026-12-01`, `nodejs_compat`, Worker-first routes `/api/*` and `/t/*`, 404 page and trailing-slash handling. Only the name, route, `APP_ORIGIN`, D1 binding target and secrets differ.

## Account values (placeholders)

| Value | Where it goes | Notes |
| --- | --- | --- |
| Cloudflare account ID | `CLOUDFLARE_ACCOUNT_ID` in the operator's shell only | Not committed |
| API token | `CLOUDFLARE_API_TOKEN` in the operator's shell only | Least privilege for this account: Workers Scripts edit, D1 edit, Workers Routes / custom domains for the `vagalab.vn` zone. Expire it after the test period. |
| D1 database ID | `REPLACE_WITH_STAGING_D1_DATABASE_ID` in `wrangler.staging.jsonc` | Printed by `wrangler d1 create`. Not secret, but account-specific. |
| Hostname | `routes[0].pattern` and `vars.APP_ORIGIN` | Proposed `staging.vagalab.vn`; both must change together (the preflight checks this). |

## Variables and secrets (names only)

| Name | Kind | Value rule |
| --- | --- | --- |
| `APP_ORIGIN` | Plain var in `wrangler.staging.jsonc` | `https://<staging host>`, no path or port |
| `PIN_PEPPER_V1` | Worker secret | 32 random bytes as 64 hex characters, generated for staging only. Changing it invalidates every PIN verifier in staging D1. |
| `RATE_LIMIT_KEY` | Worker secret | 32 random bytes as hex, staging only. Rotating it only resets limiter buckets. |
| `NEXT_PUBLIC_ZALO_URL`, `NEXT_PUBLIC_MESSENGER_URL` | Build-time, public | Leave unset for staging unless verified links are wanted; unset channels are hidden. |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Operator shell only | Never in files, logs or chat |

Set secrets from a file or pipe, never as a command-line argument and never echoed:

```sh
# Operator machine. <staging secrets dir> is outside the repository and not synced.
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" > "<staging secrets dir>/rate-limit-key.hex"
npx wrangler secret put RATE_LIMIT_KEY --config wrangler.staging.jsonc < "<staging secrets dir>/rate-limit-key.hex"
```

`PIN_PEPPER_V1` must be the value that derived the staging cards' verifiers, so it comes from the staging operator home. See "Staging pepper handoff" below. The Worker fails closed with 503 on missing or malformed secrets (tested locally).

## First-time setup (operator, after approval)

1. **Prerequisites.**
   - Approve decisions S1–S7.
   - Workers Paid is active on the account. scrypt-v1 needs about 180 ms of CPU per check in Node, and Free allows 10 ms per invocation.
   - The `vagalab.vn` zone is active on the account, with no existing record for the staging hostname.
2. **Local build that works.** The build-folder ownership problem must be fixed by an administrator ([handoff 2026-12-14](handoff/2026-12-14.md#build-folders-owned-by-the-sandbox-account)), so that `npm run build` writes a fresh `./out`. Until then the isolated build may be used for the dry run only (see "Isolated build" below and decision S10).
3. **Local checks** on the commit to deploy: `npm run typecheck`, `npm run lint`, `npm test`, `npm run db:verify`, `npm run build`, `npm run worker:check`, `npm run test:e2e`, `npm run test:e2e:auth`.
4. **Create the database:** `npx wrangler d1 create vagalab-staging`. Put the printed ID into `wrangler.staging.jsonc`, then commit that change for review.
5. **Run the offline checks:** `npm run staging:preflight` (must print "staging preflight passed") and `npm run staging:dry-run`.
6. **Migrate:**
   - `npx wrangler d1 migrations list DB --remote --config wrangler.staging.jsonc` must list 0001 and 0002 as unapplied.
   - `npx wrangler d1 migrations apply DB --remote --config wrangler.staging.jsonc`.
   - Then `npx wrangler d1 time-travel info vagalab-staging --config wrangler.staging.jsonc` and record the bookmark.
7. **Secrets:** `RATE_LIMIT_KEY` as above, and `PIN_PEPPER_V1` from the staging operator home (see "Staging pepper handoff"). Then `npx wrangler secret list --config wrangler.staging.jsonc` shows both names, and never values.
8. **Deploy:** `npx wrangler deploy --config wrangler.staging.jsonc`. Record the version ID it prints.
9. **Run the smoke tests** below. Then load synthetic cards (see "Synthetic cards on staging") and run the device tests.

## Later deployments

1. Run the checks in step 3 on the commit to deploy.
2. If `migrations.lock.json` gained an entry, take a Time Travel bookmark, list the pending migrations and apply them **before** deploying code that needs them. Migrations are forward-only, and 0002's triggers make some data permanent by design.
3. Run `npm run staging:preflight`, then deploy.
4. Smoke-test, and record the version ID and bookmark in the day's handoff.

## Smoke tests (no card credentials needed)

Run these from a shell against `https://<staging host>` and record each status and header:

| Request | Expect |
| --- | --- |
| `GET /api/health` | 200 `{"status":"ok"}`, no-store. This proves the secrets are well-formed and the migrated schema is reachable; 503 means a binding, secret or the migrations are missing. |
| `GET /`, `/docs`, `/b2b`, `/privacy`, `/manage` | 200 HTML from assets; `/docs/` redirects to `/docs` |
| `GET /nope` | 404 page |
| `GET /api/nope` | 404 JSON `NOT_FOUND` |
| `GET /t/AAAAAA` (unknown) and `GET /t/%%%` | Same generic 404 page, `private, no-store`, no `Set-Cookie` |
| `HEAD /t/AAAAAA` | Same status and headers, no body |
| `POST /api/auth/verify-pin` without `Origin` | 403 `ORIGIN_REJECTED` |
| Same with `Origin: https://<staging host>` and an unknown valid ID with any PIN | 401 `INVALID_CREDENTIALS`. The 6th try within 15 minutes for that ID is 429 with `Retry-After` (this spends a real limiter bucket). |
| `GET /api/auth/session` without cookie | 401 `SESSION_REQUIRED` |
| `npx wrangler tail --config wrangler.staging.jsonc` during the above | Only fixed labels; no PIN, token, cookie or SQL text |

After synthetic cards exist, add the owner flow from the [handoff](handoff/2026-12-15.md#reproduce-the-synthetic-flow) by hand on two phones:

1. Setup redirect, sign-in, consent and save.
2. `/t` 302 to the destination.
3. Edit the destination.
4. A conflict from a second phone.
5. Wipe, after which the old session gets 401.
6. Change PIN.

Also check that the cookie is `__Host-vagalab_session`, Secure and HttpOnly, in each browser.

## Synthetic cards on staging

Review of the earlier S4 proposal. It is implemented with these changes:

- There is no separate export of PINs.
- The file replays the batch's whole event history, not just QA and issue.
- The tool proves the file locally before anyone can apply it.
- A home, its state and its URL base are bound together, so local and staging data cannot mix.

Everything below runs on the operator's machine. Nothing contacts Cloudflare until the operator runs the remote steps by hand.

### Pieces

| Piece | What it is | Guard |
| --- | --- | --- |
| Staging operator home | A new directory outside the repository, made by `operator:init --target staging`. Its marker says `target: staging`, and its `keys/pepper-v1.hex` is the staging `PIN_PEPPER_V1`. | Needs an explicit `VAGALAB_OPERATOR_HOME`. A local home never becomes a staging home, or the reverse (exit 3). |
| Staging state | `.wrangler/staging-operator-state` (gitignored), role `staging`, placeholder ID `…0004`, local only | Plans and imports are refused when home and state targets differ (exit 3). |
| Staging URL base | `https://staging.vagalab.vn`, equal to `APP_ORIGIN` in `wrangler.staging.jsonc` (tested). Batches of a staging home always use it, and no other home may. | `--url-base local` or `invalid` with a staging home, `staging` with a local home, and any production URL are refused (exit 2). A plan edited afterwards is refused by `staging-sql`. |
| `operator:staging-sql` | Renders one batch as a SQL file outside the repository (mode 0600, never overwrites), then rehearses it on a fresh local D1 | See the checks below |

### What `operator:staging-sql` checks before writing anything

| Check | Refusal |
| --- | --- |
| Home is a staging home; state is a staging state (not the operator, dev-seed, preview or E2E database) | exit 3 |
| Batch exists in the staging state | exit 4 |
| Purpose SYNTHETIC; not VOID; no RETIRED card; at most 20 cards | exit 3 |
| Batch RECONCILED with every planned card (an incomplete or uncertain import, or a batch not yet reconciled, is refused) | exit 5 |
| Exactly one BATCH_IMPORTED then one BATCH_RECONCILED before any card event; only QA, issue, quarantine, suspend and unsuspend card events | exit 5 or 3 |
| No owner data on any card (unclaimed, no mode, no destination, count 0) | exit 5 |
| Local plan matches the database (cards, manifest hash, scheme, pepper version) and uses the staging URL base | exit 5 or 3 |
| Every card's verifier derives from its sealed insert's PIN with this home's pepper, so the cards sign in on a Worker with the same pepper | exit 5 |
| Output file outside the repository, not existing, in a folder that exists | exit 3, 6 or 2 |

Then it runs a **local rehearsal**. The output path stays empty until the rehearsal has passed:

1. It writes the SQL to `UNVERIFIED-do-not-apply.sql` in a new private folder `.vagalab-staging-sql-unverified-*` beside the output path (mode 0600, never overwriting).
2. It creates a new temporary state under the OS temp folder and applies every migration with `wrangler d1 migrations apply --local`.
3. It runs `wrangler d1 execute DB --local --file <unverified copy>`, the same command as the remote step, but local.
4. It compares the batch, every card (lifecycle, status, QA, suspension, issue state, epoch, revision, scheme, verifier, salt) and the event sequence, and checks every credential against the PINs again.
5. It applies the file a second time, which must be refused, then compares again.
6. It deletes the temporary state, unless `--keep` is given.
7. Only if every step passed, the copy is unchanged and the temporary state was removed, it **publishes** the exact rehearsed bytes to the output path with a hard link. A hard link is atomic and fails if the path already exists, so an existing file is never replaced. The private folder is then removed.

Until the `local rehearsal … PASSED` line, the output says `no file is usable yet` and names no file. Each failure publishes nothing and exits with a reason:

| Failure | Exit | Output path |
| --- | --- | --- |
| The rehearsal database cannot be prepared (for example, migrations fail) | 5 | not written |
| The rehearsal reports differences, or the fresh database refuses the file | 5 | not written |
| The rehearsal throws (Wrangler or the database fails midway); unexpected errors are shown by type only | 5 | not written |
| The rehearsal passed but its temporary database could not be removed (the path is printed, delete it by hand) | 5 | not written |
| The unverified copy changed during the rehearsal | 5 | not written |
| A file appeared at the output path meanwhile | 6 | left untouched |
| The output folder cannot hold hard links (FAT or exFAT drives) | 5 | not written; use an NTFS folder |
| The private folder could not be removed after publishing | 5 | published and verified; the leftover path is printed: delete it by hand |

In every failure case except the last, rerunning the same command is safe. A process killed during the rehearsal can leave a `.vagalab-staging-sql-unverified-*` folder: delete it and never apply anything in it.

### What the file contains

The file has two parts:

- **A header of comments:** format, batch, counts, a one-way pepper fingerprint and the body's SHA-256.
- **One INSERT per line:**
  - the hardware revision, only if it is missing;
  - the batch row;
  - every card, as PROVISIONED with its verifier and salt;
  - every operator event of the batch, in the original order (`BATCH_IMPORTED`, `BATCH_RECONCILED`, `QA_PASSED`, `CARD_ISSUED`, …).

The staging D1's 0002 triggers apply those events exactly as they did locally.

Properties:

- **No PIN, no pepper and no URL.** Tests check this. **Verifiers and salts are in it, so it is sensitive:** keep it outside the repository and any synced folder, apply it once, then delete it. The terminal output never shows verifiers, salts, PINs or the pepper.
- **Plain INSERTs only.** A second apply fails on the batch row and changes nothing. Tested on local D1 and on SQLite.
- **Every prefix is consistent.** Tested on SQLite for every statement of a 3-card file: if an apply stops after any statement, a card is ISSUED only if its `CARD_ISSUED` line ran, and nothing is issued before `BATCH_IMPORTED`. So if a remote apply turns out not to be all-or-nothing, an interruption should leave fewer usable cards than intended, not wrong ones. This is a property of the file and the 0002 triggers, checked on SQLite; it has not been observed on remote D1.

### Preparation (tested locally on 2026-12-15, synthetic only)

These are Git Bash commands; in PowerShell, set the variable with `$env:VAGALAB_OPERATOR_HOME = "..."`.

```sh
export VAGALAB_OPERATOR_HOME="<staging home, outside the repository and any synced folder>"
npm run operator:init -- --target staging          # new staging home + .wrangler/staging-operator-state
npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 5 --state .wrangler/staging-operator-state
# QA and issue the cards to test (the same commands and runbook as locally):
npm run operator:qa -- --batch B0-1 --card <ID,ID> --result pass --state .wrangler/staging-operator-state
npm run operator:issue-card -- --batch B0-1 --card <ID,ID> --state .wrangler/staging-operator-state
npm run operator:staging-sql -- --batch B0-1 --out "<outside the repository>/B0-1.staging.sql" --state .wrangler/staging-operator-state
```

The last command must end with `local rehearsal … PASSED`. Note three values it prints:

- the body SHA-256;
- the card counts per lifecycle;
- the pepper fingerprint.

Test PINs for the people who will tap the cards come from `operator:inserts` with the same home and `--state`. They go to each tester privately, never in a chat channel or ticket.

After export, treat the batch as frozen locally. Later local events, such as suspending a card, do **not** reach staging, and there is no tool yet for staging-side operator events (decision S11).

### Staging pepper handoff (remote step untested)

- **Where it lives.** The pepper exists in exactly one place before the handoff: `<staging home>/keys/pepper-v1.hex` (64 hex characters plus a newline, mode 0600).
- **The handoff.** The operator who holds the staging home runs this on the same machine. Only the file's path is on the command line; the value goes through standard input as the file's exact bytes:

  ```sh
  # Git Bash
  npx wrangler secret put PIN_PEPPER_V1 --config wrangler.staging.jsonc < "$VAGALAB_OPERATOR_HOME/keys/pepper-v1.hex"
  ```
  ```powershell
  # PowerShell: let cmd do the redirection, so PowerShell never re-encodes the value
  cmd /c "npx wrangler secret put PIN_PEPPER_V1 --config wrangler.staging.jsonc < `"$env:VAGALAB_OPERATOR_HOME\keys\pepper-v1.hex`""
  ```
- **What reaches Wrangler.** This was tested locally on 2026-12-15 with a synthetic 64-hex value and a capture program in place of Wrangler, run through the same `npx` shims. Nothing contacted Cloudflare.

  | Form | Bytes delivered (file: 65 bytes, hex + `\n`) |
  | --- | --- |
  | Git Bash `<` | identical, 65 bytes |
  | PowerShell `cmd /c "… < file"` (above) | identical, 65 bytes |
  | Windows PowerShell 5.1 `Get-Content -Raw … \| npx …` (the form proposed earlier) | 67 bytes: the value, then `\n\r\n`, because PowerShell appends a CRLF. No BOM, no UTF-16, and the 64 characters themselves were unchanged. |
  | PowerShell 7 (`pwsh`) | **untested**; it is not installed here |

  Two further layers make trailing whitespace harmless. Neither is checked against Cloudflare:

  - Wrangler reads stdin to the end and applies `trimEnd()` before storing the secret. This comes from its public source on the `main` branch, not from the installed 4.173.1, which the workspace rules do not allow me to read.
  - The Worker's `decodeHexSecret` trims and lowercases. Unit tests show that the redirected, the PowerShell-piped and a BOM-prefixed value all decode to the same pepper, and that a truncated, split, quoted or UTF-16 value fails closed with 503. A BOM is the one case that depends on this second layer, because `trimEnd` keeps a leading BOM.

  The pipe form would therefore most likely work too. The `cmd /c` form is documented because it removes the question.
- **What never happens with it:** it is never a command-line argument, an environment variable, an echo, a chat message, a ticket or a screenshot. It is never copied into `.dev.vars` or the repository, and never reused for production. Cloudflare never shows a secret's value again.
- **Checking the match.** The only end-to-end check is a staging sign-in with one test card. If `/api/health` is 200 but a correct PIN gets 401, put the secret again from the same file. The pepper fingerprint ties a SQL file to its home; it cannot be compared with the Worker's secret.
- **Losing or rotating the pepper.** If the staging home is lost, or the pepper is rotated, every staging card stops signing in. Cards in D1 are permanent by design. Recovery is a new staging home and a new batch: new card IDs, and the new pepper put as above.

### Applying to staging (remote, untested, operator only, after S1–S9)

1. Run `npm run staging:preflight` until it passes. The D1 database must exist and be migrated (first-time setup, steps 4–6), and `PIN_PEPPER_V1` must be put from the same staging home.
2. Take a Time Travel bookmark: `npx wrangler d1 time-travel info vagalab-staging --config wrangler.staging.jsonc`.
3. Check that the file's header shows the expected batch, body SHA-256 and pepper fingerprint. Then apply it once:

   ```sh
   npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --file "<file>"
   ```
4. Verify read-only, never selecting `pin_hash` or `pin_salt`, and compare with the counts the tool printed:

   ```sh
   npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --command "SELECT state, planned_count FROM batches WHERE batch_id = 'B0-1'"
   npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --command "SELECT lifecycle, count(*) AS n FROM cards WHERE batch_id = 'B0-1' GROUP BY lifecycle"
   ```
5. Delete the SQL file, then sign in with one test card to prove the pepper matches.

**If the apply was interrupted or its outcome is unclear** (Wrangler crashed, the network dropped, or it reported an error), do not apply the file again and do not assume all or nothing happened. Remote D1's behaviour for a `--file` that fails or is cut off midway is **not verified**. Instead:

1. Wait until no Wrangler process for this apply is still running.
2. Run the step 4 queries and this read-only event count:

   ```sh
   npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --command "SELECT kind, count(*) AS n FROM operator_events WHERE batch_id = 'B0-1' OR card_id IN (SELECT card_id FROM cards WHERE batch_id = 'B0-1') GROUP BY kind"
   ```
3. Decide only from queries that succeeded:

| What the queries show | Meaning | Next step |
| --- | --- | --- |
| A query fails or times out | Unknown, not absent | Stop and retry the **queries** later; never the apply |
| Batch, lifecycle counts and event counts all match what `staging-sql` printed | Complete | Continue with step 5 |
| No batch row and no events for the batch | Nothing of the batch is visible | Record it in the handoff. Applying the same file once more is the owner's decision, made by hand; there is no automatic retry. |
| A batch row with fewer cards or events than printed | Partly applied | Record it in the handoff and leave it; the cards stay inert or partly issued. Prepare a new batch locally for what is missing. A rerun of the same file is refused by the batch row, and must not be forced. |
| Anything else (more rows, other batches changed) | Unexpected | Stop. Keep the Time Travel bookmark from step 2 and review before anything else. |

Restoring the bookmark from step 2 is the only way back. It also rolls back anything else written to staging since then, so it is the owner's decision too.

What the local tests show, and what they do not:

- Locally, a file that fails at a middle statement left **no** partial change. That was a throwaway local D1 with Wrangler 4.173.1, a failing `CREATE`/`INSERT` file and a control, probed on 2026-12-15. This says nothing about remote D1, a network cut, or a cancelled command.
- A second apply of a complete file is refused, on local D1 and on SQLite.
- Consistent prefixes are tested on SQLite.

### Tested locally vs untested remote

| Step | Status |
| --- | --- |
| `operator:init --target staging`, issue, QA, issue-card into the staging state | Tested (real local D1, `tests/unit/operator/cli-staging-node.test.ts`) |
| `operator:staging-sql`: checks, file, local rehearsal, refused second apply, no PIN or pepper in file or output, repository databases untouched | Tested (real local D1, plus `tests/unit/operator/staging.test.ts` on SQLite) |
| Refusals: wrong purpose, VOID, RETIRED, incomplete and uncertain import, missing batch, wrong pepper, local home, non-staging or protected state, `--remote`, file inside the repository or existing, local/invalid/production URL bases, edited plan | Tested (`staging.test.ts`) |
| Interrupted apply (every prefix of the file) | Tested on SQLite only |
| Output published only after a passed rehearsal; nothing usable after a rehearsal that reports problems, throws, cannot be prepared or cannot be cleaned up, or whose copy changed; an existing or newly appeared output file left untouched | Tested (`staging.test.ts` on SQLite) |
| Bytes delivered on stdin by Git Bash `<`, PowerShell `cmd /c … <` and the Windows PowerShell 5.1 pipe | Tested locally with a capture program; see the pepper handoff |
| Worker decoding of those byte forms | Tested (`tests/unit/pin-verifier.test.ts`) |
| A file failing midway on local D1 leaves no partial change | Probed once by hand on local D1 (not a repository test) |
| `wrangler secret put` itself (its trimming, storage); PowerShell 7 | **Untested** (trimming read from Wrangler's public source only) |
| `wrangler d1 execute --remote --file`, its behaviour when it fails or is cut off, remote read-only checks, a staging sign-in | **Untested** (nothing remote exists) |

## Isolated build and the staging dry run

`npm run build:isolated` followed by `npm run staging:dry-run:isolated` copies `wrangler.staging.jsonc` to `.build/wrangler.staging.jsonc`, changing only paths: the entry, the assets folder `.build/site/out` and the migrations. It then runs `wrangler deploy --dry-run` with Cloudflare credentials removed from its environment. `npm run staging:preflight -- --assets .build/site/out` checks that export's freshness.

Review on 2026-12-15:

- **It is safe for a dry run.** Nothing is uploaded and no credential is available to the child process. Machine permissions and existing folders are unchanged: the script writes only `.build/wrangler.staging.jsonc` and `.wrangler/staging-dry-run-isolated/`.
- **The Worker code is identical.** The bundle from the isolated config is 53.09 KiB against 53.00 KiB from the normal one. With esbuild's path comments removed, the two bundles are byte-identical; the comments read `// ../worker/…` instead of `// worker/…`.
- **The isolated export has been exercised.** It passed the full local browser suites (180 + 8 + 19 tests).
- **Differences that matter for a real deploy:**
  - The mirror does not copy `.env*` files, so `NEXT_PUBLIC_*` values set only in such a file would be missing. None exist today.
  - The mirror builds through directory junctions to live sources.
  - It is a local workaround, not a reviewed deployment path.

  Decision S10: deploy from a normal `npm run build`, either on this machine after the permission fix or from a clean checkout elsewhere.

## NFC tag and QR for staging

- **URL:** `https://staging.vagalab.vn/t/<ID>`, where `<ID>` is the six-character card ID in canonical uppercase. It is 36 characters. As an NDEF URI record with the `https://` prefix code, the payload is 28 bytes, which fits comfortably in an NTAG213 (144 bytes of user memory).
- **Writing the tag:** write it with a phone NFC writer app and **leave it unlocked** so it can be rewritten. Never set permanent write protection on a staging tag. Label it "STAGING · synthetic".
- **QR code:** the same URL, ECC level M or higher, printed with a quiet zone. Scan with the stock camera on iOS and Android.
- **Synthetic manifests:** batches of a staging home list `https://staging.vagalab.vn/t/<ID>` per card in their public manufacturing CSV, so the writer app gets the exact URL. Local batches keep `https://synthetic.vagalab.invalid` or `http://localhost:8787`.
- **Production cards:** these will carry `https://vagalab.vn/t/<ID>`, which must never point at staging.

## Rollback

- **Worker code.** `npx wrangler rollback --config wrangler.staging.jsonc [<version-id>] -m "<reason>"` redeploys an earlier version at 100%. You can roll back to any of the 100 most recent versions. Rollback does not change D1, secrets or other resources, so only roll back to a version that works with the current schema.
- **D1.** There is no down-migration.
  - Time Travel is always on, with 30 days of history on Paid and 7 on Free.
  - Restore with `npx wrangler d1 time-travel restore vagalab-staging --bookmark=<bookmark> --config wrangler.staging.jsonc`. It overwrites the database in place, cancels in-flight queries and prints a bookmark that undoes the restore.
  - Restoring ends sessions and may resurrect wiped synthetic content from before the bookmark. That is acceptable on staging only.
- **Secrets.** Rotating `RATE_LIMIT_KEY` is harmless. Changing `PIN_PEPPER_V1` makes every staging PIN fail until cards are re-provisioned.
- **Disable fast.** Removing the custom domain takes staging offline without touching data. A redeploy brings it back.

## Costs and limits

Read from the official Cloudflare pages on 2026-12-15. Their last-modified dates are given. Re-check before buying.

| Item | Free | Paid | Source |
| --- | --- | --- | --- |
| Workers price | $0 | Minimum $5/month per account | [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) (2026-12-08) |
| Requests | 100,000/day | 10 million/month included, then $0.30 per million | same |
| CPU | 10 ms per invocation | 30 million CPU-ms/month included, then $0.02 per million CPU-ms. Default limit 30 s per request (max 5 min). | same; [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) (2026-11-25) |
| Memory | 128 MB per isolate | 128 MB | Workers limits |
| Static asset requests | Free and unlimited (Worker-first paths are billed as Worker requests) | same | [Static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) (2026-11-12) |
| D1 reads | 5 million rows/day | 25 billion rows/month, then $0.001 per million | [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) (2026-10-30) |
| D1 writes | 100,000 rows/day | 50 million rows/month, then $1.00 per million | same |
| D1 storage | 5 GB total, 500 MB per database | 5 GB included, then $0.75/GB-month, 10 GB per database | same; [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) (2026-11-30) |
| D1 Time Travel | 7 days | 30 days, no extra cost | [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) (2026-12-08) |
| Custom domain certificate | Automatic | Automatic | [Custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) (2026-11-12) |

**Estimate for staging.** The usage will be tiny: a few hundred requests a day, tens of logins and a few dozen cards. Everything fits inside the Paid inclusions. At about 180 ms of CPU per PIN check (measured in Node, not yet on Workers), 30 million CPU-ms is roughly 160,000 PIN checks a month. The expected recurring cost is therefore **USD 5/month plus tax**, shared with production if both live in one account.

**Not included in that estimate:**

- the `vagalab.vn` domain registration;
- any Cloudflare Access or Zero Trust plan (decision S3);
- log retention products (decision S5).

**Free is not workable.** Login would exceed the 10 ms CPU limit. On Free, once the daily D1 limits are hit, queries fail until the next day.

## Open decisions

| ID | Decision | Proposal |
| --- | --- | --- |
| S1 | Final staging hostname | `staging.vagalab.vn` (custom domain; zone must be on the account). Alternatives: a different subdomain, or workers.dev, which would require turning `workers_dev` on and setting `APP_ORIGIN` to that URL. |
| S2 | Same account as production or separate | Same account, separate API tokens |
| S3 | Hide staging from search and strangers | At least a Transform Rule adding `X-Robots-Tag: noindex` on the staging hostname. Cloudflare Access would also protect it, but phones opening `/t` would need to sign in first, which distorts the tap test. |
| S4 | How synthetic cards reach staging D1 | `operator:staging-sql` (implemented and tested locally). The owner still approves the remote apply step and who runs it. |
| S5 | Logs | `wrangler tail` on demand only (the Worker logs fixed labels). Workers Logs and Logpush are not configured; decide retention before enabling. |
| S6 | Who holds the API token and staging secrets | One named operator. The token is scoped and expires. |
| S7 | Buy Workers Paid | Required for login (CPU). |
| S8 | Staging data reset policy | Never delete rows (triggers keep cards permanent). Reset by creating a new database if ever needed. |
| S9 | Test devices | At least one iPhone (XS or later) and one Android phone, with Safari, Chrome and the Zalo, Facebook and TikTok in-app browsers |
| S10 | Which build is deployed | A normal `npm run build`, on this machine after the permission fix or from a clean checkout. The isolated export is for dry runs only. |
| S11 | Operator events for cards already on staging (suspend, retire) | None yet. Proposed: the same file approach for single events, after the first staging test. Until then, staging cards are managed by issuing new batches. |
| S12 | Custody of the staging home and SQL files | One operator machine, outside synced folders. The SQL file is deleted after apply. The home is backed up only if staging cards must survive its loss. |

## Not verified

None of the following has been tried, because nothing has been created:

- deployment and the custom domain;
- remote migrations;
- Time Travel restore;
- `wrangler rollback`;
- real `CF-Connecting-IP`;
- HTTPS cookies on real browsers;
- scrypt-v1 CPU and memory on Workers under concurrent logins;
- remote D1 concurrency.

Also untested:

- applying staging SQL remotely, and what remote D1 does with a file that fails or is cut off midway;
- `wrangler secret put` itself; only the bytes delivered to it were tested locally;
- PowerShell 7;
- a staging sign-in with a synthetic card.

The preflight and the dry runs only prove that the configuration is consistent and that the bundle builds (53.00 KiB, gzip 14.07 KiB; 53.09 KiB through the isolated config, from path comments only).
