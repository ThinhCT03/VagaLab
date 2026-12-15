# Staging plan · proposed, not created

Status on 2026-12-15:

- **Prepared for review only.** No Cloudflare resource exists, nothing has been deployed, and no remote migration has run.
- **What exists in the repository:**
  - `wrangler.staging.jsonc`, with placeholders;
  - `npm run staging:preflight`, an offline check;
  - `npm run staging:dry-run`, a Wrangler bundle check that never uploads.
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

`PIN_PEPPER_V1` must be the same value that derived the staging cards' verifiers (see "Synthetic cards" below), so it comes from the staging operator home rather than a fresh random file. The Worker fails closed with 503 on missing or malformed secrets (tested locally).

## First-time setup (operator, after approval)

1. **Prerequisites.**
   - Approve decisions S1–S7.
   - Workers Paid is active on the account. scrypt-v1 needs about 180 ms of CPU per check in Node, and Free allows 10 ms per invocation.
   - The `vagalab.vn` zone is active on the account, with no existing record for the staging hostname.
2. **Local build that works.** The build-folder ownership problem must be fixed by an administrator ([handoff 2026-12-14](handoff/2026-12-14.md#build-folders-owned-by-the-sandbox-account)), so that `npm run build` writes a fresh `./out`. The isolated build in `.build/site/out` is for tests. Do not point staging at it.
3. **Local checks** on the commit to deploy: `npm run typecheck`, `npm run lint`, `npm test`, `npm run db:verify`, `npm run build`, `npm run worker:check`, `npm run test:e2e`, `npm run test:e2e:auth`.
4. **Create the database:** `npx wrangler d1 create vagalab-staging`. Put the printed ID into `wrangler.staging.jsonc`, then commit that change for review.
5. **Run the offline checks:** `npm run staging:preflight` (must print "staging preflight passed") and `npm run staging:dry-run`.
6. **Migrate:**
   - `npx wrangler d1 migrations list DB --remote --config wrangler.staging.jsonc` must list 0001 and 0002 as unapplied.
   - `npx wrangler d1 migrations apply DB --remote --config wrangler.staging.jsonc`.
   - Then `npx wrangler d1 time-travel info vagalab-staging --config wrangler.staging.jsonc` and record the bookmark.
7. **Secrets:** `RATE_LIMIT_KEY` as above, and `PIN_PEPPER_V1` from the staging operator home. Then `npx wrangler secret list --config wrangler.staging.jsonc` shows both names, and never values.
8. **Deploy:** `npx wrangler deploy --config wrangler.staging.jsonc`. Record the version ID it prints.
9. **Run the smoke tests** below. Then load synthetic cards (decision S4) and run the device tests.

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

## Synthetic cards on staging (decision S4: not implemented)

The operator CLI is local-only by design: `runLocalWrangler` refuses `--remote`. So there is no reviewed path yet that loads cards into staging D1. Proposed path, which the owner needs to approve before it is built:

1. **A dedicated staging operator home and state.** Its own pepper is generated by `operator:init` and never used locally. This pepper becomes staging's `PIN_PEPPER_V1`.
2. **Locally:** issue a small synthetic batch (for example 5 cards), then QA and `issue-card` for the cards to test. All steps run on the isolated local D1, as today.
3. **A new command, for example `operator:staging-sql`, that writes a reviewed SQL file** outside the repository:
   - The file replays the same statements the tooling ran: import, `BATCH_IMPORTED`, `BATCH_RECONCILED`, `QA_PASSED`, `CARD_ISSUED`.
   - The 0002 triggers on staging enforce the same lifecycle.
   - The file contains verifiers and salts, never PINs.
   - It must refuse non-SYNTHETIC or void batches and any production URL base.
4. The operator applies it with `npx wrangler d1 execute DB --remote --config wrangler.staging.jsonc --file <file>`, then runs the read-only `wrangler d1 execute … --command "SELECT card_id, lifecycle, status FROM cards"` to reconcile.
5. **Inserts:** `operator:inserts` from the staging home gives the test PINs, and only for cards that are not retired, in non-void batches (since the 2026-12-15 review).

Until then, staging can run the smoke tests only. An interim alternative for a first tag test is to serve the local synthetic preview over a temporary HTTPS tunnel. That needs `APP_ORIGIN` set to the tunnel origin, which `scripts/e2e-auth.mjs --serve` does not yet support, and it exposes a local process publicly. Decide before using it.

## NFC tag and QR for staging

- **URL:** `https://staging.vagalab.vn/t/<ID>`, where `<ID>` is the six-character card ID in canonical uppercase. It is 36 characters. As an NDEF URI record with the `https://` prefix code, the payload is 28 bytes, which fits comfortably in an NTAG213 (144 bytes of user memory).
- **Writing the tag:** write it with a phone NFC writer app and **leave it unlocked** so it can be rewritten. Never set permanent write protection on a staging tag. Label it "STAGING · synthetic".
- **QR code:** the same URL, ECC level M or higher, printed with a quiet zone. Scan with the stock camera on iOS and Android.
- **Synthetic manifests:** these use `https://synthetic.vagalab.invalid` or `http://localhost:8787` by design. A staging URL base would be part of decision S4. Until then, the staging URL is typed into the writer app by hand.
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
| S4 | How synthetic cards reach staging D1 | The `operator:staging-sql` proposal above, or the tunnel interim |
| S5 | Logs | `wrangler tail` on demand only (the Worker logs fixed labels). Workers Logs and Logpush are not configured; decide retention before enabling. |
| S6 | Who holds the API token and staging secrets | One named operator. The token is scoped and expires. |
| S7 | Buy Workers Paid | Required for login (CPU). |
| S8 | Staging data reset policy | Never delete rows (triggers keep cards permanent). Reset by creating a new database if ever needed. |
| S9 | Test devices | At least one iPhone (XS or later) and one Android phone, with Safari, Chrome and the Zalo, Facebook and TikTok in-app browsers |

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

The preflight and the dry run only prove that the configuration is consistent and that the bundle builds (53.00 KiB, gzip 14.07 KiB).
