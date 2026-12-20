# Development roadmap and release gates

As of 2026-12-15 slices 1 and 2 (2A, the Signature card redesign, 2B, 2C and 2D), slices 3A, 3B and 3C, and slice 4 are verified locally. The slice 5 software flow is also verified locally, and its checkbox waits for the disposable-unit QR and NFC test. 3B through 5, the staging preparation and the staging synthetic-card workflow are committed locally (not pushed). As of 2026-12-19 Bio, vCard and Lost from slice 6 are verified locally and uncommitted; VietQR is not built. Continue with staging and hardware checks for slices 5 and 6, or with VietQR. A checkbox means verified work. Record evidence and remaining blockers with each completed slice.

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
  - [x] **3B · Local synthetic issuance and batches** — `scripts/operator/` (Node only, run directly through native type stripping with explicit `.ts` imports; no `tsx`). The tooling covers:
    - CSPRNG card IDs and PINs, scrypt-v1 verifiers with a synthetic pepper, and manifest v1.
    - An atomic import into an isolated local D1 (`.wrangler/operator-state`).
    - Reconciliation with explicit batch ID, purpose, identity, manifest and credential checks before `assessImport`.
    - A public SYNTHETIC manufacturing CSV with `.invalid` test URLs, and AES-256-GCM sealed import material and activation inserts outside the repository.
    - The pilot cap of 100, and refusal of `--remote`, non-synthetic purposes and protected databases.
    - An optional dev seed.

    Verified locally 2026-12-14; see the slice 3B handoff below and [OPERATOR](OPERATOR.md).
  - [x] **3C · Manufacturing workflow and integration tests** — QA, issue, quarantine, suspend and retire tooling over `operator_events`; incomplete-import and void drills; replay and reprint attempts; a local `wrangler d1 export` restore rehearsal; operator runbook in SECURITY and HARDWARE; end-to-end synthetic batch → ISSUED with Worker route regression. Delivered as:
    - `operator:{qa,issue-card,quarantine,suspend,unsuspend,retire,void,complete,cards}` over the existing event kinds, with reviewed reason codes, idempotent repeats and outcomes decided by read-back.
    - `operator:drill` (incomplete import, uncertain import, uncertain event) and `operator:complete --after-review`.
    - `operator:rehearse-restore` in a separate temporary state.
    - The [operator runbook](RUNBOOK.md), linked from SECURITY and HARDWARE.
    - A workerd test that drives a batch to ISSUED and checks `/t/{id}` stays the generic 404.

    Verified locally 2026-12-14; see the slice 3C handoff below. Reprints are covered only by procedure: no command prints or reprints inserts, and a retired card's PIN no longer verifies.
- [x] **4 · Authentication** — Verification, throttling, session restore, logout, PIN rotation, origin checks. Test separate owners and concurrent requests, expiry and leading zeroes. Verified locally 2026-12-15 on synthetic cards; see the slice 4 handoff below. The static export was built through `npm run build:isolated` because the normal build is blocked by folder permissions. Staging (scrypt under load, real `CF-Connecting-IP`, HTTPS cookies, other browsers) is still open, so authentication is not production-ready.
- [ ] **5 · First working tag** — Unclaimed → login → consent → activate → 302 → update → wipe → setup. Test QR and NFC on a disposable unit, ensure no stale reads, cross-card writes or lingering sessions. Software flow verified locally 2026-12-15 in Chromium with synthetic cards; see the slice 5 handoff below. Still open: the QR and NFC test on a disposable unit, which needs an HTTPS host the phone can reach, and real browsers.
- [ ] **6 · Bio and Lost** — Profile, vCard, optional offline VietQR, emergency call and restoration. Test stale subresources, blocked links, copy failure and lost phone removal.
  - [x] **6A · Bio, vCard and Lost** — Verified locally 2026-12-19 in Chromium with synthetic cards; see the slice 6A handoff below. Real phones are still open.
  - [ ] **6B · VietQR** — Offline encoder, reviewed bank catalog, bank consent, PNG and copy fallback. Needs a QR package approved by the owner, then checks in real banking apps and the privacy review before it is enabled.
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
| Issuance | Production batch tooling and key custody (3B covers synthetic batches only), private print process, working resolver, approved operator and support procedure. The database gate (lifecycle, events, manifest) exists since 3A. | Disposable test cards only |
| Enabling VietQR | Offline encoding validated across supported banks, opt-in and privacy reviewed | Keep optional section disabled |

| Pro analytics | Privacy decision: DATABASE.md forbids a per-visit table; at most aggregate daily counters | No analytics tables or tracking |
| Pro lead capture and CSV export | Privacy and legal review: it stores visitor data, which the privacy draft does not cover | Not built; no visitor data stored |
| Business teams | Product decision: team management needs accounts, which conflicts with the account-free model and “no team portal” | Not built; no organisation tables |
| Pro entitlements | Billing decision. Plan: a separate `card_entitlements` table that Basic code paths never read, so Basic keeps working when Pro lapses | No plan column on `cards`, no billing |

