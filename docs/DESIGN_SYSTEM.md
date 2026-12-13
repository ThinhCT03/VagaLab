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

Self-host Plus Jakarta Sans with Vietnamese/Latin glyphs and JetBrains Mono for IDs, pricing and board labels. H1 32–36/56 px (fluid below 640 px so the two-line headline never wraps to three at 360 px), 700, line-height 1.15, tracking no tighter than −0.012em. Vietnamese is written in short syllables and Plus Jakarta Sans has a narrow space, so body text uses 0.06em and H1/H2 0.1em word spacing; without it words visually merge. H2 28/36 px, 700. Body 16 px, line-height 1.6. Use a gold jog and via pad in thin SVG dividers. Preserve meaningful focus outlines and test contrast. Never convey status through color alone.

## Landing page

1. Navbar with VagaLab wordmark, Phần cứng, Tính năng, Bảng giá, Hướng dẫn, Doanh nghiệp and Quản lý thẻ. Preserve anchors `#hardware`, `#playground` and `#pricing`.
2. Hero headline “Chạm một lần. Mở thế giới của bạn.” (changed in slice 2A at the owner's request; the previous headline's message now leads the supporting copy: “Hôm nay mở portfolio, ngày mai mở dự án mới: bạn đổi đường dẫn trực tuyến, không cần ghi lại chip.”). Explain the QR fallback and online changes. Show the Signature NFC Card front as an original SVG after the Rev 1.0 concept slides: logo and “TAP. CONNECT. SHARE.”, ENIG traces, NFC touch zone, IC, passives, amber LED and mounting holes. “Chạm thử NFC” triggers a 1.2 s amber glow and a simulated system prompt. No NFC permission. With reduced motion, show the result immediately.
3. Four interactive previews use the same field limits as production. “Link nhanh” shows a destination without navigating. “Danh thiếp số” shows initials, name, role, links and save contact. “VietQR” previews the optional Bio section with a non-payable placeholder. “Báo mất” shows a fictional recovery note and disabled call action. No real account numbers or live dial links in demos.
4. Hardware section shows the card rear (instructions, per-card QR, Card ID), the Rev 1.0 design targets labelled “Thông số dự kiến” and the optional acrylic sandwich. The QR in illustrations is decorative and must not scan. Before validation describe the prototype stage. Never use a simulated animation as proof of actual performance.
5. Pricing shows the Basic, Pro and Business tiers from config with the status “Giá mục tiêu · chưa mở bán” and the note that prices are targets and Basic keeps working when Pro lapses. Pro is emphasised with a 2 px gold top rule; Business is muted as a future direction. Show fees and availability. Until cleared, use “Nhận tin khi mở bán”. Once cleared use “Đặt trước qua Zalo” and “Nhắn Messenger”. Use verified links from config. When prefill is unavailable provide “Sao chép nội dung” with a short SKU, quantity and campaign code. Never send PINs. Hide unconfigured channels. If both missing, show status text.
6. FAQ covers placement, LED and batteries, care, updating the link and PIN loss. Footer links to guides, B2B, management, privacy and reporting.
7. Under 768 px keep a 60 px bottom bar on the storefront with primary contact and management controls, safe-area padding and reserved space. No floating sales controls on tap or management screens.

## Identity and components · slice 2A

- **Concept source.** The Signature Series concept slides (Rev 1.0, owner decision 13/12/2026) define the product, logo, slogan and pricing. The site renders them as original SVG, not as the slide renders.
- **Direction.** Matte, instrument-grade, lit from one top-left source. Flat `--bg-primary` canvas with no gradient backgrounds. Structure comes from 1 px `--border-subtle` hairlines and a 12-column grid. Radii are 6 px on controls and 14 px only on the simulated phone notification. Gold is reserved for the primary action, active state and ENIG artwork. Amber appears only while the simulated LED is lit.
- **Brand symbol.** Two notched gold wings forming a V above a diamond, from the concept slides. One geometry (`LOGO_PATHS` in `src/components/layout/brand-mark.tsx`) feeds the navbar, footer, favicon and both card illustrations. The wordmark “VagaLab” is set in Plus Jakarta Sans 700. The slogan is “Tap. Connect. Share.” and the brand line “Công nghệ mang bản sắc”.
- **Annotations.** The `mono-label` utility (JetBrains Mono, 11 px, uppercase, 0.12em tracking) is used for indexes (`01 · Phần cứng`), spec keys and product callouts. Callouts use 45° leader lines with a gold anchor ring. Spec plates are key/value rows separated by hairlines, never pill badges. `PcbDivider` is a hairline that steps through a gold 45° jog into a via pad.
- **Components.** `ui/` holds `Button`/`buttonVariants` (cva; primary, secondary, ghost; ≥ 44 px), `Container`, `Section` and `SpecPlate`. `layout/` holds `Navbar`, `NavLinks`, `MobileNav` (native modal `<dialog>`), `Footer`, `MobileStickyBar` (home only, below 768 px, space reserved with `body:has([data-sticky-bar])`), `PcbDivider`, `PortalHeader` and `PagePlaceholder`. `landing/` holds `Hero`, `HeroInteraction`, `nfc-simulation.ts`, `pcb-card/*` (geometry, front art, back art, callouts, parts) and `section-stubs.tsx` (hardware, playground stub, pricing). shadcn/ui semantic variables in `globals.css` map to these tokens.
- **Product illustration.** `pcb-card/` draws the 85.6 × 54 mm card in 0.1 mm units. The front sits under one affine presentation matrix (−7° rotation, 0.84 foreshortening), shared with the HTML overlays through `project()`; the back is a flat front-on view. Parts are drawn slightly enlarged for legibility. Front and back use separate SVG ID prefixes. Callouts sit above and below the landscape card from 768 px. Labels: “Mô phỏng tương tác · Hình minh họa concept, chưa phải bản vẽ sản xuất” and “Mã QR trong hình là minh họa”. No real part number is shown.
- **NFC simulation.** idle → press 120 ms → field 900 ms (LED and field rings) → notify 2.6 s → settle 450 ms. A repeated tap restarts the sequence. Reduced motion shows the result immediately for 4 s with no animation. The notification is inert (no link, no Web NFC, no request) and is tagged “Mô phỏng”. Overlays animate opacity and transform only.

## Portal and checks

Use a centered sign-in card, visibly labeled fields, numeric password input mode, show/hide, paste support and generic failure text. Use “Mở khóa cấu hình thẻ”, “Xem trước”, “Lưu thay đổi” and “Đăng xuất”. Place wipe in a separate destructive section with focus-managed confirmation. A Lost page prioritizes “Gọi cho chủ thẻ”. Keep public and private navigation separate.

Test keyboard, focus return, screen reader labels, inline errors, copy fallbacks, 44 px minimum touch targets, large text, long Vietnamese names and safe wrapping. Verify 360, 375, 430, 768 and 1280 px plus real Zalo, Facebook and TikTok browsers. Provide loading, empty, saved, validation, offline, rate-limit, conflict and expired-session states. Never show fake success.
