# VagaLab.vn — Technical, Architecture & UX/UI Specification (Claude Code Blueprint)

> **Historical transcript of Rev 1.0 · 2026-12-13.** Preserve as product history. The instructions, settings, pricing claims and example code below are archived. For implementation start with [the current spec](../SPEC.md) and [Claude instructions](../../CLAUDE.md).

> Transcribed from the adjacent Word file. Headings, tables, spacing and fences restored. Removed export markers and a stray letter before CREATE TABLE.

**SYSTEM SPECIFICATION & EXECUTION CONTRACT • PRODUCTION REV 1.0**

## 1. Executive Summary & Strategic Purpose

- Brand & Domain: VagaLab.vn (Independent Micro-Hardware & PCB Art R&D Studio).
- Flagship Product (Phase 1): ENIG Gold-Plated Matte Black PCB Art Keychain & Smart Business Card featuring a passive 13.56 MHz NFC IC (NTAG213 / ST25DV04K), a battery-free near-field energy-harvesting SMD LED (illuminates automatically on phone tap), optional protective epoxy coating or UV-printed acrylic sandwich casing, and a laser/silkscreen QR code backup on the reverse side.

#### Core Architectural Strategy ("2-in-1 Hybrid Platform")

- Hardware Showcase & Social-Commerce Conversion Funnel (/): A high-craft, mobile-first landing page designed for traffic arriving from TikTok and Facebook Reels ("Building in Public" content). In Phase 1, the storefront intentionally omits an automated shopping cart and online payment gateway, funneling retail buyers and B2B leads directly to Zalo and Messenger with pre-filled order context. This maximizes trust-based conversion while avoiding Vietnam Ministry of Industry and Trade (MoIT) e-commerce notification overhead at launch.
- Zero-Latency Dynamic NFC Redirect & Anonymous Card Portal (/t/[cardId] & /manage): Because iOS restricts browser-based Web NFC writing and third-party NFC apps create friction for end users, every VagaLab unit is factory-encoded and password-locked with a permanent static URL (https://vagalab.vn/t/{cardId}). Owners update their target destination, switch between operational modes (Direct Redirect, Bio + VietQR, Lost & Found), or wipe their personal data anytime via /manage using the physical Card_ID and Secret_PIN printed on their activation insert—requiring zero account sign-up.

## 2. Tech Stack & Zero-Cost Edge Infrastructure

- Frontend Framework: Next.js 15+ (App Router), React 19, TypeScript (strict: true).
- Styling & UI Primitives: Tailwind CSS v4, shadcn/ui (Radix primitives), lucide-react icons, CSS custom properties for design tokens.

#### Hosting & Edge Compute

- Primary Web App: Vercel (Region: Singapore sin1) utilizing Static Site Generation (SSG) and Incremental Static Regeneration (ISR) for /, /docs, /b2b, and /privacy.
- Edge Redirect & Card Management API: Cloudflare Workers + Cloudflare KV (global edge cache with PoPs in Hanoi and Ho Chi Minh City for ~15–40 ms redirect latency and zero cold starts) paired with Cloudflare D1 (relational SQLite) or Upstash Redis / Neon Postgres (Singapore).
- Security & Cryptography: Web Crypto API (PBKDF2 / SHA-256 with per-card cryptographic salt for PIN hashing, compatible with Edge/Workers runtimes), signed HttpOnly session cookies (jose JWT with HS256), strict URL validation, and anti-phishing domain filtering.

#### Language Policy

- Codebase, types, database schemas, comments, and documentation: Strict English.
- User-Facing UI Copy: Natural, modern Vietnamese, preserving standard hardware/tech terminology in English (PCB, ENIG, NFC 13.56 MHz, vCard, VietQR, Rev 1.0, FR4).

## 3. UX/UI Design System ("Hardware Engineering Studio")

### 3.1 Visual Direction & Brand Personality

- Theme: Dark-mode default (#0B0C0E), tactile, precision-engineered aesthetic modeled after matte-black solder mask PCBs with exposed ENIG gold copper traces and glowing SMD LEDs.
- Target Device Priority: Mobile-first (360px to 430px primary viewport), optimized for in-app browsers (TikTok, Facebook, Zalo) where 80–90% of initial traffic lands, scaling cleanly to tablet (768px) and desktop (1280px+).

### 3.2 Exact Color Tokens (CSS Variables)

Define these tokens in src/app/globals.css and map them in Tailwind theme configuration:

| Token Name | Hex Value | Visual Role & Usage |
| --- | --- | --- |
| --bg-primary | #0B0C0E | Matte Black Solder Mask — global page canvas background |
| --bg-surface | #14161A | Elevated card, modal, and interactive playground container |
| --bg-surface-hover | #1C1F26 | Hover/active state for interactive cards and inputs |
| --border-subtle | #262930 | 1px structural hairlines, dividers, and table borders |
| --accent-gold | #D4AF37 | ENIG Gold — primary CTAs, active tabs, PCB trace highlights |
| --accent-gold-hover | #E5C158 | Hover state for primary gold buttons |
| --accent-gold-muted | rgba(212, 175, 55, 0.14) | Subtle gold badge backgrounds and focus rings |
| --led-amber | #FF4D2D | Field-harvested SMD LED glow during simulated NFC tap |
| --led-green | #22C55E | Active card status indicator and save confirmation |
| --led-red | #EF4444 | Lost Mode emergency banner and destructive Wipe Data action |
| --text-primary | #F3F4F6 | High-contrast off-white headings and primary copy |
| --text-secondary | #9CA3AF | Muted silver-gray body descriptions and labels |
| --text-mono | #D1D5DB | Monospace hardware specs, Card IDs, and technical metadata |

### 3.3 Typography System

- Sans-Serif (--font-sans): Plus Jakarta Sans (fallback Inter, system-ui), loaded via next/font/google with subsets: ['vietnamese', 'latin'].
- Hero H1: 2.25rem (mobile) / 3.5rem (desktop), font-weight: 700, line-height: 1.15, letter-spacing: -0.02em.
- Section H2: 1.75rem (mobile) / 2.25rem (desktop), font-weight: 700, line-height: 1.2.
- Body: 1rem (16px), line-height: 1.6.
- Monospace (--font-mono): JetBrains Mono, loaded via next/font/google.
- Used for: Card_ID badges (8X92A), hardware telemetry tags (13.56 MHz • ISO 14443A • NO BATTERY), pricing figures (149.000đ), and PCB silkscreen labels (VAGALAB REV 1.0).

### 3.4 Signature Hardware Motifs & Micro-Interactions

- PCB Trace Section Dividers: Custom SVG horizontal rules featuring a 1px #262930 line interrupted by a 45° gold trace jog terminating in a circular solder pad (8px diameter, 2px #D4AF37 border, #0B0C0E center hole).

#### Interactive Hero PCB Card ("Simulate NFC Tap")

- A custom vector/SVG PCB keychain illustration showing matte-black FR4 substrate, gold copper spiral antenna traces, QFN/DFN NFC IC footprint, silkscreen markings, and an SMD LED component.
- Tapping the card or clicking the "Chạm thử NFC" button triggers a 1.2s radial glow bloom (box-shadow: 0 0 28px rgba(255, 77, 45, 0.75)) on the SMD LED and slides down a realistic iOS/Android NFC notification pill (vagalab.vn — Chạm để mở hồ sơ).
- Mobile Sticky Action Bar: On viewports < 768px, a compact bottom bar (height: 60px, bg-[#14161A]/95 backdrop-blur-md border-t border-[#262930]) provides instant thumb access to "Đặt trước (Zalo)" and "Quản lý thẻ". All interactive elements maintain a minimum 44px × 44px touch target.

## 4. Sitemap, Page Architecture & Functional Specs

### 4.1 Route Map

- / — Main Product Landing Page & Interactive Hardware Showcase
- /t/[cardId] — Edge Dynamic NFC Tap Resolution Endpoint (Redirect / Bio / Lost Mode)
- /manage — Anonymous Card Activation & Configuration Portal (Card_ID + Secret_PIN)
- /docs — NFC Tap Placement Guide & Troubleshooting (iPhone & Android)
- /b2b — Corporate Tech Swag, Event Badges & Team Card Solutions
- /privacy — Data Minimization & Privacy Policy (Vietnam Decree 13/2023/NĐ-CP compliant)

### 4.2 Page 1: Landing Page (/)

#### Top Navigation Bar

- Brand mark: VagaLab (Plus Jakarta Sans Bold) with a gold via-dot icon.
- Desktop links: Phần cứng (#hardware), Tính năng (#playground), Bảng giá (#pricing), Hướng dẫn (/docs), Doanh nghiệp (B2B) (/b2b).
- Right CTA button: Quản lý thẻ (/manage) with subtle gold border.

#### Hero Section

- Eyebrow pill: REV 1.0 • 13.56 MHz NFC • KHÔNG CẦN PIN in JetBrains Mono.
- Headline: "Móc khóa & Danh thiếp bo mạch PCB — Chạm phát sáng, đổi link không giới hạn."
- Subheadline: "Chế tác từ bo mạch FR4 mạ vàng ENIG lộ đường đồng nghệ thuật. Tích hợp LED tự phát sáng khi chạm điện thoại và nền tảng đổi link trực tuyến không cần cài app."
- Primary CTA: "Đặt trước qua Zalo" (solid #D4AF37, dark #0B0C0E bold text, opens target Zalo URL).
- Secondary CTA: "Nhắn Messenger" (outlined #262930, opens target Messenger URL).
- Visual: Interactive PCB Art Keychain Component with "Chạm thử NFC" trigger.

#### Interactive 4-Mode Playground (#playground)

Allows visitors to click between 4 tabs and preview the live phone screen output inside a sleek dark mobile frame:

- Tab 1 — Danh thiếp số (vCard / Bio): Shows avatar, name, role, social links (Facebook, Zalo, LinkedIn, GitHub), and "Lưu danh bạ" button.
- Tab 2 — Chuyển khoản nhanh (VietQR): Displays a sample dynamic VietQR code card with bank name, account holder, and one-tap copy account number.
- Tab 3 — Chia sẻ Wi-Fi / Link nhanh: Demonstrates instant redirect to any URL (Portfolio, TikTok, Menu, Google Maps review).
- Tab 4 — Báo mất đồ (Lost & Found Mode): Switches the phone preview to a high-alert red screen (#EF4444) with owner's emergency phone number and "Gửi tọa độ GPS cho chủ nhân" button.

#### Hardware Engineering Breakdown (#hardware)

#### Technical specification grid with JetBrains Mono spec headers

- 01 // LÕI MẠCH FR4 1.6MM & MẠ VÀNG ENIG: Industrial-grade matte-black fiberglass PCB with corrosion-resistant gold-plated exposed copper artwork.
- 02 // CHIP NFC THỤ ĐỘNG & LED THU NĂNG LƯỢNG: Passive ISO 14443A chip (NTAG213 / ST25DV04K) harvests RF energy from the smartphone's NFC field to illuminate the onboard SMD LED—zero batteries, zero charging.
- 03 // BẢO VỆ EPOXY / MICA SANDWICH: Optional crystal-clear Epoxy dome coating or laser-cut acrylic sandwich casing for scratch/impact resistance and custom UV printing.
- 04 // HYBRID QR DỰ PHÒNG MẶT SAU: Precision silkscreen/laser QR code on the back mapped to the exact same vagalab.vn/t/{id} URL for 100% compatibility with older phones.

#### Pricing & Combo Tiers (#pricing)

- Tier 1 — Bản Tiêu Chuẩn (149.000đ): 1 Móc khóa hoặc Thẻ PCB Art NFC+LED, thẻ kích hoạt Card_ID + PIN, quyền đổi link trọn đời.
- Tier 2 — Combo 2 Chiếc (249.000đ — Featured Gold Border, badge PHỔ BIẾN NHẤT): 2 sản phẩm PCB Art tùy chọn mẫu (1 móc khóa + 1 thẻ ví), tiết kiệm 49.000đ.
- Tier 3 — Cá Nhân Hóa Tên Riêng (+50.000đ / chiếc): Khắc Laser hoặc in UV tên, handle cá nhân, hoặc ký hiệu riêng lên mặt bảo vệ.
- Each card includes direct order buttons (Đặt mẫu này qua Zalo / Nhắn Messenger) and a clean note/link slot for Shopee & TikTok Shop official stores.

#### FAQ Accordion & Footer

- 5 concise FAQs covering iPhone/Android tap zones, battery-free operation, durability/water resistance, dynamic link updates, and privacy/PIN security.
- Footer with VagaLab.vn brand info, quick links (/docs, /b2b, /manage, /privacy), and copyright © 2026 VagaLab Hardware Studio.

### 4.3 Page 2: Dynamic Tap Resolution (/t/[cardId])

#### Executed at the edge for maximum speed

- Normalize cardId (trim whitespace, uppercase alphanumeric, max 12 chars). If invalid format, return 404 hardware screen.
- Fetch card record from KV cache (card:{cardId}); fallback to D1/Postgres if cache miss and hydrate KV.

#### Branch behavior by status and mode

- UNCLAIMED: 302 Redirect to /manage?cardId={cardId}&setup=1.
- ACTIVE + REDIRECT: Fire non-blocking tap increment (waitUntil), return 302 Redirect to target_url with headers Cache-Control: no-store, no-cache, must-revalidate.
- ACTIVE + BIO: Render ultra-lightweight SSR/Edge HTML profile page (< 50KB) displaying user's display name, bio, links, and optional VietQR card.
- LOST: Render high-visibility red alert page (#0B0C0E background with #EF4444 alert card) showing:
- Warning header: "THẺ ĐANG Ở CHẾ ĐỘ BÁO MẤT (LOST MODE)"
- Owner's custom recovery message (lost_note)
- Primary button: "Gọi ngay cho chủ nhân" (href="tel:{lost_phone}")
- Secondary button: "Gửi vị trí GPS hiện tại" (requests browser Geolocation permission and POSTs { latitude, longitude, accuracy } to /api/cards/{cardId}/lost-ping, displaying a confirmation checkmark).

### 4.4 Page 3: Anonymous Card Management Portal (/manage)

#### Authentication View (Unauthenticated State)

- Minimalist centered card (max-w-md).

#### Inputs

- Mã thẻ (Card ID): Auto-filled if ?cardId= query param is present; uppercase monospace input (e.g., 8X92A).
- Mã PIN bảo mật (Secret PIN): Masked password/numeric input with show/hide toggle.
- Submit button: "Mở khóa cấu hình thẻ" (POST /api/auth/verify-pin).
- Helper note explaining where to find Card_ID and Secret_PIN on the physical unboxing card, plus Zalo support link if lost.

#### Configuration Dashboard (Authenticated State)

- Header showing Card ID: #8X92A, status LED badge (ĐANG HOẠT ĐỘNG / CHẾ ĐỘ BÁO MẤT), total tap count (Lượt chạm: {tap_count}), and "Đăng xuất" button.

#### Mode Switcher (3 Cards)

- Option A — Chuyển hướng thẳng (Direct Redirect): Single input for URL đích (supports https://... links for Facebook, Zalo, TikTok, LinkedIn, Portfolio, Google Drive).
- Option B — Trang Bio & VietQR (Mini Profile): Fields for Tên hiển thị, Mô tả ngắn, dynamic list of up to 5 link items (Label + URL), and an optional VietQR Generator (Ngân hàng dropdown + Số tài khoản + Tên chủ tài khoản — constructs https://img.vietqr.io/image/{BANK_ID}-{ACCOUNT_NO}-compact2.png directly on the client without storing heavy images).
- Option C — Chế độ Báo mất đồ (Lost Mode): Prominent toggle switch. When toggled ON, reveals Số điện thoại khẩn cấp and Lời nhắn cho người nhặt được, plus a list of any recent GPS pings (Thời gian + Mở trên Google Maps link) submitted by finders.

#### Privacy Consent & Save Bar

- Mandatory opt-in checkbox (persisted after first acceptance): "Tôi đồng ý cho VagaLab lưu trữ liên kết và thông tin hiển thị này để vận hành tính năng chuyển hướng thẻ theo Chính sách bảo mật."
- Primary button: "Lưu thay đổi" (PUT /api/cards/[cardId]).

#### Security & Danger Zone Accordion

- Change PIN: Allows setting a custom 6-digit PIN (currentPin + newPin).
- One-Tap Wipe Data (Xóa sạch dữ liệu): Red outlined button opening a confirmation dialog ("Hành động này sẽ xóa toàn bộ link đích, thông tin VietQR và số điện thoại liên hệ khỏi hệ thống ngay lập tức"). Calls POST /api/cards/[cardId]/wipe.

## 5. Database Schema & Edge KV Design

### 5.1 Relational Schema (Cloudflare D1 / PostgreSQL)

```sql
CREATE TABLE cards (
card_id VARCHAR(12) PRIMARY KEY,            -- e.g., '8X92A' (non-sequential random alphanumeric)
pin_hash VARCHAR(128) NOT NULL,             -- PBKDF2/Argon2 hash of Secret_PIN
pin_salt VARCHAR(64) NOT NULL,              -- Per-card cryptographic salt
status VARCHAR(16) NOT NULL DEFAULT 'UNCLAIMED', -- 'UNCLAIMED' | 'ACTIVE' | 'LOST'
mode VARCHAR(16) NOT NULL DEFAULT 'REDIRECT',    -- 'REDIRECT' | 'BIO'
target_url TEXT,                            -- Destination URL for REDIRECT mode
bio_payload_json TEXT,                      -- JSON string: { displayName, bio, links: [{label, url}], vietQr?: {bankId, accountNo, accountName} }
lost_phone VARCHAR(24),                     -- Exposed ONLY when status = 'LOST'
lost_note VARCHAR(280),                     -- Custom recovery message for Lost Mode
tap_count INTEGER NOT NULL DEFAULT 0,       -- Total NFC/QR tap counter
consent_accepted_at TIMESTAMP,              -- Timestamp of user Opt-in consent (Decree 13/2023)
created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE lost_pings (
id INTEGER PRIMARY KEY AUTOINCREMENT,
card_id VARCHAR(12) NOT NULL REFERENCES cards(card_id) ON DELETE CASCADE,
latitude REAL NOT NULL,
longitude REAL NOT NULL,
accuracy_m REAL,
created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_lost_pings_card_id ON lost_pings(card_id, created_at DESC);
```

### 5.2 Edge KV Cache Entry (`card:{cardId}`)

Stored in Cloudflare KV for `< 20ms` resolution on `/t/[cardId]`. Invalidated and overwritten immediately whenever `PUT /api/cards/[cardId]` or `POST /api/cards/[cardId]/wipe` succeeds:

```json
{
  "status": "ACTIVE",
  "mode": "REDIRECT",
  "targetUrl": "https://zalo.me/0901234567",
  "bioPayload": null,
  "lostPhone": null,
  "lostNote": null
}
```

## 6. API Endpoints & Security Rules

### 6.1 REST API Contract

| Method | Endpoint | Auth | Purpose & Validation |
| --- | --- | --- | --- |
| POST | /api/auth/verify-pin | Public (Rate-limited) | Verifies { cardId, pin }. Max 5 failed attempts per 15 mins per IP/card. Sets HttpOnly signed JWT cookie (vagalab_card_session, 2h TTL). |
| GET | /api/cards/[cardId] | Session Cookie | Returns current card configuration, tap count, and recent lost_pings for the authenticated owner. Never returns pin_hash or pin_salt. |
| PUT | /api/cards/[cardId] | Session Cookie | Validates URLs, sanitizes text fields, verifies consentAccepted === true, updates DB, and refreshes KV cache (card:{cardId}). |
| POST | /api/cards/[cardId]/wipe | Session Cookie | Resets target_url, bio_payload_json, lost_phone, lost_note to NULL, sets status = 'UNCLAIMED', deletes lost_pings, and clears KV cache. |
| POST | /api/cards/[cardId]/lost-ping | Public (Only if status === 'LOST') | Records finder's GPS coordinates { latitude, longitude, accuracy } into lost_pings (rate-limited to 3 pings per 10 mins per IP). |
| POST | /api/admin/batch-mint | Authorization: Bearer {ADMIN_SECRET} | Generates N cryptographically random non-sequential Card_ID (6 chars, excluding ambiguous 0/O/1/I) + 6-digit Secret_PIN pairs, inserts hashed records into DB, and returns printable CSV data. |

### 6.2 Security & Legal Compliance Safeguards

#### Anti-Phishing & Open-Redirect Protection

- Every submitted target_url and Bio link must parse cleanly via new URL(input) with protocol strictly https: (or http: only if explicitly validated, rejecting javascript:, data:, file:).
- Block recursive redirect loops pointing back to vagalab.vn/t/*.
- Maintain a server-side denylist of known phishing/typosquatting patterns to protect vagalab.vn domain reputation.
- Data Minimization & Privacy (Vietnam Decree 13/2023/NĐ-CP & Consumer Protection Law 2023):
- Zero mandatory personal identifiers (no email, real name, or phone required to activate a card).
- lost_phone is strictly stripped from public edge responses unless status === 'LOST'.
- Explicit Opt-in consent timestamp recorded prior to storing user links, paired with instant one-tap Data Erasure (/wipe).

## 7. Claude Code Execution Blueprint (Token-Optimized)

### 7.1 Pre-Setup Files for Claude Code

Create these two configuration files in the repository root before starting development to conserve Claude Pro 5-hour quota and enforce project standards:

- File 1: .claude/settings.json

```json
{
  "permissions": {
    "allow": [
      "Edit",
      "Write",
      "Bash(npm run *)",
      "Bash(npx tsc *)",
      "Bash(git status)",
      "Bash(git diff *)"
    ],
    "deny": [
      "Read(./node_modules/**)",
      "Read(./.next/**)",
      "Read(./dist/**)",
      "Read(./build/**)",
      "Read(./package-lock.json)",
      "Read(./pnpm-lock.yaml)",
      "Read(./yarn.lock)",
      "Read(./**/*.min.js)",
      "Read(./.env*)",
      "Bash(rm -rf *)",
      "Bash(git push --force *)"
    ]
  }
}
```

- File 2: CLAUDE.md

```md
# VagaLab.vn — Hardware Studio & Dynamic NFC Platform
## Tech Stack
- Framework: Next.js 15 (App Router), React 19, TypeScript (strict mode)
- Styling: Tailwind CSS v4, shadcn/ui, Lucide Icons
- Edge & Data: Cloudflare Workers/KV + D1 (or Postgres/Redis adapter in `src/lib/db.ts`)
## Directory Map
- `src/app/` — App Router pages (`/`, `/t/[cardId]`, `/manage`, `/docs`, `/b2b`, `/privacy`) & `/api/`
- `src/components/landing/` — Hero PCB interactive card, 4-mode playground, hardware specs, pricing
- `src/components/manage/` — PIN login form, mode configurator, VietQR builder, wipe modal
- `src/components/ui/` — Reusable primitives & PCB trace dividers
- `src/lib/` — DB/KV repository, crypto PIN hashing, URL anti-phishing validator, session JWT
- `docs/` — Full product specification (`docs/SPEC.md`)
## Coding & UI Conventions
- Language: Code, types, and comments in English; UI copy in natural Vietnamese (keep hardware terms: PCB, ENIG, NFC, vCard, VietQR, Rev 1.0).
- Design: Dark mode default (`#0B0C0E` matte black background, `#14161A` surface, `#D4AF37` ENIG gold accent, `#FF4D2D` LED glow). Mobile-first (`360px+`).
- Architecture: Prefer React Server Components; add `'use client'` only for interactive leaf components. Keep components under 150 lines. No `any` types.
## Mandatory Verification Commands
- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
```

### 7.2 Recommended Directory Structure

```text
vagalab-web/
├── .claude/
│   └── settings.json
├── docs/
│   └── SPEC.md
├── src/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── page.tsx                  # Landing page (/)
│   │   ├── t/[cardId]/page.tsx       # Dynamic NFC tap resolver
│   │   ├── manage/page.tsx           # Anonymous PIN login & card dashboard
│   │   ├── docs/page.tsx             # Tap placement & troubleshooting guide
│   │   ├── b2b/page.tsx              # B2B bulk orders & event badges
│   │   ├── privacy/page.tsx          # Privacy policy (Decree 13/2023)
│   │   └── api/
│   │       ├── auth/verify-pin/route.ts
│   │       ├── cards/[cardId]/route.ts
│   │       ├── cards/[cardId]/wipe/route.ts
│   │       ├── cards/[cardId]/lost-ping/route.ts
│   │       └── admin/batch-mint/route.ts
│   ├── components/
│   │   ├── layout/                   # Navbar, Footer, MobileStickyBar, PcbDivider
│   │   ├── landing/                  # HeroPcbCard, ModePlayground, HardwareSpecs, PricingTiers, FaqSection
│   │   └── manage/                   # PinAuthForm, CardDashboard, VietQrBuilder, WipeConfirmModal
│   ├── lib/
│   │   ├── db.ts                     # Storage adapter (D1/Postgres + KV cache)
│   │   ├── crypto.ts                 # PIN hashing & JWT session helpers
│   │   ├── url-validator.ts          # HTTPS & anti-phishing URL sanitizer
│   │   └── constants.ts              # Zalo/Messenger links, pricing, bank BIN list
│   └── types/
│       └── card.ts                   # Card, BioPayload, LostPing TypeScript interfaces
├── CLAUDE.md
└── package.json
```

### 7.3 Step-by-Step Vertical Slice Execution Plan for Claude Code

Run each slice in a dedicated Claude Code session using Plan Mode (Shift + Tab) first, verify with npm run build, and execute /clear before starting the next slice:

- Slice 1 — Foundation & Design System: Initialize Next.js + TypeScript + Tailwind + shadcn/ui, configure Google Fonts (Plus Jakarta Sans + JetBrains Mono), implement CSS color variables in globals.css, and build Navbar, Footer, PcbDivider, and MobileStickyBar.
- Slice 2 — High-Conversion Landing Page (/): Build HeroPcbCard (interactive SVG PCB with simulated NFC tap & LED glow), ModePlayground (4-tab live mobile preview), HardwareSpecs, PricingTiers (Zalo/Messenger pre-order CTAs), and FaqSection. Verify mobile responsiveness at 375px width.
- Slice 3 — Secondary Pages (/docs, /b2b, /privacy): Build the iPhone/Android NFC tap guide, B2B bulk customization showcase, and Decree 13/2023-compliant Privacy Policy page.
- Slice 4 — Backend Data Layer, Security & APIs: Implement src/types/card.ts, src/lib/crypto.ts, src/lib/url-validator.ts, src/lib/db.ts (with local mock/SQLite fallback for dev and Cloudflare D1/KV adapter for production), and all 6 API routes including /api/admin/batch-mint.
- Slice 5 — Dynamic Tap Resolver (/t/[cardId]) & Anonymous Portal (/manage): Wire up /t/[cardId] (302 Redirect, Bio + VietQR view, Lost Mode + GPS ping) and /manage (PIN auth, mode configurator, VietQR builder, Opt-in consent, and one-tap Wipe Data). End-to-end test all card states.