## Session handoff

Daily summaries: [2026-12-14](handoff/2026-12-14.md), [2026-12-15](handoff/2026-12-15.md), [2026-12-19](handoff/2026-12-19.md).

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

Slice 3B handoff, 2026-12-14 · Windows 10, Node 24.11.0, Wrangler 4.173.1. Local synthetic data only. No deployment, remote D1, commit or push. `.wrangler/state` (preview, still on 0001) and `.wrangler/e2e-state` were not changed by the operator tooling: their metadata snapshots were identical before and after the demonstration, and a test asserts the same.

- **Built.**
  - `scripts/operator/`:
    - `cli.ts`, `args.ts`, `paths.ts`, `home.ts`, `generate.ts`, `plan.ts`, `sealed.ts`, `artifacts.ts`, `journal.ts`, `assess.ts`, `import.ts`, `reconcile.ts`, `runtime.ts` and `output.ts`
    - `errors.ts`
    - `db/{port,queries,state,local-d1}.ts` and `commands/{batch,inspect,setup,files}.ts`
    - `tsconfig.json`
  - npm scripts `operator`, `operator:{init,plan,import,reconcile,status,list,seed,inserts,cleanup,reset}`, `issue:synthetic` and `preview:seed`.
  - `tests/support/operator.ts` and `tests/unit/operator/{args,generate,plan-artifacts,import-reconcile,isolation,cli-node}.test.ts`.
  - `docs/OPERATOR.md`.
- **Changed.**
  - Explicit `.ts` relative imports in `shared/manifest.ts`, `shared/dto.ts` and `worker/crypto/pin-verifier.ts`.
  - `allowImportingTsExtensions` in `tsconfig.json` and `worker/tsconfig.json`.
  - `tests/tsconfig.json` includes the operator code, and `npm run typecheck` adds the operator project.
  - ESLint boundary for `scripts/operator/`.
  - Docs: DATABASE, SECURITY, ARCHITECTURE, README and this file.
- **Decision.** Node runs the TypeScript tooling natively with explicit `.ts` imports, as approved. Direct `node` imports of `shared/manifest.ts` and `worker/crypto/pin-verifier.ts` failed with `ERR_MODULE_NOT_FOUND` before the change and now load. A test spawns plain `node` for both and for the CLI.
- **Results.**
  - `npm run typecheck` and `npm run lint` pass.
  - `npm test`: Node 344/344 (238 earlier plus 106 operator tests) and workerd 35/35. The operator suite covers:
    - arguments and the 100 cap
    - collisions, retired IDs included
    - leading-zero PINs with real scrypt-v1 round trips
    - manifest determinism
    - sealed-file tampering
    - no secrets in public files or output
    - replay prevention, refused atomic imports, uncertain outcomes and failed reads (never ABSENT)
    - INCOMPLETE and MISMATCH (hash, verifier, count, extra card), wrong observed batch ID, PROTOTYPE purpose, VOID and idempotent RECONCILED
    - protected paths and remote flags
    - a real local D1 run of the CLI in temporary directories
  - `npm run db:verify` 20/20.
  - `npm run build` passes. `npm run worker:check` is 8.93 KiB (unchanged). `out/` and `.wrangler/dry-run` contain no operator markers.
  - `npm run test:e2e` passed 180 with 26 skipped by design. `npm run test:e2e:channels` passed 8/8 and rebuilt the normal site.
- **Demonstration.** `npm run operator:init` then `npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 10` produced B0-1 in `.wrangler/operator-state`:
  - The batch is RECONCILED with purpose SYNTHETIC.
  - All 10 cards are PROVISIONED/UNCLAIMED, scrypt-v1, with no sessions.
  - The events are BATCH_IMPORTED then BATCH_RECONCILED by `op-synthetic`.
  - The import material was deleted after reconciliation. The public CSV and sealed inserts are in `~/.vagalab-operator/synthetic/batches/B0-1/`.
  - `npm run operator:seed` created B0-2 (3 cards) in `.wrangler/dev-seed-state`. Served by `wrangler dev --persist-to` on 8788, its card returned 404 like an unknown ID.
  - The normal preview on 8787 was restarted after the last build: all routes 200, the CSS matches `out/`, `/api/health` ok.
- **Open risks.**
  - The artifact key sits beside the sealed files in the operator home. That is adequate only for synthetic data; production key custody and print handoff are undesigned.
  - The seed uses the operator's synthetic pepper, not the preview's `PIN_PEPPER_V1`, so slice 4 login tests must align them.
  - File modes are advisory on Windows.
  - Linux and macOS are untested.
  - The CLI relies on Wrangler's `getPlatformProxy` and its `v3` persistence layout. Recheck both after Wrangler upgrades; the adapter refuses a missing database rather than creating one.
