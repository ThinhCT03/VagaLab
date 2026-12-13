# Development roadmap and release gates

As of 2026-12-14 slices 1 and 2 (2A, the Signature card redesign, 2B, 2C and 2D) and slice 3A are verified locally. Continue with slice 3B. A checkbox means verified work. Record evidence and remaining blockers with each completed slice.

- [x] **0 · Planning** — Product scope, market comparison, architecture, API, data model, security decisions, design tokens and hardware test plan documented. Actual demand and runtime readiness remain unverified.
- [x] **1 · Foundation and feasibility** — Preserve existing docs. Scaffold Next static export, TypeScript, npm scripts, Worker entry, local D1 and separate test environments. Prove asset routing, a synthetic Worker response, local schema and matching Node/Worker crypto fixture. Build and preview locally. Record deployment assumptions. Verified locally 2026-12-13; see the slice 1 handoff below and [the architecture record](ARCHITECTURE.md#slice-1-implementation-record-and-deployment-assumptions). Staging crypto timing remains open.
- [x] **2 · Showcase** — Storefront and static pages, delivered in four parts. Test reduced motion and 360–1440 px. No live sales links until verified. Verified locally 2026-12-13 with 2D; see the slice 2D handoff below. Real devices, other engines and operator details remain open.
  - [x] **2A · Brand identity and interactive hero** — Shared shell, primitives, hero and simulated NFC tap. Verified locally 2026-12-13; see the slice 2A handoff below.
  - [x] **Signature card hardware and pricing redesign** — Signature NFC Card art, `#hardware` and the Basic/Pro/Business target pricing from config. Verified locally 2026-12-13; see the concept update below.
  - [x] **2B · Interactive feature playground** — `#playground`: Danh thiếp số, Chuyển hướng, Chuyển khoản and Báo mất on a simulated phone, client-side only, using the API field limits. Verified locally 2026-12-13; see the slice 2B handoff below.
  - [x] **2C · FAQ, contact and inquiry** — Ten-question FAQ, closing call to action and config-driven inquiry (closed, verified channels, future pre-order), copyable inquiry text (SKU, quantity, acrylic interest, campaign code, never a PIN) and Zalo/Messenger links from config once verified. Unconfigured or invalid channels stay hidden; nothing suggests a notification signup.
  - [x] **2D · Supporting pages** — Static content for `/docs` (tap position, system prompt, QR fallback, first activation, PIN change, safe handover), `/b2b` (mockup marked “Minh họa”, copyable quantity/format/branding/date inquiry) and a `/privacy` draft whose operator details stay visibly unfilled. No legal, MOQ, lead-time or customer claims. Also replaced free-form `?ma=` codes with a config allowlist. Verified locally 2026-12-13; see the slice 2D handoff below.
- [ ] **3 · Data and issuance** — Migrations, synthetic batch generation, duplicate handling, first login fixtures, rehearsed recovery and protected print handoff. No production batch before release checks. Split into three parts after the 3A architecture review.
  - [x] **3A · Database and data access layer** — Migration 0002 (hardware revisions, batches, operator lifecycle PROVISIONED/ISSUED/QUARANTINED/RETIRED, append-only operator events applied by triggers, permanent IDs, issuance gate, session guard, empty-table precondition), migration checksums, cumulative reference schema with structure and behaviour drift tests, `worker/db/` repositories, shared DTOs, manifest v1 and synthetic fixtures. Verified locally 2026-12-14; see the slice 3A handoff below.
  - [ ] **3B · Local synthetic issuance and batches** — `scripts/operator/` (Node only): batch plan with CSPRNG IDs and PINs, scrypt-v1 verifiers with a test pepper, manifest, import SQL, public manifest CSV and an encrypted private insert file outside the repository; reconciliation with `assessImport`; pilot cap 100; refuses `--remote`. Local D1 only, plus an opt-in local seed for `npm run preview`. Decide how Node runs TypeScript tooling (explicit `.ts` imports in `shared/` and `worker/crypto/`, or a `tsx` dev dependency).
  - [ ] **3C · Manufacturing workflow and integration tests** — QA, issue, quarantine, suspend and retire tooling over `operator_events`; incomplete-import and void drills; replay and reprint attempts; a local `wrangler d1 export` restore rehearsal; operator runbook in SECURITY and HARDWARE; end-to-end synthetic batch → ISSUED with Worker route regression.
- [ ] **4 · Authentication** — Verification, throttling, session restore, logout, PIN rotation, origin checks. Test separate owners and concurrent requests, expiry and leading zeroes.
- [ ] **5 · First working tag** — Unclaimed → login → consent → activate → 302 → update → wipe → setup. Test QR and NFC on a disposable unit, ensure no stale reads, cross-card writes or lingering sessions.
- [ ] **6 · Bio and Lost** — Profile, vCard, optional offline VietQR, emergency call and restoration. Test stale subresources, blocked links, copy failure and lost phone removal.
- [ ] **7 · Supporting pages: policies and verification** — Builds on the 2D content. Service terms, reporting and suspension, verified operator and processor details in privacy (replace every `PendingField`), Vietnamese legal review of the `/privacy` draft before it is called a policy, and real B2B inquiry handling. Verify each claim on every supporting page against actual hardware, operator policies and processors.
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
| Issuance | Batch reconciliation tooling (3B), private print process, working resolver, approved operator and support procedure. The database gate (lifecycle, events, manifest) exists since 3A. | Disposable test cards only |
| Enabling VietQR | Offline encoding validated across supported banks, opt-in and privacy reviewed | Keep optional section disabled |

| Pro analytics | Privacy decision: DATABASE.md forbids a per-visit table; at most aggregate daily counters | No analytics tables or tracking |
| Pro lead capture and CSV export | Privacy and legal review: it stores visitor data, which the privacy draft does not cover | Not built; no visitor data stored |
| Business teams | Product decision: team management needs accounts, which conflicts with the account-free model and “no team portal” | Not built; no organisation tables |
| Pro entitlements | Billing decision. Plan: a separate `card_entitlements` table that Basic code paths never read, so Basic keeps working when Pro lapses | No plan column on `cards`, no billing |

## Session handoff

Daily summaries: [2026-12-14](handoff/2026-12-14.md).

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

Slice 2B handoff, 2026-12-13 · Interactive feature playground. Local only, fictional data, no deployment. Worker, D1 schema, `_headers` and CSP unchanged; the Worker dry-run bundle is still 8.93 KiB.

- **Built.**
  - `#playground` (“Một tấm thẻ. Nhiều cách kết nối.”) replaces the stub: Danh thiếp số, Chuyển hướng, Chuyển khoản and Báo mất on a CSS phone, all labelled as planned Basic features.
  - `src/components/landing/playground/`: server section, client island, pure reducer (`playground-state.ts`), fictional data (`demo-data.ts`, reserved `.example` domains), WAI-ARIA tablist (sticky below 1024 px), per-feature controls, `PhoneFrame` and four presentational screens.
  - `shared/bio-limits.ts` holds the API Bio limits counted in NFC code points; `pcb-card/decorative-qr.ts` is shared by the card rear and the VietQR screen.
  - Profile name and role edit live with counters and reset; redirect runs lock screen → NFC prompt → card URL → destination; VietQR copy and the Lost call are simulated; Lost hides and restores the profile.
  - No storage, cookies, requests, clipboard writes, `tel:` links or navigation. Reduced motion shows results immediately.
- **Results.**
  - `npm run typecheck`, `npm run lint`, `npm run build` and `npm run worker:check` pass.
  - `npm test`: Node 100/100 (adds `playground-state` and `bio-limits`) and workerd 19/19.
  - `npm run test:e2e`: 84 passed and 10 skipped by design (viewport sweep and the small-screen sticky test run in one project). New `playground.spec.ts` covers switching, keyboard roving focus, profile edits, limits and reset, redirect, simulated copy without clipboard access, Lost toggle and restore, no links or forms, no storage or non-GET requests, the sticky selector and reduced motion. The layout sweep now also checks phone/controls overlap and tab targets at all eight widths.
  - Verified in Chrome against the restarted `localhost:8787` preview at 390 and 1440 px: stylesheet and all assets 200, no console errors, no overflow, every feature works.
- **Visual review.** `tests/visual/playground.spec.ts` writes `artifacts/screenshots/slice-2b/` (gitignored). Review passes fixed: uneven two-line mobile tab labels, an orphaned caption word, a repeated Lost note, empty mock pages, the name footer touching the save button, an empty lock screen (now a mini card that moves on tap), single-column tablet layout (now controls and phone side by side from 768 px) and the phone hidden under the storefront bar on phones.
- **Known limitations.** Demo screens are illustrations of the planned Worker pages, not the pages themselves. The phone scales with CSS `zoom` (supported in current browsers). The decorative QR only resembles a code. Not checked: real devices, in-app browsers, Safari, Firefox, screen readers and measured contrast.
- **Next item.** 2C · FAQ, contact and inquiry; then 2D · Supporting pages. Slice 6 should reuse `shared/bio-limits.ts` and mirror the screen hierarchy.

Slice 2C handoff, 2026-12-13 · FAQ, inquiry and landing completion. Local only, synthetic channel URLs only in a temporary build, no deployment. Worker, D1 schema, `_headers` and CSP unchanged; the Worker dry-run bundle is still 8.93 KiB.

- **Built.**
  - `#faq` (“Bạn hỏi, VagaLab trả lời.”): ten questions in three groups from `src/content/faq.ts`, rendered as a static `<details>` accordion with no JavaScript. Answers make no compatibility, water, warranty, lifetime, PIN-recovery or measured claims; the LED line uses the approved wording.
  - `#lien-he` (“Sẵn sàng cho lần chạm đầu tiên?”): antenna hairline graphic, inquiry status, three steps, verified channel buttons and the composer. `src/lib/inquiry.ts` resolves the state and builds the message; `contact/inquiry-composer.tsx` is the only new client island.
  - `INQUIRY_PRODUCTS` (`VL-SC1`, a proposed SKU) and `INQUIRY_LIMITS` (1–20; larger orders go to `/b2b`) in public config. `salesEnabled` stays `false`.
  - The pricing link is now “Hỏi về ngày mở bán” to `#lien-he`, the sticky bar says “Hỏi ngày mở bán · Zalo” when a channel exists, and the footer links to “Hỏi đáp” and “Liên hệ”. The sticky-bar body padding now includes its 1 px border.
- **Results.**
  - `npm run typecheck`, `npm run lint`, `npm run build` and `npm run worker:check` pass.
  - `npm test`: Node 151/151 (adds `inquiry` and `faq`, including a banned-claim scan) and workerd 19/19.
  - `npm run test:e2e`: 124 passed, 16 skipped by design (viewport sweeps run once; the six state-B tests need the synthetic build). New `faq-inquiry.spec.ts` covers the accordion by click and keyboard, the closed state without channels, forms, contact fields or fake confirmation, message building, quantity validation and stepper limits, clipboard success, refusal and absence with the manual fallback, the campaign code, no requests, popups, storage or cookies, all five anchors below the navbar, footer links and the sticky bar never covering content. The layout sweep adds FAQ and inquiry touch targets and overlap at all eight widths. One earlier full run had a hero reduced-motion test time out under load; it passed on rerun and on the final run.
  - `npm run test:e2e:channels`: 6/6 (only the valid Zalo link renders, new tab with `noopener noreferrer`, nothing contacted automatically, sticky and pricing wording), then the normal export was rebuilt.
  - Verified in Chrome against the restarted `localhost:8787` preview at 1440 and 390 px: stylesheet and all assets 200, no console errors, no overflow, anchors clear the navbar, the real clipboard copy works and the copy button clears the sticky bar.
- **Visual review.** `tests/visual/inquiry.spec.ts` writes `artifacts/screenshots/slice-2c/` (gitignored): journey, FAQ collapsed and expanded, contact closed and arriving, composer error and manual copy, footer, and the channels state. Review fixes: FAQ answers squeezed at 360 px, the antenna graphic crossing the headline at 768 px and the composer at 1440 px, a stray LED dot, a hint repeating the third step, the SKU breaking across lines at 1024 px, and a repeated B2B link in the bulk error.
- **Known limitations.** No verified Zalo or Messenger URL exists yet, so the shipped page shows the closed state. `VL-SC1` is a proposed SKU. The FAQ open/close animation needs `::details-content` (current Chromium); elsewhere it opens instantly. Not checked: real devices, in-app browsers (where clipboard access is often blocked; the fallback covers it), Safari, Firefox, screen readers and measured contrast.
- **Next item.** 2D · Supporting pages (`/docs`, `/b2b`, `/privacy` draft). Then mark slice 2 complete.

For each slice note date, changed files, commands run, results, unresolved risks and the next unchecked item. After scaffolding, run typecheck, lint, tests, production build and Worker dry run. Run integrated browser tests for changed routes. Never mark unrun checks as passing.

First Claude prompt suggestion:

> Read CLAUDE.md, docs/ROADMAP.md and docs/ARCHITECTURE.md. Implement slice 1 only. Use synthetic local fixtures and preserve the existing project documents. Validate the static export and Worker routing together. Report commands, results and unresolved staging checks. Do not deploy or issue real cards.

Slice 2D handoff, 2026-12-13 · Supporting pages and public site completion. Local only, fictional and synthetic data, no deployment. Worker, D1 schema, `_headers` and CSP unchanged; the Worker dry-run bundle is still 8.93 KiB.

- **Built.**
  - **2C fix.** `?ma=` now accepts only `CAMPAIGN_CODES` (`TIKTOK01`, `REELS01`, `DEMO01`) from public config, case-insensitively. Anything else, including six-digit values and Card-ID-shaped strings, is ignored, and both message builders check again.
  - **`/docs`** (“Chạm thẻ đúng cách. Kết nối dễ dàng.”): nine sections with a sticky rail or a “Mục lục” disclosure, numbered steps, nine original SVG illustrations and a status per section (release vs. planned portal). Phone statements follow the official Apple and Google pages recorded in [HARDWARE](HARDWARE.md#phone-guidance-references); no distances, timings or universal compatibility.
  - **`/b2b`** (“Mang thương hiệu của bạn lên từng đường mạch.”): live brand preview on the card SVG (fictional “Lumen Studio”, 24 graphemes, diacritics, two-line wrap, reset, “Minh họa”, technical-review note), five use cases on one trace, a three-level customisation sheet (Gen 1 design · proposed · later software), and a B2B composer (purpose, estimated 1–10 000, format, branding, time frame, acrylic). The preview name is never put in the message. No MOQ, discount, lead time, delivery promise, customer, testimonial, partner or certification.
  - **`/privacy`**: a Vietnamese draft with a visible banner (“Bản nháp · chưa phải chính sách chính thức · ngày soạn 13/12/2026”), fifteen sections tagged current, planned or pending, hosting and log processing acknowledged, SECURITY.md retention targets only, and references to Law 91/2025/QH15, Decree 356/2025/NĐ-CP and E-Commerce Law 122/2025/QH15 on chinhphu.vn without a compliance claim.
  - Shared `PageHero`, `Toc`, `PendingField`, `inquiry/` (panel, channel links, composer frame, copy component, campaign hook), page metadata with Open Graph (no URL, image or structured data) and root Open Graph defaults. The sticky bar now also shows on `/docs` and `/b2b`.
- **Results.**
  - `npm run typecheck`, `npm run lint`, `npm run build` and `npm run worker:check` pass.
  - `npm test`: Node 211/211 (adds `b2b-inquiry`, `brand-preview`, `supporting-content` and the allowlist cases in `inquiry`) and workerd 19/19.
  - `npm run test:e2e`: 180 passed, 26 skipped by design. New `supporting-pages.spec.ts` covers routes, titles and Vietnamese Open Graph, docs anchors on rail and disclosure, deep links, cross-page navbar and footer links, `/manage`, brand preview typing, diacritics, the 24-character cap, long names inside the card and reset, B2B message content, quantity validation, campaign allowlist, clipboard success and refusal fallback, the closed state, no requests, popups, storage or cookies, the privacy draft and pending fields, and the sticky bar rule. The layout sweep adds the three pages at all eight widths (overflow, 44 px targets, footer clear of the sticky bar). Two failures in the first full run were a test that expected the storefront navbar on `/manage`; the test was corrected.
  - `npm run test:e2e:channels -- --screenshots`: 8/8, including the `/b2b` channel button and no automatic contact, then the normal export was rebuilt.
  - The `localhost:8787` preview was restarted after the last build. All routes and `/_next/static` assets return 200, the served CSS hash matches `out/`, and the HTML has no synthetic channel. In Chrome at 1440 and 390 px: no console messages, same-origin requests only, real clipboard copy, brand preview, docs disclosure anchor, menu navigation to `/#pricing` below the navbar, `/privacy` without the sticky bar and no overflow.
  - Firefox and WebKit smoke tests were not run: only Chromium is installed for Playwright here.
- **Visual review.** `tests/visual/supporting.spec.ts` writes `artifacts/screenshots/slice-2d/` (gitignored): every width for each page plus the docs disclosure and anchor, brand long name and diacritics, composer error and manual copy, and the channel state. Review fixes: the iPhone drawing implied the camera is the antenna, a table-of-contents label wrapped, a PIN caption ran off the drawing, the docs H1 took three lines at 360 px, brand text reached the diagonal trace, the example name wrapped at 1024 px, the B2B H1 broke into four lines at 1024 px, a spec list wrapped mid-phrase, and the use-case trace left large gaps on desktop.
- **Outstanding operator information.** Operator name, business registration, address, official contact, data-request and report channels, response time, provider log retention, backup retention, card retirement procedure, chat sales retention, data location and processors. All are visible `Chờ xác nhận` fields on `/privacy`.
- **Slice 7.** Replace those fields with verified details, legal review of the draft, service terms, reporting and suspension, real B2B inquiry handling, and recheck every supporting-page claim against hardware and operator policy.
- **Hardware validation still needed.** Tap position, case and acrylic effects on the pilot phones, QR scans after assembly, LED behaviour, and feasibility of every proposed B2B customisation (silkscreen or ENIG branding, solder-mask colour near the antenna, per-card names, packaging).
- **Known limitations.** Not checked: real devices, in-app browsers, Safari, Firefox, screen readers and measured contrast. The B2B preview fits text by estimate and compresses with `textLength` if needed. `PcbCardArt` can render only once per page. The visible drafting date is fixed in `src/content/privacy.ts`.
- **Next item.** Slice 3 · Data and issuance.

Slice 3A handoff, 2026-12-14 · Windows 10, Node 24.11.0, SQLite 3.50.4 (Node), workerd D1 (Miniflare), Wrangler 4.173.1. Local synthetic data only. No remote migration, deployment, commit or push. The preview database `.wrangler/state` was not migrated; the e2e state `.wrangler/e2e-state` now has 0002 (its web server applies migrations).

- **Built.** `migrations/0002_manufacturing_and_lifecycle.sql` (4 tables, 7 columns on `cards`, 3 indexes, 31 triggers, 10 event kinds); `migrations.lock.json`; `scripts/migrations-lock.mjs` (`npm run db:lock`) and `scripts/verify-migrations.mjs` (`npm run db:verify`); `shared/{card-state,dto,manufacturing,manifest}.ts`; `worker/db/{d1,rows,credentials,cards,sessions}.ts`; `tests/fixtures/cards.ts`; `tests/support/{sql-runner,node-sqlite,schema-cases}.ts`; tests `unit/{schema,migrations-lock,manufacturing}`, `worker/{schema,migrations,repository}`; ESLint import boundaries; a second Vitest D1 binding `MIGRATION_DB`.
- **Docs changed.** DATABASE (cumulative reference, lifecycle and events, manifest, migration policy, write contract, verification), SPEC (lifecycle in the state model), API (issuance gate, resolver row, offline operator actions), SECURITY (batches, uncertain imports, events, retirement), HARDWARE (internal pre-issuance check replaces the public unclaimed screen; retired IDs), ARCHITECTURE (data layer record) and this file.
- **Results.** `npm run typecheck` and `npm run lint` passed. `npm test` passed: Node 238/238 and workerd 35/35. The 151 ordered schema cases and the 49-cell lifecycle matrix gave identical results on migrations 0001–0002 and on the DATABASE.md reference in Node, and passed on local D1. The structure comparison (PRAGMA columns, foreign keys, indexes, trigger and table text, seed rows) matched. The 0002 precondition refused existing UNCLAIMED, ACTIVE and LOST cards and sessions, leaving schema and data unchanged, in Node, through the Vitest loader and through `wrangler d1 migrations apply --local`; a late failure rolled back on all three. `npm run db:verify` passed 20/20 in temporary directories. Repository tests covered the issuance gate on every owner, session and resolver path, retirement mid-session, stale revisions with two concurrent writers, reasons for refused writes, suspension rules, consent timestamps, wipe and PIN-change revocation, delayed counter writes, cross-card isolation and DTO keys. `npm run build` passed. `npm run worker:check` passed at 8.93 KiB (unchanged: no route imports the data layer yet). `npm run test:e2e` passed 180 with 26 skipped by design. `npm run test:e2e:channels` passed 8/8 and rebuilt the normal site. The preview on 8787 was restarted after the last build: all routes and 12 assets returned 200, Chrome showed the styled page with no console messages, and `/api/health` returned ok.
- **Changed from the proposal.** Lifecycle changes go only through event inserts that triggers apply (the proposal had direct updates plus events). Event kinds became a reference table. QA has its own columns, a failure overrides an earlier pass, and quarantine clears a pass. Uncertain imports are never voided automatically. Sessions need an ISSUED card at its current epoch in the database itself. The precondition covers all cards and sessions, not only ACTIVE and LOST. The checksum file is `migrations.lock.json` at the root, not inside `migrations/`.
- **Open risks.**
  - Triggers can be bypassed by anyone who can drop them; the guarantee holds against application and operator SQL, not a database administrator.
  - The 0002 precondition error reads `malformed JSON` because SQLite has no `RAISE` outside triggers; DATABASE.md documents it.
  - D1 refuses long GLOB patterns that Node SQLite accepts; keep patterns short and keep the D1 test run.
  - Remote D1 behaviour (trigger support, migration transactions, limits) is still unverified.
  - The manifest hash is checked by tooling, not SQL, because SQLite has no SHA-256 function.
  - Retirement does not clear `issued_at` or the QA record, by design, for audit.
- **Next item.** Slice 3B · local synthetic issuance and batches.
