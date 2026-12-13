# Development roadmap and release gates

As of 2026-12-13 slice 1 is verified locally and slice 2A (identity, layout, interactive hero) is done. Continue with slice 2B. A checkbox means verified work. Record evidence and remaining blockers with each completed slice.

- [x] **0 · Planning** — Product scope, market comparison, architecture, API, data model, security decisions, design tokens and hardware test plan documented. Actual demand and runtime readiness remain unverified.
- [x] **1 · Foundation and feasibility** — Preserve existing docs. Scaffold Next static export, TypeScript, npm scripts, Worker entry, local D1 and separate test environments. Prove asset routing, a synthetic Worker response, local schema and matching Node/Worker crypto fixture. Build and preview locally. Record deployment assumptions. Verified locally 2026-12-13; see the slice 1 handoff below and [the architecture record](ARCHITECTURE.md#slice-1-implementation-record-and-deployment-assumptions). Staging crypto timing remains open.
- [ ] **2 · Showcase** — Implement shared shell, interactive PCB, four previews, pilot pricing and inquiry fallback. Test reduced motion and 360–1280 px. No live sales links until verified.
  - [x] **2A · Identity, layout and hero** — Verified locally 2026-12-13; see the slice 2A handoff below.
  - [ ] **2B · Showcase sections** — Four mode previews, hardware section, pilot pricing, FAQ and inquiry fallback.
- [ ] **3 · Data and issuance** — Migrations, synthetic batch generation, duplicate handling, first login fixtures, rehearsed recovery and protected print handoff. No production batch before release checks.
- [ ] **4 · Authentication** — Verification, throttling, session restore, logout, PIN rotation, origin checks. Test separate owners and concurrent requests, expiry and leading zeroes.
- [ ] **5 · First working tag** — Unclaimed → login → consent → activate → 302 → update → wipe → setup. Test QR and NFC on a disposable unit, ensure no stale reads, cross-card writes or lingering sessions.
- [ ] **6 · Bio and Lost** — Profile, vCard, optional offline VietQR, emergency call and restoration. Test stale subresources, blocked links, copy failure and lost phone removal.
- [ ] **7 · Supporting pages** — Guides, B2B inquiries, privacy, service terms, reporting and suspension. Verify each claim against actual hardware, operator policies and processors.
- [ ] **8 · Pilot release** — Execute the checks below, then run the [market experiment](MARKET.md). Record costs, outcomes and keep/change decisions before scaling.

## Acceptance tests for release

| Scenario | Required evidence |
| --- | --- |
| Factory unit | NFC and printed QR point to the same verified HTTPS ID. Public URL contains no PIN. |
| First use | No mutation on login, consent required, correct activation, draft preserved on validation failure. |
| Concurrent changes | Two sessions read revision 2. One succeeds and one receives 409. Wrong owner is denied. |
| Revocation | Old token fails after logout, PIN change or wipe as applicable. Expired session cannot write. |
| Lost and wipe | Old QR image and vCard return 404 during Lost and after revisions change. Disable removes phone. Wipe clears public data and counts even with a delayed increment. |
| Abuse and errors | Invalid links, repeated PIN failures, suspension, unavailable storage and offline browser fail safely. No private values in logs or cache. |
| Devices | [Hardware test matrix](HARDWARE.md), Vietnamese copy, accessibility, real in-app browsers and Worker timing results recorded. |

## Decisions requiring real evidence

| Before | Missing input or check | Safe behavior until resolved |
| --- | --- | --- |
| Public CTA | Verified Zalo, Messenger, contact and operator details | Preview only, no placeholder links |
| Selling a SKU | Finished sample, supplier quotes, packaging, warranty, fees, service term, domains, continuity budget and legal review | Show prototype and indicative price |
| Deployment | Controlled domains, secret provisioning, scoped D1, restore drill, spend alerts, staging crypto and rate-limit measurements | Local synthetic data only |
| Issuance | Batch reconciliation, private print process, working resolver, approved operator and support procedure | Disposable test cards only |
| Enabling VietQR | Offline encoding validated across supported banks, opt-in and privacy reviewed | Keep optional section disabled |

## Session handoff

Planning handoff, 2026-12-13 · The reference SQL ran on SQLite 3.50.4 in memory. Sixteen invalid writes were rejected. A stale update and delayed counter write affected zero rows, the previous session epoch no longer matched, and suspension survived wipe. These checks exercised the schema and sample statements. Worker code, D1 migrations, UI, physical samples and external integrations still require their own tests.

Slice 1 handoff, 2026-12-13 · Windows 10, Node 24.11.0. No deployment, remote D1, real card or real data.

- **Files added.** `package.json`, `package-lock.json`, `.nvmrc`, `next.config.ts`, `wrangler.jsonc`, `worker-configuration.d.ts` (generated), `tsconfig.json`, `worker/tsconfig.json`, `tests/tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `public/_headers`, `src/app/**` (five static routes, 404, tokens), `src/components/layout/page-placeholder.tsx`, `shared/{card-id,pin,api-error}.ts`, `worker/**` (router, config, health, tap 404, templates, headers, scrypt-v1 verifier), `migrations/0001_initial_schema.sql`, `scripts/{alias-export-segments,init-dev-vars}.mjs`, `tests/{unit,worker,e2e,fixtures}/**`.
- **Docs changed.** `.gitignore` (next-env.d.ts), README status and local run steps, API (`/api/health`), DATABASE (migration status), ARCHITECTURE (slice 1 record) and this file.
- **Results.** `npm run typecheck` passed (web, Worker, tests, `wrangler types --check`). `npm run lint` passed. `npm test` passed: Node 48/48 and workerd 19/19, with the scrypt-v1 fixture byte-identical in both runtimes. `npm run build` exported `/`, `/docs`, `/b2b`, `/privacy`, `/manage` and the 404. `npm run worker:check` passed (dry run, 8.93 KiB). `npm run db:local` applied 0001. `npm run test:e2e` passed 28/28 at 360 and 1280 px: direct load, refresh, client navigation, trailing slash, branded 404 status, immutable hashed assets, no console or CSP errors, no horizontal overflow, and Worker `/api/health`, JSON 404, 405 and `/t/*` 404 under strict CSP.
- **Not run.** Staging, remote D1, real devices or in-app browsers, 375/430/768 px, Linux CI and `npm audit` (the configured registry, npmmirror, does not implement it).
- **Open risks.** scrypt-v1 costs about 180 ms of CPU per derivation in Node, so Worker cost on staging decides whether login can stay in the Worker. The Next segment-file workaround may be Windows-specific. ESLint 9.39 is past upstream support. The static-page CSP still allows `unsafe-inline` scripts. `npm test` runs its two Vitest projects in sequence because one combined run breaks the Node project.
- **Next item.** Slice 2 · Showcase.

Slice 2A handoff, 2026-12-13 · Local only, synthetic content, no deployment. Worker, D1 schema, `_headers` and CSP unchanged.

- **Built.**
  - Brand symbol and wordmark, plus token aliases for shadcn/ui.
  - `Button`, `Container`, `Section` and `SpecPlate` primitives.
  - Navbar with a native-dialog mobile menu, footer, a home-only sticky bar below 768 px, `PcbDivider` and a separate portal header.
  - Route groups `(site)` and `(portal)`.
  - Hero with an original SVG VL-K1 keychain illustration and engineering callouts.
  - Simulated NFC tap: LED, field rings and an inert notification, with reduced-motion support.
  - Honest anchor stubs for `#hardware`, `#playground` and `#pricing`.
  - `public-config.ts` and `navigation.ts`.
- **Dependencies added.** `lucide-react` 1.91.0, `clsx` 2.1.1, `tailwind-merge` 3.7.3 and `class-variance-authority` 0.7.1, all pinned exactly.
- **Results.**
  - `npm run typecheck`, `npm run lint` and `npm run build` pass.
  - `npm test`: Node 71/71 (adds simulation reducer, PCB geometry and public config tests) and workerd 19/19.
  - `npm run worker:check` passes (8.93 KiB, unchanged).
  - `npm run test:e2e`: 59 passed and 9 skipped by design. The viewport sweep runs only in the desktop project. It covers:
    - 360, 375, 390, 430, 768, 1024, 1280 and 1440 px: no overflow, no overlap, 44 px targets, sticky-bar rules and a CTA above the bar
    - layout shift under 0.05
    - simulation by CTA, product, keyboard and repeated taps, with reduced motion
    - no navigation, popups or off-origin requests
    - mobile-menu focus and Escape, skip link and portal separation
  - All slice 1 routing, header, 404 and Worker assertions are kept.
- **Visual review.** `npm run screenshots` writes to `artifacts/screenshots/slice-2a/`. Three review passes fixed:
  - a fallback mono font
  - an orphaned headline word
  - callouts colliding with copy and clipping at 1024–1279 px (now hidden in that range)
  - the primary CTA hidden under the 360 px sticky bar
  - oversized stub spacing and a cramped mobile notification
- **Known limitations.**
  - The illustration is a concept and does not come from the real board files.
  - Callouts are hidden at 1024–1279 px and below 768 px.
  - Fonts load from Google at build time.
  - Not checked: real iOS and Android devices, in-app browsers (Zalo, Facebook, TikTok), Safari or Firefox, screen readers, and contrast measured with a tool.
- **Remaining for 2B.** Replace the stubs with:
  - the four interactive mode previews, using production field limits
  - the hardware section with front and rear QR views
  - the pricing section driven by config, with copyable inquiry text
  - an FAQ
  - real `/docs`, `/b2b` and `/privacy` content as scoped

  Then mark slice 2 complete.

Slice 2A concept update, 2026-12-13 · The owner chose the Signature Series concept slides (Rev 1.0) as the product direction. Local only, no deployment. Worker, D1 schema, `_headers` and CSP unchanged.

- **Changed.**
  - The product is the VagaLab Signature NFC Card (85.6 × 54 mm). `pcb-keychain/` is replaced by `pcb-card/`: front art in the hero, rear art (instructions, decorative non-scannable QR, Card ID `8X92AZ`) in `#hardware`.
  - New brand symbol (winged V and diamond) in the navbar, footer, favicon and card art. Slogan “Tap. Connect. Share.”.
  - `#hardware` shows the Rev 1.0 targets and the optional acrylic sandwich. `#pricing` shows Basic 149.000đ, Pro 99.000đ/năm and Business 99.000–149.000đ/thẻ/năm from `public-config.ts`, as targets with sales closed.
  - Owner decisions recorded in SPEC (pricing tiers), MARKET (economics), HARDWARE (LED wording, card targets) and DESIGN_SYSTEM.
  - `tests/unit/schema.test.ts` now ignores CRLF line endings, which git introduced on checkout.
- **Remaining for 2B.** The playground previews, copyable inquiry text, FAQ and the `/docs`, `/b2b` and `/privacy` content. Hardware and pricing are no longer stubs.

For each slice note date, changed files, commands run, results, unresolved risks and the next unchecked item. After scaffolding, run typecheck, lint, tests, production build and Worker dry run. Run integrated browser tests for changed routes. Never mark unrun checks as passing.

First Claude prompt suggestion:

> Read CLAUDE.md, docs/ROADMAP.md and docs/ARCHITECTURE.md. Implement slice 1 only. Use synthetic local fixtures and preserve the existing project documents. Validate the static export and Worker routing together. Report commands, results and unresolved staging checks. Do not deploy or issue real cards.
