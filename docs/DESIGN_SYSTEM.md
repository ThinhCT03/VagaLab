# Hardware Engineering Studio · UI implementation

Vietnamese mobile-first interface. Use concrete copy and keep PCB, NFC, ENIG, FR4, vCard and VietQR intact. Prefer the product itself over abstract decorative graphics. Keep samples visibly labeled “Mô phỏng”.

## Tokens

Map these CSS variables to Tailwind 4 in `src/app/globals.css`. Keep a small equivalent stylesheet for Worker-rendered pages.

| Variable | Value | Usage |
| --- | --- | --- |
| --bg-primary | #0B0C0E | Canvas, dark text on gold |
| --bg-surface | #14161A | Panels, sticky bar |
| --bg-surface-hover | #1C1F26 | Hover |
| --border-subtle | #262930 | Hairlines, PCB dividers |
| --accent-gold | #D4AF37 | Main action, active state |
| --accent-gold-hover | #E5C158 | Hover |
| --accent-gold-muted | rgba(212,175,55,0.14) | Badge fill |
| --led-amber | #FF4D2D | Tap glow |
| --led-green | #22C55E | Saved status |
| --led-red | #EF4444 | Lost and destructive controls |
| --text-primary | #F3F4F6 | Headings |
| --text-secondary | #9CA3AF | Body |
| --text-mono | #D1D5DB | Metadata |

### Light and dark

Dark is the default and the brand look. The header button switches to light: `data-theme="light"` on `<html>` swaps the same variables. Only a light choice is stored (`localStorage`, key `vagalab-theme`), and an inline head script applies it before the first paint.

| Variable | Light value |
| --- | --- |
| --bg-primary / --bg-surface / --bg-surface-hover | #FAF9F6 / #FFFFFF / #F1EFE8 |
| --border-subtle | #DDDAD0 |
| --accent-gold / --accent-gold-hover | #7D5E0A / #5F4706 (readable as text) |
| --led-green / --led-red | #15803D / #B91C1C |
| --text-primary / --text-secondary / --text-mono | #16181D / #555A64 / #3A3F49 |

