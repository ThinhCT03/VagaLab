# Architecture decisions · Rev 1.1

Implementation baseline proposed on 2026-12-13. No infrastructure has been created. Keep one npm project, one origin and one Worker deployment per environment.

## Routing and build

```text
Phone / browser → vagalab.vn
  /, /docs, /privacy, /b2b, /manage → Workers Static Assets → Next export in out/
  /t/*, /api/*                     → Worker (worker/index.ts) → D1 binding DB
  all other missing paths          → branded 404
Operator → local provisioning utility → reviewed batch import into the chosen D1
```

- Use the patched [Next.js 16 Active LTS line](https://nextjs.org/support-policy), React 19, strict TypeScript, Tailwind 4, shadcn/ui and Lucide. Use a supported Node LTS compatible with the selected tooling, pin versions and commit package-lock.json. Use ESLint CLI. The earlier Next 15 baseline has limited remaining maintenance.
- Set [Next static export](https://nextjs.org/docs/app/guides/static-exports) to `output: 'export'`. Build server components at build time. Read URL parameters on the client after hydration or behind Suspense. Use local optimized images with explicit dimensions. No runtime Next cookies, ISR, API handlers, server actions, image optimizer or dynamic tag pages.
- Use [Workers Static Assets routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). Configure Wrangler with `main` pointing to `worker/index.ts`, `assets.directory` set to `./out`, `assets.run_worker_first` set to `["/api/*", "/t/*"]` and DB bound to the environment's D1. Pin a tested compatibility date and enable Node compatibility as required for crypto. No SPA fallback. Serve a proper 404 on missing assets. Verify direct navigation, refresh and trailing slashes in preview.
- Dynamic HTML comes from escaped Worker templates with minimal shared CSS. Use same-origin relative URLs and standard anchors for Worker routes. Do not prefetch tap links. Apply dynamic headers in Worker code and static headers in the asset pipeline.
- No parallel Vercel application. [Vercel Hobby](https://vercel.com/pricing) is limited to personal non-commercial use. Reassess runtime rendering only if static routes need per-request data.
- D1 primary reads for each resolution. Disable read replication for the pilot. No KV, browser or CDN caching for card state. [Cloudflare KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) allows propagation delays of 60 seconds or longer. Cache static assets independently. Revisit public caching only with measured latency and a tested deletion guarantee.

## Planned ownership

| Location | Responsibility |
| --- | --- |
| `src/app/` | Five static routes in two languages (`/…` and `/en/…`), layout, metadata and design tokens |
| `src/components/{layout,landing,manage,ui}/` | Shared primitives, showcase, client dashboard |
| `src/lib/` | Public config, API client, formatters. No secrets or DB imports |
| `shared/` | Runtime schemas, inferred types, URL validation, bank catalog and public DTOs |
| `worker/` | Router, auth, repository (`worker/db/`), limits, public templates and headers |
| `migrations/` | Ordered D1 migrations derived from [the reference](DATABASE.md) |
| `scripts/` | Local batch tooling, verification and maintenance |
| `tests/` | Worker integration tests, browser journeys and fixtures with synthetic data |

## Development and release

Use `APP_ORIGIN` as the exact Worker origin per environment. Bind D1 as `DB`. Keep independent random `PIN_PEPPER_V1` and `RATE_LIMIT_KEY` values in local `.dev.vars` or deployed Worker secrets. Never put them in a Next environment file. Set optional public `NEXT_PUBLIC_ZALO_URL` and `NEXT_PUBLIC_MESSENGER_URL` at web build time. Rebuild after changing public values. The default pilot config disables sales, LED claims and bank features until each gate passes.

1. Scaffold in a temporary child directory and merge selected files into this populated root without overwriting documentation or settings. Use separate strict TS projects for web and Worker if platform types collide. Check both in `npm run typecheck`.
2. Define `dev` for visual development, `build` for static export, `preview` for Wrangler serving the built assets and Worker with local D1, `db:local` to apply local migrations, `lint`, `typecheck`, `test` and `test:e2e`. Implement a Worker bundle check via `wrangler deploy --dry-run` against local configuration. Never publish in a test script.
3. For an integrated run use `npm ci` after lockfile creation, `npm run db:local`, seed synthetic cards locally, `npm run build` and `npm run preview`. Run browser tests against that single origin. A Next dev server alone cannot resolve cards. Missing DB or keys must fail closed.
4. Separate local, staging and production bindings, domains, secrets and datasets. Generate Wrangler types after binding changes. Test local D1 then staging with synthetic data, especially crypto resource use, browser cookies and redirects. No production data in preview.
5. Release with explicit environment checks, backward-compatible migrations first, smoke tests, then traffic. Keep previous Worker assets deployable. Roll back code if checks fail. Rehearse database recovery separately and reconcile deletions before reopening. Never automatically restore wiped profiles.

## Slice 1 implementation record and deployment assumptions

Verified locally on 2026-12-13 (Windows 10, Node 24.11.0, npm 11.6.1). Nothing was deployed and no remote resource exists.

- **Pinned toolchain.** next 16.5.1, react 19.3.1, typescript 6.0.3, tailwindcss 4.3.5, wrangler 4.173.1 (workerd 1.20261208.1), vitest 5.1.2 with @cloudflare/vitest-plugin 1.11.3, @playwright/test 1.66.0 and eslint 9.39.5. TypeScript 7 is excluded because typescript-eslint and eslint-config-next require <6.1. ESLint 10 is excluded because eslint-plugin-react, pulled in by eslint-config-next, does not declare support for it. shadcn/ui and lucide-react are deferred to slice 2, when the first primitives are needed.
- **Projects.** `tsconfig.json` covers web and shared code. `worker/tsconfig.json` covers the Worker with generated `worker-configuration.d.ts`. `tests/tsconfig.json` covers tests. `npm run typecheck` runs `next typegen`, then `wrangler types --check` and all three projects. ESLint blocks `worker/` and `node:*` imports from `src/`.
- **Routing.** `wrangler.jsonc` sets `run_worker_first` to `["/api/*", "/t/*"]`, `not_found_handling: "404-page"` (serves Next's `404.html` with status 404) and `html_handling: "auto-trailing-slash"` (`/docs/` redirects to `/docs`). There is no SPA fallback. Static headers live in `public/_headers`. Next export needs `script-src 'unsafe-inline'` until a hash-based policy is tested. Worker HTML uses a CSP hash for its inline stylesheet and no `unsafe-inline`.
- **Next export workaround.** On this Windows build, next 16.5.1 wrote segment prefetch files as nested folders (`docs/__next.docs/__PAGE__.txt`), but the router requests dotted names (`docs/__next.docs.__PAGE__.txt`). `npm run build` runs `scripts/alias-export-segments.mjs`, which copies the missing dotted aliases and never overwrites. Recheck on Linux CI and after each Next upgrade, then remove it once it is no longer needed.
- **Environments.** The only Wrangler config is local: `name` vagalab-local, `workers_dev` and `preview_urls` false, and a placeholder D1 ID. Staging and production must each have their own D1 IDs, `APP_ORIGIN`, routes and secrets, created in the dashboard or by an operator, never from test scripts. Since 2026-12-15, staging is proposed as a separate file, `wrangler.staging.jsonc`, rather than a named environment, so that the default config can never deploy anywhere. See [STAGING](STAGING.md); nothing has been created from it yet. `secrets.required` lists both secrets so deploys and types catch omissions.
- **Test isolation.** The Vitest `worker` project runs in workerd with in-memory D1, migrations applied per file and fresh random secrets per run. Playwright runs `wrangler dev` on port 8788 with separate state (`.wrangler/e2e-state`) and random `--var` secrets. `npm run preview` uses port 8787 with the default local state and `.dev.vars`, which `npm run dev-vars:init` creates. Wrangler prints a "missing required secrets" warning before applying `--var`; `/api/health` returning 200 confirms they are present. Restart `npm run preview` after every build, including the one `npm run test:e2e` runs: a running `wrangler dev` keeps the asset list it started with, so new hashed CSS and JS return 404 and the page renders unstyled. On Windows, stopping the shell can leave `workerd` listening on 8787; check `netstat -ano` for a second listener before restarting.
- **Crypto feasibility.** `worker/crypto/pin-verifier.ts` (scrypt N=16384, r=8, p=5, then HMAC-SHA-256 with the pepper) produces identical bytes in Node and workerd for the synthetic fixture `tests/fixtures/pin-verifier-v1.json`. Local Node CPU time is about 180 ms per derivation, far above the Workers Free 10 ms CPU limit. workerd freezes timers during execution, so Worker CPU and memory for concurrent logins must be measured on staging before any issuance. The pepper format is 64 hex characters (32 random bytes). `RATE_LIMIT_KEY` uses the same format and must differ from the pepper. Malformed values fail closed.

## Slice 2A front-end record

- **Route groups.** URLs are unchanged. `src/app/(site)/` (/, /docs, /b2b, /privacy) shares the storefront Navbar and Footer. `src/app/(portal)/manage/` uses a separate `PortalHeader`. The root layout adds a skip link and `viewportFit: "cover"`.
- **UI dependencies.** Exact pins: `lucide-react` 1.91.0, `clsx` 2.1.1, `tailwind-merge` 3.7.3, `class-variance-authority` 0.7.1. There is no animation library and no Radix. `components.json` is written by hand instead of running `npx shadcn init`, because init rewrites `globals.css` tokens. Add future primitives with `npx shadcn add`, then review them against the token aliases.
- **Rendering.** The card SVGs (front and back) and every section are Server Components. Client components are limited to `hero-interaction.tsx`, `nav-links.tsx` and `mobile-nav.tsx`. The art reaches the client provider as a prop, so its markup is not in the JS bundle.
- **Configuration.** `src/lib/public-config.ts` reads `NEXT_PUBLIC_ZALO_URL` and `NEXT_PUBLIC_MESSENGER_URL`. It accepts HTTPS only on `zalo.me` and `m.me`, with no credentials or ports, and hides anything else. `salesEnabled` is fixed to `false`. `ledClaimsEnabled` is `true` by owner decision (see [HARDWARE](HARDWARE.md)). `pricing` holds the Basic, Pro and Business target tiers that the pricing section renders; `formatPrice` formats them in vi-VN. `src/lib/navigation.ts` is the single source for navbar, menu and footer links.
- **Feature playground (slice 2B).** `src/components/landing/playground/` is one client island inside a server `Section`. It keeps all visitor input in React state: no storage, cookies, requests, clipboard writes or navigation. `shared/bio-limits.ts` holds the Bio limits from [API](API.md) (display name 60, role 80, bio 280, link label 40, five links, counted in NFC code points); the demo, the portal and the Worker validator (`shared/bio.ts`) use the same module. Demo content in `demo-data.ts` must never be imported by `worker/`.
- **FAQ and inquiry (slice 2C).** `src/content/faq.ts` holds FAQ text as data (prices read from `PRICING`); `faq-section.tsx` renders it statically with `<details>`, so it ships no JavaScript. `src/lib/inquiry.ts` is pure logic: `resolveInquiry` picks the closed, channels or future pre-order state from public config and re-validates channel URLs, `validateQuantity`, `buildInquiryMessage` and `readCampaignCode`. The only client island is `contact/inquiry-composer.tsx`, which uses the real Clipboard API and falls back to selecting the text. `npm run test:e2e:channels` (`scripts/e2e-channels.mjs`) builds with a synthetic Zalo URL and an invalid Messenger URL, runs `tests/e2e/inquiry-channels.spec.ts` (add `-- --screenshots` for the state-B captures), then always rebuilds the normal export. Restart the preview afterwards.
- **Supporting pages (slice 2D).** Content is data: `src/content/docs.ts`, `b2b.ts` and `privacy.ts` (plain relative imports, so Node unit tests can scan them for banned claims). Pages are Server Components. The client islands are `b2b/brand-preview.tsx` (brand overlay on the card), `b2b/b2b-composer.tsx` and the shared `inquiry/` pieces: `copy-message.tsx` (real Clipboard API, select-text fallback), `use-campaign-code.ts`, plus the server-rendered `inquiry-panel.tsx`, `channel-links.tsx` and `composer-frame.tsx`. Pure logic lives in `src/lib/b2b-inquiry.ts` (options, `validateB2bQuantity`, `buildB2bInquiryMessage`) and `src/lib/brand-preview.ts` (normalisation, grapheme limit, font fitting). Campaign codes come only from `CAMPAIGN_CODES` in public config; `toCampaignCode` checks them again inside both message builders. `src/lib/metadata.ts` gives each page a title, Vietnamese description and Open Graph fields with no URL or image until the domain and artwork are confirmed. `PcbCardArt` uses fixed SVG ids, so render it at most once per page. `npm run test:e2e:channels -- --screenshots` also captures the `/b2b` channel state.
- **Design review.** `npm run screenshots` builds, serves the integrated preview and writes PNGs for eight widths and each simulation state to `artifacts/screenshots/slice-2a/` (gitignored). It is not part of CI.

## Slice 3A data layer record

- **Approach.** Native D1 prepared statements behind a thin typed layer, no ORM and no new dependency. Each module in `worker/db/` owns its SQL: `d1.ts` (blob binding, typed column readers that throw `DbShapeError` on an unexpected value), `rows.ts` (internal rows, including credential material), `credentials.ts` (the only `pin_hash`/`pin_salt` reader), `cards.ts` (resolver projection, tap counter, owner read, guarded SAVE, LOST_ON, LOST_OFF, wipe and PIN change), `sessions.ts` (guarded create, read, revoke, purge). Nothing in `worker/index.ts` or the routes uses them yet; slices 4–5 add the routes. Drizzle was rejected: its migrations do not fit hand-written CHECK- and trigger-heavy SQL that is never rewritten, and it would add a runtime library to an 8.93 KiB Worker. Revisit only if the schema grows past roughly ten tables with heavy joins.
- **Rules live in three layers.** Pure vocabularies and transition tables in `shared/card-state.ts`; the same rules in every SQL `WHERE` clause; CHECK constraints and triggers in migration 0002 as the last word. Routes will validate input with `shared/`, resolve the session, call one repository function and map its error code to the API error.
- **Shared, browser-safe modules.** `shared/dto.ts` (owner DTO, public resolution, session; no credential or operator field exists in these types), `shared/manufacturing.ts` (identifier validators mirroring the SQL, `PILOT_BATCH_LIMIT`), `shared/manifest.ts` (manifest v1, SHA-256 via Web Crypto, import assessment).
- **Boundaries (ESLint).** `src/` cannot import `worker/`, `scripts/` or `node:*`. `shared/` cannot import `worker/`, `scripts/`, `src/` or `node:*`. `worker/` cannot import `scripts/`, and only `worker/db/` and `worker/auth/` may import `worker/db/rows`. Operator tooling (slice 3B, `scripts/operator/`) therefore never reaches the Worker bundle.
- **Migrations.** `migrations/0002_manufacturing_and_lifecycle.sql`, `migrations.lock.json` with `npm run db:lock`, and `npm run db:verify` (`scripts/verify-migrations.mjs`) for the real Wrangler path in temporary directories. The Playwright web server applies all migrations to `.wrangler/e2e-state`; the preview state `.wrangler/state` is only migrated by `npm run db:local`, which you run yourself.
- **Tests.** `tests/support/sql-runner.ts` gives Node SQLite and D1 one async interface, so `tests/support/schema-cases.ts` (151 ordered cases) and the lifecycle matrix run on both. `tests/fixtures/cards.ts` builds synthetic batches through the event path with the test-only verifier, so no test runs scrypt to seed a card. The Vitest worker project has a second, empty D1 binding, `MIGRATION_DB`, for loader precondition tests.

## Slice 3B operator tooling record

- **Node TypeScript.** Node ≥ 22.18 runs `scripts/operator/*.ts` directly through type stripping. There is no `tsx` and no loader. Modules Node loads use explicit `.ts` relative imports: `shared/*.ts`, `worker/crypto/pin-verifier.ts` and all of `scripts/operator/`. `allowImportingTsExtensions` is set in `tsconfig.json` and `worker/tsconfig.json`, so Next, Wrangler (esbuild) and Vitest accept them. `scripts/operator/tsconfig.json` (`nodenext`, `erasableSyntaxOnly`) joins `npm run typecheck`. `tests/tsconfig.json` also includes the operator code. Other `worker/` and `src/` files keep extensionless imports.
- **Layout.** The pieces of `scripts/operator/`:
  - `cli.ts`: entry, help, exit codes.
  - `args.ts`: strict parser and policy refusals.
  - `paths.ts`: protected paths and the operator home.
  - `generate.ts`: CSPRNG IDs, PINs, salts.
  - `plan.ts`: bounded-concurrency scrypt-v1 and manifest v1.
  - `sealed.ts` and `artifacts.ts`: private and public files.
  - `journal.ts`: append-only local outcome log.
  - `assess.ts`: explicit checks plus `assessImport`.
  - `import.ts` and `reconcile.ts`.
  - `db/`: a small `OperatorDb` port, SQL, the isolated state, and the local D1 adapter via Wrangler's `getPlatformProxy` with remote bindings off.
  - `commands/`.
  - `runtime.ts`: lets tests inject an in-memory database, a scripted RNG and a fast KDF. The CLI always uses the real ones.
- **Isolation.** The isolated D1 lives in `.wrangler/operator-state` (placeholder ID `…0003`). The optional seed lives in `.wrangler/dev-seed-state`, which uses the preview's placeholder ID so `npm run preview:seed` (port 8788) can serve it. Wrangler's `--persist-to X` stores D1 under `X/v3`, and the proxy is given exactly that path. Pointing the proxy at `X` silently opens a new, empty database, so the adapter refuses a state without a marker and an existing D1 directory, and every command checks `d1_migrations` against `migrations.lock.json`.
- **Boundaries.** ESLint forbids `scripts/operator/` from importing `src/` or Worker modules other than `worker/crypto/`. The existing rules keep `scripts/` out of `src/` and `worker/`. After the build, `out/` and `.wrangler/dry-run` contain none of the operator markers, and the Worker upload stays 8.93 KiB.

## Slice 3C operator tooling record

- **Modules.** New pieces of `scripts/operator/`:
  - `lifecycle.ts`: the card action table, `decide()` (mirrors the 0002 triggers to explain refusals and detect repeats) and `applyCardAction()` (write, then decide the outcome by reading back `last_event_id`).
  - `reasons.ts`: the reviewed reason codes per event kind.
  - `void.ts` and `complete.ts`: batch void, and completion of an INCOMPLETE import from its sealed plan.
  - `faults.ts`: a fault-injecting `OperatorDb` wrapper (lost acknowledgement, failed read-back, truncated write) for drills and tests.
  - `restore.ts`: restore-script builder, database fingerprint and the export → restore rehearsal.
  - `commands/{lifecycle,drill,restore}.ts`: the CLI commands `operator:{qa,issue-card,quarantine,suspend,unsuspend,retire,void,complete,cards,drill,rehearse-restore}`.
- **Wrangler subprocesses.** `db/state.ts` gained `runLocalWrangler`. It refuses any argument list without `--local` or with `--remote`, `--env` or `--preview`, and runs with remote bindings off. It redacts hex and blob literals from the output it reports. `createEmptyState` makes a new marked state and refuses an existing directory.
- **Export persistence.** `wrangler d1 export` has no `--persist-to`. It reads `.wrangler/state` beside the config it is given. The rehearsal therefore copies the source's `v3` directory into a temporary `export-root/.wrangler/state/v3` with its own `wrangler.jsonc`, and never points Wrangler at a protected state. Recheck after Wrangler upgrades.
- **Worker regression.** `tests/worker/issuance.test.ts` imports the operator's SQL builders (no Node APIs) into the workerd pool, so the same statements drive a batch there. ESLint still keeps `scripts/` out of `worker/` and `src/`. The Worker upload is unchanged at 8.93 KiB, and the build output contains no operator markers.

## Slices 4–5 runtime record

- **Worker layout.** `worker/index.ts` dispatches:
  - `/api/health`
  - `/api/auth/*` → `routes/auth.ts`
  - `/api/cards/*` → `routes/cards.ts`
  - any other `/api/*` → JSON 404
  - `/t/*` → `routes/tap.ts`
  - everything else → `ASSETS`

  `fetch` has a catch-all 503. The `scheduled` handler runs `scheduled/purge.ts` hourly (`17 * * * *` in `wrangler.jsonc`). `worker/auth/` holds the cookie, token, limiter, PIN check and session context. `worker/http/request.ts` holds Origin and body parsing.
- **Entry-module rule.** workerd treats every named export of the main module as an entrypoint. An exported constant (`PURGE_BATCH`) made `wrangler dev` refuse to start, while the Vitest pool did not notice. `worker/index.ts` must export only its default handler. `tests/worker/auth-units.test.ts` guards this.
- **Shared code.** `shared/destination-url.ts` (the URL policy and `CURRENT_CONSENT_VERSION`) runs in the Worker and in the portal preview. It contains no secrets or DB code.
- **Portal.** `src/app/(portal)/manage/page.tsx` stays a static shell. `src/components/portal/` is a client island split by responsibility:
  - `manage-app` (session state machine);
  - `login-form`, `pin-field` and `change-pin-form`;
  - `owner-panel`, `content-editor` (mode choice, one save flow for Redirect and Bio), `redirect-fields`, `bio-fields`, `bio-draft` (pure draft validation), `lost-section` and `wipe-section`;
  - `text-field` and `confirm-box`, the shared form controls;
  - `portal-api` (typed fetch wrappers) and `messages` (copy in both languages, read through `use-messages`).

  It talks only to same-origin `/api`, with `credentials: "same-origin"`.
- **Public card pages (slice 6).** `worker/routes/tap.ts` picks the response. `worker/templates/card-pages.ts` renders the Bio and Lost pages, and `worker/vcard.ts` writes the vCard. `shared/bio.ts` and `shared/phone.ts` hold the validation shared with the portal. No dependency or migration was added.
- **Languages.** Route files in `src/app/(site)`, `(portal)` and `en/` are thin: they pass `locale` to one page body in `src/components/pages/`. Server components take `locale` as a prop; client components use `useLocale()` or `useT()`. `src/lib/i18n.ts` maps paths between languages. A static export has one root layout, so `scripts/localize-export.mjs` (part of both build scripts) sets `<html lang="en">` on the exported English pages. The language switch is a full page load that keeps the query and anchor; on `/manage` the session survives but an unsaved draft does not.
- **Theme.** `src/lib/theme.ts` and `src/components/layout/site-controls.tsx`. The portal itself still has no storage code.
- **Isolated build.** `.next/`, `out/` and `test-results/` in this checkout belong to another Windows account (see the [handoff](handoff/2026-12-14.md)), so `npm run build` fails with EPERM. `npm run build:isolated` builds a mirror at `.build/site` (junctions to `src`, `shared`, `public` and `node_modules`) into `.build/site/out`, and writes `.build/wrangler.jsonc` pointing at it. `npm run test:e2e:isolated`, `node scripts/e2e-channels.mjs --isolated` and `npm run test:e2e:auth -- --isolated` use it. `.build/` is gitignored and excluded from ESLint and TypeScript. When `npm run build` works again, the normal scripts need no flag.
- **Auth E2E harness.** `scripts/e2e-auth.mjs` makes a temporary operator home and D1 state under `%TEMP%\vagalab-auth-e2e-*` and drives the real operator CLI (init, issue, QA, issue-card, quarantine, suspend, retire) to get synthetic cards with known PINs. It then generates a `wrangler.jsonc` and a `.dev.vars` whose `PIN_PEPPER_V1` is the operator's synthetic pepper, with a fresh random `RATE_LIMIT_KEY`. It runs `playwright.auth.config.ts`, which starts two `wrangler dev` instances on ports 8789 and 8790 sharing that one database. Afterwards it scans the captured output for every synthetic PIN and session cookie and deletes the temporary directory (`--keep` retains it). It never reads or writes `.wrangler/state`, `.wrangler/e2e-state`, `.wrangler/operator-state` or `~/.vagalab-operator`.

## Cost and performance assumptions

[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) lists Free at 100,000 requests/day with 10 ms CPU per invocation. Budget for Paid from USD 5/month plus usage for the pilot because password verification needs measurement. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) lists 5 million rows read/day, 100,000 written/day and 5 GB total on Free. Include domain, hardware, support, tax and backups separately. Verify quotas again at launch.

Example workload of 500 cards opened 4 times/day means roughly 2,000 resolver reads and up to 2,000 counter updates/day before sessions, indexes, retries and abuse. Inspect actual D1 row metrics. Alert at 70% of budget, watch error and throttle rates, and disable optional counting before sacrificing resolution.

Pilot targets on measured Vietnamese networks are p95 below 500 ms from GET to redirect headers, public Bio HTML below 50 KiB before compression with QR served separately, and zero stale new reads after committed wipe. Measure at least 100 requests per network with region, network type, warm/cold mix and failure counts. Track server timing separately from NFC detection, browser confirmation and destination load. These are test targets.
