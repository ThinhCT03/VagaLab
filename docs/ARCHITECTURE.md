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
| `src/app/` | Five static routes, layout, metadata and design tokens |
| `src/components/{layout,landing,manage,ui}/` | Shared primitives, showcase, client dashboard |
| `src/lib/` | Public config, API client, formatters. No secrets or DB imports |
| `shared/` | Runtime schemas, inferred types, URL validation, bank catalog and public DTOs |
| `worker/` | Router, auth, repository, limits, public templates and headers |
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
- **Environments.** The only Wrangler config is local: `name` vagalab-local, `workers_dev` and `preview_urls` false, and a placeholder D1 ID. Staging and production must be added as named Wrangler environments with their own D1 IDs, `APP_ORIGIN`, routes and secrets, created in the dashboard or by an operator, never from test scripts. `secrets.required` lists both secrets so deploys and types catch omissions.
- **Test isolation.** The Vitest `worker` project runs in workerd with in-memory D1, migrations applied per file and fresh random secrets per run. Playwright runs `wrangler dev` on port 8788 with separate state (`.wrangler/e2e-state`) and random `--var` secrets. `npm run preview` uses port 8787 with the default local state and `.dev.vars`, which `npm run dev-vars:init` creates. Wrangler prints a "missing required secrets" warning before applying `--var`; `/api/health` returning 200 confirms they are present. Restart `npm run preview` after every build, including the one `npm run test:e2e` runs: a running `wrangler dev` keeps the asset list it started with, so new hashed CSS and JS return 404 and the page renders unstyled. On Windows, stopping the shell can leave `workerd` listening on 8787; check `netstat -ano` for a second listener before restarting.
- **Crypto feasibility.** `worker/crypto/pin-verifier.ts` (scrypt N=16384, r=8, p=5, then HMAC-SHA-256 with the pepper) produces identical bytes in Node and workerd for the synthetic fixture `tests/fixtures/pin-verifier-v1.json`. Local Node CPU time is about 180 ms per derivation, far above the Workers Free 10 ms CPU limit. workerd freezes timers during execution, so Worker CPU and memory for concurrent logins must be measured on staging before any issuance. The pepper format is 64 hex characters (32 random bytes). `RATE_LIMIT_KEY` uses the same format and must differ from the pepper. Malformed values fail closed.

## Slice 2A front-end record

- **Route groups.** URLs are unchanged. `src/app/(site)/` (/, /docs, /b2b, /privacy) shares the storefront Navbar and Footer. `src/app/(portal)/manage/` uses a separate `PortalHeader`. The root layout adds a skip link and `viewportFit: "cover"`.
- **UI dependencies.** Exact pins: `lucide-react` 1.91.0, `clsx` 2.1.1, `tailwind-merge` 3.7.3, `class-variance-authority` 0.7.1. There is no animation library and no Radix. `components.json` is written by hand instead of running `npx shadcn init`, because init rewrites `globals.css` tokens. Add future primitives with `npx shadcn add`, then review them against the token aliases.
- **Rendering.** The card SVGs (front and back) and every section are Server Components. Client components are limited to `hero-interaction.tsx`, `nav-links.tsx` and `mobile-nav.tsx`. The art reaches the client provider as a prop, so its markup is not in the JS bundle.
- **Configuration.** `src/lib/public-config.ts` reads `NEXT_PUBLIC_ZALO_URL` and `NEXT_PUBLIC_MESSENGER_URL`. It accepts HTTPS only on `zalo.me` and `m.me`, with no credentials or ports, and hides anything else. `salesEnabled` is fixed to `false`. `ledClaimsEnabled` is `true` by owner decision (see [HARDWARE](HARDWARE.md)). `pricing` holds the Basic, Pro and Business target tiers that the pricing section renders; `formatPrice` formats them in vi-VN. `src/lib/navigation.ts` is the single source for navbar, menu and footer links.
- **Feature playground (slice 2B).** `src/components/landing/playground/` is one client island inside a server `Section`. It keeps all visitor input in React state: no storage, cookies, requests, clipboard writes or navigation. `shared/bio-limits.ts` holds the Bio limits from [API](API.md) (display name 60, role 80, bio 280, link label 40, five links, counted in NFC code points); the demo uses it now and the slice 6 Worker validator should import the same module. Demo content in `demo-data.ts` must never be imported by `worker/`.
- **FAQ and inquiry (slice 2C).** `src/content/faq.ts` holds FAQ text as data (prices read from `PRICING`); `faq-section.tsx` renders it statically with `<details>`, so it ships no JavaScript. `src/lib/inquiry.ts` is pure logic: `resolveInquiry` picks the closed, channels or future pre-order state from public config and re-validates channel URLs, `validateQuantity`, `buildInquiryMessage` and `readCampaignCode`. The only client island is `contact/inquiry-composer.tsx`, which uses the real Clipboard API and falls back to selecting the text. `npm run test:e2e:channels` (`scripts/e2e-channels.mjs`) builds with a synthetic Zalo URL and an invalid Messenger URL, runs `tests/e2e/inquiry-channels.spec.ts` (add `-- --screenshots` for the state-B captures), then always rebuilds the normal export. Restart the preview afterwards.
- **Design review.** `npm run screenshots` builds, serves the integrated preview and writes PNGs for eight widths and each simulation state to `artifacts/screenshots/slice-2a/` (gitignored). It is not part of CI.

## Cost and performance assumptions

[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) lists Free at 100,000 requests/day with 10 ms CPU per invocation. Budget for Paid from USD 5/month plus usage for the pilot because password verification needs measurement. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) lists 5 million rows read/day, 100,000 written/day and 5 GB total on Free. Include domain, hardware, support, tax and backups separately. Verify quotas again at launch.

Example workload of 500 cards opened 4 times/day means roughly 2,000 resolver reads and up to 2,000 counter updates/day before sessions, indexes, retries and abuse. Inspect actual D1 row metrics. Alert at 70% of budget, watch error and throttle rates, and disable optional counting before sacrificing resolution.

Pilot targets on measured Vietnamese networks are p95 below 500 ms from GET to redirect headers, public Bio HTML below 50 KiB before compression with QR served separately, and zero stale new reads after committed wipe. Measure at least 100 requests per network with region, network type, warm/cold mix and failure counts. Track server timing separately from NFC detection, browser confirmation and destination load. These are test targets.