- **Next item.** Slice 3C · QA, issue, quarantine, suspend, retire and void tooling over `operator_events`, incomplete-import completion and void drills, restore rehearsal and the operator runbook.

Slice 3C handoff, 2026-12-14 · Windows 10, Node 24.11.0, Wrangler 4.173.1. Local synthetic data only. No deployment, remote D1, commit or push. The demonstrations and tests ran in temporary state directories. `.wrangler/state`, `.wrangler/e2e-state`, `.wrangler/operator-state`, `.wrangler/dev-seed-state` and `~/.vagalab-operator/synthetic` were not targeted, reset or deleted. A test checks the protected states' snapshots are unchanged.

- **Built.**
  - `scripts/operator/`:
    - `lifecycle.ts`, `reasons.ts`, `void.ts`, `complete.ts`, `faults.ts` and `restore.ts`
    - `commands/{lifecycle,drill,restore}.ts`
  - npm scripts `operator:{qa,issue-card,quarantine,suspend,unsuspend,retire,void,complete,cards,drill,rehearse-restore}`.
  - Tests:
    - `tests/unit/operator/lifecycle.test.ts` (28) and `restore.test.ts` (4)
    - `cli-lifecycle-node.test.ts` (5, real local D1 through plain `node`)
    - `tests/worker/issuance.test.ts` (4, workerd)
  - `docs/RUNBOOK.md`.
- **Changed.**
  - Operator modules:
    - `errors.ts`: the trigger messages added to the safe database reasons.
    - `db/queries.ts`: card and event reads and the event statements; the import statements split for completion.
    - `db/state.ts`: `runLocalWrangler` and `createEmptyState`.
    - `journal.ts`: a `VOIDED` entry.
    - `commands/inspect.ts`: later lifecycles in `list`; VOID plus a journalled void counts as consistent in `status`.
    - `commands/batch.ts` and `reconcile.ts`: next-step hints.
    - `args.ts` and `cli.ts`: the new commands, flags and help.
  - `package.json` and `isolation.test.ts`: the new commands are also refused against protected states.
  - Docs: OPERATOR, DATABASE, SECURITY, HARDWARE, ARCHITECTURE, README and this file.
- **Decisions.**
  - The tooling uses only the event kinds and triggers of migration 0002; there is no migration 0003.
  - Reason codes are narrowed in tooling, not SQL.
  - A repeat is reported as "no change" and writes nothing. An invalid transition exits 6 and writes nothing.
  - Retirement and void without `--yes` are dry runs.
  - An INCOMPLETE batch may be completed only from its own sealed plan after `--after-review`. A MISMATCH can only be voided.
  - A void is refused once any card was ever issued; such cards are retired one by one.
- **Results.**
  - `npm run typecheck` and `npm run lint` pass.
  - `npm test`: Node 381/381 in 26 files (344 earlier plus 37) and workerd 39/39 in 6 files (35 plus 4). The new tests cover:
    - the full workflow and dry runs
    - duplicate operations
    - invalid transitions, including a stale read refused by the trigger
    - reason codes, lowercase IDs, batch membership and the SYNTHETIC guard
    - replayed events, and import replays after reconcile and after void (exit 6)
    - permanent retirement: the PIN no longer verifies, sessions end, the ID cannot be reinserted, the batch cannot be voided
    - uncertain event and void outcomes
    - all three drills and completion
    - no PIN material in any output
  - `cli-lifecycle-node.test.ts` takes about 1 min 45 s.
  - `npm run db:verify` 20/20.
  - `npm run build` passes. `npm run worker:check` is 8.93 KiB, gzip 3.63 KiB (unchanged). `out/` and `.wrangler/dry-run` contain no operator markers.
  - `npm run test:e2e` was not run: slice 3C changes no route, page or Worker code. The workerd issuance test covers `/t/{id}` for every lifecycle instead.
- **Demonstration.** A manual run on real local D1 used scratch state and home directories, not the existing operator state. It exercised every new command, the three drills, completion, void and the restore rehearsal. In the rehearsal, 8 tables, 6 indexes and 31 triggers matched, every table's rows and `sqlite_sequence` were identical, 5/5 forbidden writes were refused in the restored copy, and the source was unchanged. It took about 10 s. The preview on 8787 was not restarted; its `/api/health` returned 200 and its CSS chunk exists in the new `out/`.
- **Restore findings.** A plain `wrangler d1 export --local` file cannot be executed into an empty database: rows of `cards` reference `operator_events` before that table exists, and data must load before the triggers. The rehearsal exports schema and data separately and reorders them. Stored `CREATE` text keeps CRLF from 0001 on Windows, so the restore must not normalise line endings. Writing the restore unit test also exposed a parser gap: a statement after the last trigger was being absorbed. It was fixed so anything outside a recognised statement is refused.
- **Open risks.**
  - QA records an operator's assertion. The tooling cannot read the chip, QR or insert.
  - `operator:inserts` can still decrypt the inserts of a void batch or a retired card. Those PINs no longer verify after retirement, but nothing blocks printing them.
  - The dev-seed state may hold cards issued by hand; they become resolvable once slice 5 serves `/t/{id}`.
  - The export format and `.wrangler/state` lookup belong to Wrangler and must be rechecked after upgrades. Remote D1 export, Time Travel and restore are unverified.
  - One kept rehearsal workspace with synthetic verifiers, `%TEMP%\vagalab-restore-BlcwNT`, could not be deleted from the session (permission rule); delete it by hand.
  - Linux and macOS are untested. The seed's synthetic pepper still differs from the preview's `PIN_PEPPER_V1`.