- **Solid gold.** Use `bg-gold-fill text-on-gold`: ENIG gold with dark text in both themes. `--accent-gold` is for text, lines and icons only.
- **Error text.** Use `--text-danger` (#F87171 dark, #B91C1C light). `--led-red` is for borders and fills.
- **The product stays black.** Card art, the phone mock and schematic plates sit inside `.theme-dark`, which restores the dark values.
- **Public card pages** (`/t/{id}`) run no script, so they follow the visitor's device through `prefers-color-scheme` with the same two palettes.

### Language

Vietnamese is the default and keeps the original URLs. English is the second language, under `/en`. Short copy is written in place as `t("Vietnamese", "English")`; long texts live in `src/content/en/`. The header link `EN`/`VI` opens the same page in the other language. The print on the card drawings stays Vietnamese, because the product is printed that way.

### Type

Self-host Plus Jakarta Sans with Vietnamese/Latin glyphs and JetBrains Mono for IDs, pricing and board labels. H1 32–36/56 px (fluid below 640 px so the two-line headline never wraps to three at 360 px), 700, line-height 1.15, tracking no tighter than −0.012em. Vietnamese is written in short syllables and Plus Jakarta Sans has a narrow space, so body text uses 0.06em and H1/H2 0.1em word spacing; without it words visually merge. H2 28/36 px, 700. Body 16 px, line-height 1.6. Use a gold jog and via pad in thin SVG dividers. Preserve meaningful focus outlines and test contrast. Never convey status through color alone.

## Landing page

1. Navbar with VagaLab wordmark, Phần cứng, Tính năng, Bảng giá, Hướng dẫn, Doanh nghiệp and Quản lý thẻ. Preserve anchors `#hardware`, `#playground` and `#pricing`.
2. Hero headline “Chạm một lần. Mở thế giới của bạn.” (changed in slice 2A at the owner's request; the previous headline's message now leads the supporting copy: “Hôm nay mở portfolio, ngày mai mở dự án mới: bạn đổi đường dẫn trực tuyến, không cần ghi lại chip.”). Explain the QR fallback and online changes. Show the Signature NFC Card front as an original SVG after the Rev 1.0 concept slides: logo and “TAP. CONNECT. SHARE.”, ENIG traces, NFC touch zone, IC, passives, amber LED and mounting holes. “Chạm thử NFC” triggers a 1.2 s amber glow and a simulated system prompt. No NFC permission. With reduced motion, show the result immediately.
3. “Một tấm thẻ. Nhiều cách kết nối.” Four interactive previews on a simulated phone use the same field limits as production (`shared/bio-limits.ts`). “Danh thiếp số” shows initials, name, role, bio, labelled links and save contact, and lets the visitor type a name and role. “Chuyển hướng” runs lock screen → NFC prompt → card URL → chosen destination without navigating. “Chuyển khoản” previews the optional VietQR section with a non-payable placeholder and a simulated copy. “Báo mất” toggles a fictional recovery screen with a simulated call action. No real account numbers, live dial links, clipboard writes, storage or requests in demos.
4. Hardware section shows the card rear (instructions, per-card QR, Card ID), the Rev 1.0 design targets labelled “Thông số dự kiến” and the optional acrylic sandwich. The QR in illustrations is decorative and must not scan. Before validation describe the prototype stage. Never use a simulated animation as proof of actual performance.
5. Pricing shows the Basic, Pro and Business tiers from config with the status “Giá mục tiêu · chưa mở bán” and the note that prices are targets and Basic keeps working when Pro lapses. Pro is emphasised with a 2 px gold top rule; Business is muted as a future direction. Show fees and availability. Below the tiers, “Hỏi về ngày mở bán” links to the inquiry section (`#lien-he`). Never word a link as “Nhận tin khi…”: there is no notification list, so nothing may suggest an automatic signup.
6. FAQ (`#faq`, “Bạn hỏi, VagaLab trả lời.”) is a native `<details>` accordion in three groups (product and technology, usage and security, pricing and service): a mono group label column, hairline rows, mono `Q01`–`Q10` indexes and a gold plus that becomes a minus. No cards. Answers state what is verified and mark what is still to be measured; prices come from config. The closing section (`#lien-he`, “Sẵn sàng cho lần chạm đầu tiên?”) pairs the headline with the card's antenna drawn as gold hairlines and hosts the inquiry: status, three numbered steps, verified channel buttons (“Mở Zalo để gửi lời nhắn”, new tab, with the note that the visitor sends the message personally) and the composer (product, 1–20 stepper, acrylic checkbox, read-only preview, “Sao chép lời nhắn” with clipboard and manual-select fallback). With no verified channel it shows status text and the composer only. No countdowns, scarcity, reviews or counts. Footer links to the page sections, guides, B2B, management and privacy; reporting is added with slice 7.
7. Under 768 px keep a 60 px bottom bar on the storefront, `/docs` and `/b2b` (not on the `/privacy` reading page) with primary contact (“Hỏi ngày mở bán · Zalo”, or status text when no channel is verified) and management controls, safe-area padding and reserved space that includes its top hairline. No floating sales controls on tap or management screens.

## Identity and components · slice 2A

- **Concept source.** The Signature Series concept slides (Rev 1.0, owner decision 13/12/2026) define the product, logo, slogan and pricing. The site renders them as original SVG, not as the slide renders.
- **Direction.** Matte, instrument-grade, lit from one top-left source. Flat `--bg-primary` canvas with no gradient backgrounds. Structure comes from 1 px `--border-subtle` hairlines and a 12-column grid. Radii are 6 px on controls and 14 px only on the simulated phone notification. Gold is reserved for the primary action, active state and ENIG artwork. Amber appears only while the simulated LED is lit.
- **Brand symbol.** Two notched gold wings forming a V above a diamond, from the concept slides. One geometry (`LOGO_PATHS` in `src/components/layout/brand-mark.tsx`) feeds the navbar, footer, favicon and both card illustrations. The wordmark “VagaLab” is set in Plus Jakarta Sans 700. The slogan is “Tap. Connect. Share.” and the brand line “Công nghệ mang bản sắc”.
- **Annotations.** The `mono-label` utility (JetBrains Mono, 11 px, uppercase, 0.12em tracking) is used for indexes (`01 · Phần cứng`), spec keys and product callouts. Callouts use 45° leader lines with a gold anchor ring. Spec plates are key/value rows separated by hairlines, never pill badges. `PcbDivider` is a hairline that steps through a gold 45° jog into a via pad.
- **Components.** `ui/` holds `Button`/`buttonVariants` (cva; primary, secondary, ghost; ≥ 44 px), `Container`, `Section` and `SpecPlate`. `layout/` holds `Navbar`, `NavLinks`, `MobileNav` (native modal `<dialog>`), `Footer`, `MobileStickyBar` (home, `/docs` and `/b2b`, below 768 px, space reserved with `body:has([data-sticky-bar])`), `PcbDivider`, `PortalHeader` and `PagePlaceholder`. `landing/` holds `Hero`, `HeroInteraction`, `nfc-simulation.ts`, `pcb-card/*` (geometry, front art, back art, callouts, parts, `decorative-qr.ts`), `section-stubs.tsx` (hardware, pricing) and `playground/*` (see below). shadcn/ui semantic variables in `globals.css` map to these tokens.
- **Product illustration.** `pcb-card/` draws the 85.6 × 54 mm card in 0.1 mm units. The front sits under one affine presentation matrix (−7° rotation, 0.84 foreshortening), shared with the HTML overlays through `project()`; the back is a flat front-on view. Parts are drawn slightly enlarged for legibility. Front and back use separate SVG ID prefixes. Callouts sit above and below the landscape card from 768 px. Labels: “Mô phỏng tương tác · Hình minh họa concept, chưa phải bản vẽ sản xuất” and “Mã QR trong hình là minh họa”. No real part number is shown.
- **NFC simulation.** idle → press 120 ms → field 900 ms (LED and field rings) → notify 2.6 s → settle 450 ms. A repeated tap restarts the sequence. Reduced motion shows the result immediately for 4 s with no animation. The notification is inert (no link, no Web NFC, no request) and is tagged “Mô phỏng”. Overlays animate opacity and transform only.
- **Feature playground · slice 2B.** `landing/playground/` separates data (`demo-data.ts`, fictional, reserved `.example` domains, never imported by `worker/`), state (`playground-state.ts`, pure reducer), selector (`feature-nav.tsx`, one WAI-ARIA tablist with roving focus: a sticky four-column bar below 1024 px, a hairline list with index and purpose above), controls (`feature-controls.tsx`) and presentation (`phone-frame.tsx` and `screens/*`, props in, markup out, so Worker Bio and Lost pages can follow the same hierarchy). The phone is plain CSS, designed at 300 px and scaled with `zoom` on short viewports. Screens cross-fade inside a fixed-ratio screen, so switching never shifts layout. Nothing rotates automatically. Red (`--led-red`, with a darker fill behind white text) appears only in Báo mất, always with text that names the state. Phone content is inert; every action lives in the 44 px controls beside it and announces a “mô phỏng” confirmation.

## Supporting pages · slice 2D

Each page has its own composition; none repeats the landing layout.

- **Shared pieces.** `PageHero` (mono route label, H1, lead and an optional right-hand plate) opens `/docs` and `/privacy`; `/b2b` composes its own hero around the card. `Toc` is plain anchors in two forms: a sticky rail from 1024 px and a `<details>` “Mục lục” disclosure below it, both cleared of the navbar by `scroll-padding`. `PendingField` is a dashed gold “Chờ xác nhận” marker for anything not yet confirmed; never replace it with a plausible-looking value.
- **`/docs` · technical manual.** Rail · content · illustration column. Each section opens with a mono index and a status line: “Áp dụng khi thẻ phát hành” for phone reading and QR, “Dự kiến · trang quản lý đang xây dựng” for portal workflows. Steps are numbered hairline rows; troubleshooting is a symptom → fix list. Illustrations are original SVG in the card language (black, gold hairlines, silkscreen labels) and are captioned “Minh họa · NN”. Antenna zones are dashed and labelled as varying by model.
- **`/b2b` · product sheet.** The hero card is the interactive centrepiece: `PcbCardArt branding="none"` with a client overlay that draws a monogram plate and the typed brand name in silkscreen, under the same presentation matrix, while the NFC zone, parts and REV mark stay. Names are NFC-normalised, capped at 24 graphemes, shrink for length and wrap onto two lines kept left of the diagonal ENIG trace; an empty field shows the fictional “Lumen Studio”. The plate reads “Minh họa”. Use cases are pads along one gold trace, alternating sides from 1024 px. Customisation is a three-column fabrication note by certainty (in the Gen 1 design · proposed, needs samples · later software). The inquiry reuses the landing panel and copy component.
- **`/privacy` · editorial.** A 68-character column at 1.7 line height, a visible draft banner with the drafting date, and a scope tag per section: gold “Hiện tại”, outlined “Dự kiến”, dashed “Chờ xác nhận”. No sticky sales bar on this page.

## Portal and checks

**Public Bio page.** One sheet, edge to edge on phones and a framed 480 px card from 560 px. From the top: a black PCB banner (ENIG traces, NFC zone, symbol), initials on a gold plate that overlaps it, then name, role and bio aligned left, a full-width “Lưu danh bạ”, and links as bordered rows with a letter tile, label and host. The note about unverified content, a home link and the language link sit below. The drawing is `shared/brand-art.ts`, used by the Worker, the portal preview and the landing phone mock, so all three stay the same. The Lost page uses the same sheet without the banner: state, thanks, note, number, red call button.

**Owner portal.** A 560 px column for sign-in, 1200 px once a card is open. The header looks like the card: status, large ID, link, “Mở trang thẻ” and “Đăng xuất”. The editor has the form on the left and a preview on the right that stays in view; on phones the preview follows the fields. Lost mode and wipe stack beside the PIN form on wide screens.

Use a centered sign-in card, visibly labeled fields, numeric password input mode, show/hide, paste support and generic failure text. Use “Mở khóa cấu hình thẻ”, “Xem trước”, “Lưu thay đổi” and “Đăng xuất”. Place wipe in a separate destructive section with focus-managed confirmation. A Lost page prioritizes “Gọi cho chủ thẻ”. Keep public and private navigation separate.

Test keyboard, focus return, screen reader labels, inline errors, copy fallbacks, 44 px minimum touch targets, large text, long Vietnamese names and safe wrapping. Verify 360, 375, 430, 768 and 1280 px plus real Zalo, Facebook and TikTok browsers. Provide loading, empty, saved, validation, offline, rate-limit, conflict and expired-session states. Never show fake success.