- **Next item.** Slice 4 · authentication. Align the seed's synthetic pepper with the preview test secret first.

Slice 3C review fix, 2026-12-14 · Local synthetic data only; migration 0002 unchanged. No commit, push or deploy.

- **Fixed: quarantine of a re-passed card.**
  - Before: a QUARANTINED card whose retest passed (QA PASSED) is issuable. `quarantine` reported `no change` with exit 0, and `issue-card` then issued the card.
  - Now: `quarantine` refuses with exit 6 and records nothing. The message states that the pass was not cleared and that the card can still be issued, and prints `operator:qa --result fail --reason R` with the requested reason.
  - The four quarantine-only codes (`DUPLICATE_UNIT`, `INSERT_DAMAGED`, `PACKAGING_DAMAGE`, `HELD_FOR_REVIEW`) were added to the QA_FAILED list, so every quarantine reason can be recorded as a failed QA.
  - Quarantining a card that is QUARANTINED with QA FAILED, or with no QA, still reports `no change`.
- **Fixed: the uncertain-event drill.** It records QA_FAILED (`SYNTHETIC_DRILL`) instead of QA_PASSED, so the card is left QUARANTINED and not issuable. It refuses any card that is not PROVISIONED without QA in a RECONCILED batch before writing anything. Afterwards it checks the real database and exits 1 if the card could still be issued.
- **Tests.** `lifecycle.test.ts` gains the full sequence as a regression test: fail, retest pass, refused quarantine (also as a dry run, and refused by the trigger when the event is sent directly), failed QA, issue refused by the tool and by the database, fresh pass, issue. It also adds a check that every quarantine reason is a QA failure reason, plus new decision-table rows. The drill tests now expect the card to be held.
- **Results.** `npm run typecheck` and `npm run lint` pass. `npm test`: Node 383/383 and workerd 39/39 on the passing run. `npm run db:verify` and `npm run worker:check` (8.93 KiB) pass.
- **Blocked by file permissions.** `npm run build`, and therefore `npm run test:e2e`, fail with `EPERM` on this account. `.next`, `out` and `test-results` were created by a sandboxed session as `CodexSandboxOffline`, and the non-elevated account cannot delete them. The fix needs an elevated shell; see the [handoff](handoff/2026-12-14.md).
- **Intermittent.** Three runs of `npm test` failed before any test ran: Vitest reported "failed to find the runner" for every Node file. The tests passed again minutes later without any change. The trigger is unknown; Vitest's cache is owned by this account.

Slice 4 handoff, 2026-12-15 · Authentication, sessions and owner access. Local synthetic data only; migrations 0001 and 0002 unchanged, no new migration. No commit, push or deploy.

- **Worker.**
  - Routes: `POST /api/auth/verify-pin`, `GET|HEAD /api/auth/session`, `POST /api/auth/logout`, `GET|HEAD /api/cards/{id}` (read-only owner DTO, needed for the revision) and `POST /api/cards/{id}/change-pin`. `PUT /api/cards/{id}` answers 405 and `/wipe` answers 404 until slice 5.
  - Modules: `worker/auth/*`, `worker/http/request.ts`, `worker/db/limits.ts` and `worker/scheduled/purge.ts`, plus an hourly cron in `wrangler.jsonc`.
  - Decisions are recorded in [API](API.md#implemented-in-slice-4) and [SECURITY](SECURITY.md#slice-4-implementation-local-synthetic).
- **Portal.** `/manage` is a client app (`src/components/portal/`). It provides:
  - Session restore and a sign-in card with card ID and a masked PIN (numeric keypad, show/hide, paste clean-up).
  - Generic errors, a rate-limit wait, a signed-in placeholder (card ID, status, suspension notice, session end), logout and change PIN.
  - Expiry and back/forward-cache rechecks, and a `?cardId=` that only pre-fills. A link for another card offers logout and never switches cards.
  - No browser storage; an ESLint rule forbids it in the portal.
- **Fixed while testing.**
  - `worker/index.ts` exported `PURGE_BATCH` and `purgeExpired`. workerd treats every named export of the main module as an entrypoint and refused to start (`Incorrect type for map entry 'PURGE_BATCH'`). The Vitest pool did not show this. The helpers moved to `worker/scheduled/purge.ts`, and a test now asserts that the entry module exports only `default`.
  - The IPv4 limiter source now validates octets.
- **Local integration.** `npm run test:e2e:auth` (`scripts/e2e-auth.mjs`, `playwright.auth.config.ts`):
  - Creates a temporary operator home and isolated D1 under `%TEMP%`, and issues a synthetic batch through the real operator CLI (init → issue → inserts → qa → issue-card → suspend → retire; one QA-failed and one provisioned card).
  - Writes a preview config on the operator database ID, with a `.dev.vars` holding that batch's synthetic pepper and a fresh limiter key.
  - Runs two `wrangler dev` instances (8789, 8790) on the same database, then deletes the directory.
  - `--serve` keeps one instance up for manual testing. This resolves the seed-pepper mismatch noted in 3C: the preview gets the pepper of the batch it serves.
- **Results (all on 2026-12-15, this account).**
  - `npm run typecheck`, `npm run lint`, `npm run db:verify` and `npm run worker:check` (40.19 KiB, gzip 11.28 KiB) pass.
  - `npm test`: Node 383/383 in 26 files and workerd 162/162 in 9 files (39 earlier plus 123: `auth.test.ts` 56, `change-pin.test.ts` 14, `auth-units.test.ts` 53). No "failed to find the runner" this session.
  - `npm run build` **fails** with `EPERM: unlink E:\VagaLab\.next\build\chunks\node_modules_0jf_ixd453tpk._.js` (exit 127). Same cause as before; see the handoff. `npm run test:e2e` and `npm run test:e2e:channels` depend on it.
  - Same suites through the isolated build: `npm run test:e2e:isolated` gave 180 passed and 26 skipped. `npm run test:e2e:channels -- --isolated` gave 8 passed. `npm run test:e2e:auth -- --isolated` gave 15 passed and 1 skipped (the multi-instance check runs once). Every run exited cleanly with its ports freed; no teardown hang.
- **Verified in the browser (Chromium, 360 and 1280 px).**
  - Sign-in, restore after reload, change PIN, old cookie and old PIN refused, new PIN, and logout with back navigation.
  - The `__Host-` Secure HttpOnly SameSite=Lax cookie is accepted on `http://localhost`, and storage and `document.cookie` stay empty.
  - One generic message for a wrong PIN and for unknown, quarantined, provisioned and retired cards.
  - The sixth attempt gets 429, the wait message and a disabled button.
  - A link for another card does not switch cards, and a cross-card API read gets 404.
  - A suspended card signs in with a notice. An ended session clears the view.
  - Keyboard-only sign-in with focus on errors, 44 px targets, and no horizontal overflow at 360 px.
  - Two instances on one database: exactly 5 PIN checks, then 7 × 429.
- **Open risks.**
  - **Deliberate lockout:** the card ID is public, and anyone can spend a card's 5 checks per 15 minutes. There is no monitoring.
  - Response timing is not measured; the database reads differ.
  - Locally, `CF-Connecting-IP` is client-controlled, so per-IP limits are only meaningful behind Cloudflare.
  - Staging still needs: scrypt-v1 benchmark under concurrency, HTTPS cookies, Safari and the Zalo, Facebook and TikTok in-app browsers.
  - A visible tab keeps showing its data after another tab logs out, until its next request or visibility change.
  - The Vitest runner flake is not reproduced but also not explained.
- **Next item.** Slice 5 · first working tag.

Slice 5 handoff, 2026-12-15 · First working tag (software). Local synthetic data only. No new migration. No commit, push or deploy.

- **Worker.**
  - `PUT /api/cards/{id}`: SAVE with REDIRECT only. Other actions and BIO get 422; nothing is saved.
  - `POST /api/cards/{id}/wipe`: the current PIN goes through the shared limiter, with `confirm: true`.
  - `GET|HEAD /t/{id}`: setup 302, or a revalidated 302 to the destination. Everything else is the generic 404; a D1 failure is 503.
  - Open counter: incremented in `waitUntil`, guarded by the revision served.
  - Rules are in [API](API.md#implemented-in-slice-5) and [SECURITY](SECURITY.md#slice-5-implementation-local-synthetic).
- **Shared.** `shared/destination-url.ts` holds the destination policy and the consent version `v1`. It is used by the Worker and by the portal preview. Unit tests cover 56 cases, including IDN, encoded, trailing-dot, credential, port, IP, reserved-suffix, own-domain and invisible-character inputs.
- **Portal.**
  - Status, public URL, open count (with its best-effort meaning) and a test link when active.
  - A destination editor with a live canonical preview and the publication consent, as well as the saving, saved, validation, offline and conflict states. The draft stays in memory, and reloading is a deliberate action.
  - A suspended notice, a planned-features note for Bio, VietQR and Lost, and a separate wipe section that lists what is removed and what stays.
- **Fixed while testing.**
  - On-blur validation moved the Save button under the pointer. Errors now show only after a save attempt.
  - The view no longer steals focus.
  - A local 503 was diagnosed as `SQLITE_BUSY` between two `wrangler dev` instances. A fixed failure class is now logged, and the multi-instance limiter test runs in its own project and tolerates a fail-closed 503.
- **Tests added.**
  - `tests/worker/redirect-flow.test.ts` (29), covering:
    - the activation, redirect, edit, count and wipe flow;
    - validation and consent;
    - unknown keys and actions;
    - Origin, expired, revoked and cross-card sessions;
    - concurrent saves (exactly one wins);
    - concurrent PIN change and wipe (exactly one wins);
    - wipe refusals, suspended cards and the public 404s;
    - a stored destination that fails revalidation;
    - D1 failures (503), HEAD and DTO privacy.
  - `tests/e2e-auth/redirect-flow.spec.ts`: the 15-step synthetic flow in two browser sizes. All non-localhost requests are aborted, and redirects are read with `maxRedirects: 0`.
  - An editor and wipe UX test.
  - `issuance.test.ts` now expects the setup 302 for ISSUED cards.
- **Results, final run on 2026-12-15 (this account).**
  - `npm run typecheck`, `npm run lint` and `npm run db:verify` pass.
  - `npm run worker:check` passes at 53.00 KiB (gzip 14.07 KiB).
  - `npm test`: Node 439/439 in 27 files, workerd 191/191 in 10 files.
  - `npm run build` **fails** with the same EPERM on `.next\build\chunks\node_modules_0jf_ixd453tpk._.js` (exit 127), so plain `npm run test:e2e` and `npm run test:e2e:channels` stay blocked.
  - `npm run test:e2e:auth -- --isolated` gave 19 passed, and the leak check passed. Ports 8788–8790 were free afterwards. There was no teardown hang.
  - Earlier in the session, after the last code change: `npm run test:e2e:isolated` gave 180 passed and 26 skipped, and `node scripts/e2e-channels.mjs --isolated` gave 8 passed. `test:e2e:auth -- --isolated` passed three consecutive times. No "failed to find the runner" this session.
- **Not verified.** Remote D1, deployment, real NFC tags, the LED, QR on phones, Safari and in-app browsers, staging crypto timing.
- **Open risks.** See the [2026-12-15 handoff](handoff/2026-12-15.md#known-risks): deliberate lockout, local SQLite contention, structural-only URL checks with no blocklist or report channel, and counter accuracy.
- **Next item.** Staging and a disposable unit for slice 5's hardware check, then slice 6 · Bio and Lost.

Review and staging preparation, 2026-12-15 · Slices 3B–5 reviewed. Staging prepared for review, with nothing created, migrated or deployed.

- **Fixed.** `operator:inserts` decided from local files alone, so it could decrypt the PINs of a VOID batch or a RETIRED card for printing. It now reads the isolated database (`--state`) first:
  - A missing batch exits 4, and an unreconciled one exits 5.
  - A VOID or non-SYNTHETIC batch exits 3.
  - RETIRED cards, and cards the database does not have, are left out.

  Regression tests are in `cli-lifecycle-node.test.ts` and `plan-artifacts.test.ts`. `scripts/e2e-auth.mjs` and `cli-node.test.ts` now pass `--state` explicitly, so neither can read the default operator state.
- **Re-checked, no change needed.**
  - Quarantine regression: test present and passing.
  - Session, Origin, revision and epoch guards in `worker/routes/cards.ts`.
  - The `/t` resolver.
  - Concurrent save, wipe and PIN-change tests.
- **Staging.**
  - New files: `wrangler.staging.jsonc` (placeholders), `scripts/staging-preflight.mjs` with `npm run staging:preflight` (offline) and its test, `npm run staging:dry-run`, and [STAGING](STAGING.md). STAGING covers separation, setup, migrations, secrets by name, smoke tests, NFC/QR URL, rollback, costs from the official pages, and decisions S1–S9.
  - The preflight fails today, by design: the D1 ID is a placeholder, and the export is stale because `npm run build` cannot run.
- **Results (this account).**
  - `npm run typecheck`, `npm run lint`, `npm run db:verify`, `npm run worker:check` and `npm run staging:dry-run` pass. Both bundles are 53.00 KiB, gzip 14.07 KiB.
  - `npm test`: the first run had 1 failure, the plan-artifacts test that relied on the old inserts behaviour. After updating it, Node passed 449/449 in 28 files and workerd 191/191 in 10 files. No "failed to find the runner" error occurred.
  - `npm run build` and `npm run test:e2e` **fail** with the same EPERM on `.next\build\chunks\node_modules_0jf_ixd453tpk._.js`.
  - Through the isolated build: `test:e2e:isolated` gave 180 passed and 26 skipped, `e2e-channels --isolated` gave 8 passed, and `e2e-auth --isolated` gave 19 passed with the leak check passing. Ports were freed afterwards, and there was no teardown hang.
- **Next item.** The owner decides S1–S9 in [STAGING](STAGING.md). An administrator fixes the build folders. Then come the first staging deployment and the disposable-tag test.

Staging synthetic cards, 2026-12-15 · `operator:staging-sql` implemented and tested locally. Nothing remote was created, contacted or migrated, and nothing was committed.

- **Design.** A staging operator home (`init --target staging`, explicit `VAGALAB_OPERATOR_HOME`) owns the staging-only pepper. Its batches live in `.wrangler/staging-operator-state` and always use `https://staging.vagalab.vn`. Home and state targets must match for plan, import and issue. `operator:staging-sql` writes one reconciled SYNTHETIC batch (at most 20 cards, none RETIRED, no owner data) as plain INSERTs that replay the batch's event history through the 0002 triggers. The file goes outside the repository with mode 0600, never overwrites, and carries no PIN, pepper or URL. It is then rehearsed on a fresh local D1: apply, compare every row and credential, apply again (refused), compare again. Details in [STAGING](STAGING.md#synthetic-cards-on-staging).
- **Tests.** `tests/unit/operator/staging.test.ts` (17, SQLite) covers wrong purpose, VOID, RETIRED, incomplete and uncertain imports, missing batch, wrong pepper, local home, operator or preview state, `--remote`, overwrite, output in the repository, local, invalid and production URL bases, an edited plan, a failed rehearsal and every prefix of an interrupted apply. `tests/unit/operator/cli-staging-node.test.ts` (2) runs the CLI on real local D1 and checks that the protected `.wrangler` databases are unchanged.
- **Isolated build.** `npm run staging:dry-run:isolated` dry-runs the staging config against `.build/site/out` (53.09 KiB; the code is identical to the normal bundle apart from path comments). It is suitable for a dry run only; decision S10 keeps the real deploy on a normal build. `staging:preflight -- --assets .build/site/out` reads that export as fresh.
- **Results.** `npm run typecheck`, `npm run lint`, `npm run db:verify` (20/20) and `npm run worker:check` (53.00 KiB, gzip 14.07 KiB) pass. `npm test`: Node 468/468 in 30 files, workerd 191/191 in 10 files, with no "failed to find the runner" error. `npm run build` still **fails** with EPERM on `.next\build\chunks\node_modules_0jf_ixd453tpk._.js`, so plain `test:e2e` and `test:e2e:channels` were not rerun; no route, page or Worker code changed in this step. `staging:dry-run:isolated` and the preflight against the isolated export ran as described above; the preflight's two placeholder D1-ID checks fail by design.
- **Untested remote steps.** `wrangler secret put` from standard input, `d1 execute --remote --file` and its atomicity, the read-only checks, and a staging sign-in. New decisions S10–S12 (deploy build, post-export card events, custody).

Staging-SQL review fix, 2026-12-15 · Nothing remote, nothing committed.

- **Fixed.** `operator:staging-sql` wrote the output file before the rehearsal and deleted it only when the rehearsal returned problems. An exception, a failed rehearsal-database setup or a cleanup failure could leave an unverified file at the output path. Now:
  - The SQL is rehearsed from a private copy marked `UNVERIFIED-do-not-apply.sql` beside the output.
  - It is published by hard link (atomic, never overwriting) only after the rehearsal passed and its database was removed.
  - No line names a file or says it is ready before `PASSED`. Every failure path exits 5 with the output path unwritten, and a file that appears meanwhile is left untouched (exit 6).
  - 8 regression tests in `staging.test.ts`, plus a leftover check in `cli-staging-node.test.ts`.
- **Partial apply guidance** in [STAGING](STAGING.md#applying-to-staging-remote-untested-operator-only-after-s1s9) rewritten:
  - No replay and no atomicity assumption. Decisions come only from successful read-only queries; an apply is never retried automatically.
  - Local evidence is stated as local: a failing file left no partial change on a local D1 probe, and prefixes are tested on SQLite.
- **Pepper handoff bytes.** Measured locally with a capture program in place of Wrangler:
  - Git Bash `<` and PowerShell `cmd /c … <` deliver the exact 65 bytes.
  - The earlier Windows PowerShell 5.1 pipe form appends `\r\n`.
  - STAGING now documents the `cmd /c` form. Wrangler's `trimEnd` (public source only) and the Worker's tested trimming make the extra bytes harmless; PowerShell 7 and the real `secret put` are untested.
- **Results.** `npm run typecheck` (after a type-only fix to the new tests), `npm run lint`, `npm run db:verify` (20/20) and `npm run worker:check` (53.00 KiB, gzip 14.07 KiB) pass. `npm test`: Node 478/478 in 30 files, workerd 191/191 in 10 files. One targeted Vitest run failed with "failed to find the runner" before any test ran and passed on retry; the cause is still unknown. `npm run build` still **fails** with EPERM on `.next\build\chunks\node_modules_0jf_ixd453tpk._.js`, so `test:e2e` and `test:e2e:channels` were not rerun; no route, page or Worker code changed.

Slice 6A handoff, 2026-12-19 · Bio, vCard and Lost. Local synthetic data only. No new migration or dependency. No commit, push or deploy. Summary in the [2026-12-19 handoff](handoff/2026-12-19.md).

- **Worker.**
  - `PUT /api/cards/{id}` accepts SAVE with BIO, LOST_ON and LOST_OFF on the repository functions that exist since slice 3A.
  - `/t/{id}` serves the Bio and Lost pages, and `/t/{id}/contact.vcf?v={revision}` the vCard (`worker/templates/card-pages.ts`, `worker/vcard.ts`).
  - Validation is shared with the portal: `shared/bio.ts` and `shared/phone.ts`. Rules are in [API](API.md#implemented-in-slice-6) and [SECURITY](SECURITY.md#slice-6-implementation-local-synthetic).
- **Portal.** `content-editor` replaces `destination-editor`: one save flow for Redirect and Bio, with a preview, a replace confirmation and consent. `lost-section` turns Lost on, replaces the details and turns it off.
- **Test harness.** `VAGALAB_AUTH_PORT` moves the auth E2E ports, so it can run beside a `--serve` preview.
- **Not built: VietQR (6B).** Installing a QR encoder was denied in this session. Bank details are refused by the API and never rendered.
- **Results (Windows 10, this account).**
  - `npm run typecheck`, `npm run lint` and `npm run db:verify` pass. `npm run worker:check` passes at 67.35 KiB (gzip 17.79 KiB).
  - `npm test`: Node 514/514 in 32 files, workerd 200/200 in 11 files. New: `bio`, `bio-draft` and `bio-lost`. After the avatar fix below, workerd (200/200), typecheck and lint were rerun; the full Node suite was not, only `bio.test.ts`.
  - `npm run test:e2e:auth -- --isolated --no-build` on ports 8799 and 8800: 23 passed, leak check passed. The new `bio-lost.spec.ts` runs at 360 and 1280 px.
  - `npm run test:e2e:isolated -- --no-build`: 180 passed, 26 skipped by design. It ran before the avatar fix, which touches only the Worker page stylesheet.
  - Covered: stale and malformed vCard revisions after an edit, mode change, Lost and wipe; refused and later-blocked links; escaping; a failed save while offline; removal of the phone after LOST_OFF and wipe; concurrent LOST_ON; suspended cards.
- **Fixed while testing.** The Bio page showed the initials left of centre. A browser test now checks the alignment.
- **Not run.** `npm run build`, `npm run test:e2e` (the build folders were not retried) and `npm run test:e2e:channels` (no change to the inquiry pages).
- **Not verified.** vCard import on iOS and Android, a real call from the Lost page, Safari, in-app browsers, screen readers, remote D1.
- **Next item.** The owner's decision on the QR package for 6B, and staging plus real phones for slices 5 and 6.

UI, light mode and English, 2026-12-19 · Requested by the owner. Local synthetic data only. No new migration or dependency. No commit, push or deploy.

- **Public card pages.** Bio and Lost are redesigned ([DESIGN_SYSTEM](DESIGN_SYSTEM.md#portal-and-checks)). Still no scripts; light or dark follows the device, and `?lang=en` shows VagaLab's labels in English.
- **Portal.** `/manage` has a card-like header, a wide editor with a preview that mirrors the public page, and panels for Lost, PIN and wipe.
- **Light mode.** A header switch on every static page; dark stays the default.
- **English.** Five pages under `/en`. Vietnamese keeps its URLs and is the default.
- **Fixed while testing.** The signed-in portal overflowed by 78 px at 360 px (new layout). On `/b2b`, the first use case was pulled against the intro text and the timing label sat beside its select (both older).
- **Results (Windows 10, this account).**
  - `npm run typecheck`, `npm run lint` and `npm run build:isolated` pass. `npm run worker:check` passes at 74.03 KiB (gzip 20.02 KiB).
  - Node 533/533 in 33 files, workerd 202/202 in 11 files. New: `localized.test.ts` (same structure in both languages, nothing untranslated, no forbidden claims in English) and Worker language tests.
  - `test:e2e:isolated`: 206 passed, 26 skipped by design. New: `theme-language.spec.ts` (no flash, storage empty when dark, 4.5:1 text contrast in light on the five Vietnamese pages, language links, `/en` without overflow).
  - `test:e2e:auth` on ports 8799 and 8800: 23 passed. `e2e-channels --isolated`: 8 passed.
  - Screenshots in both themes and languages at 360, 390 and 1280 px were inspected by eye.
- **Not run.** `npm run build` and `npm run test:e2e` (the root build folders were not retried).
- **Not verified.** Real phones, Safari, in-app browsers, screen readers, and a review of the English texts by the owner, the privacy page above all.
