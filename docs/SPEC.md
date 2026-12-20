# VagaLab.vn · Product specification, Rev 1.1

Working baseline for development · 2026-12-13. This supersedes the [Rev 1.0 transcript](project_idea/VagaLab-Rev1.md) for implementation. The [market brief](MARKET.md) distinguishes observations from hypotheses. Defaults here remain reversible until manufacturing or public commitments.

## The product

The VagaLab Signature NFC Card, a matte black and ENIG gold PCB the size of a bank card (85.6 × 54 mm, [Rev 1.0 concept](HARDWARE.md#signature-card-rev-10-concept)), opens the owner's current destination from either NFC or the QR printed on its back. A creator can change the destination between events without rewriting the chip. Anyone with the link can view public content. Management requires a separate secret. A tap never transfers money, grants ownership or reveals a location.

The card has a keyring hole, so it also hangs on a key or lanyard. An acrylic sandwich is an optional accessory, not a separate SKU of the platform. Keep each SKU disabled for purchase until its [hardware checks](HARDWARE.md), economics and service terms pass. No mandatory email, app, account or Web NFC permission. Internet is required for resolution.

## Public routes

| Route | User task and acceptance criteria |
| --- | --- |
| `/` | See physical product and price, simulate a tap, compare uses, choose a variant, contact the studio. Follow the [design guide](DESIGN_SYSTEM.md). |
| `/docs` | Show where to hold a compatible unlocked phone, wait for the system prompt, open it, reposition or remove an obstructing case, try QR. Explain internet access, separated cards, first activation, changing PIN and safe handover. |
| `/b2b` | Show a logo mockup marked “Minh họa”, ask for quantity, format, branding and date in a copyable inquiry. No invented MOQ, lead time, customer logo or team controls. |
| `/privacy` | Explain public data, storage, optional bank details, session expiry, deletion, backup limits, order records, reporting and support. Insert verified operator details before launch. |
| `/en`, `/en/docs`, `/en/b2b`, `/en/privacy`, `/en/manage` | The same pages in English. Vietnamese is the default; nothing switches language automatically. |
| `/manage` | A static shell restores its session from the API. A query ID only pre-fills the ID input. Show which card is signed in. If IDs differ, offer logout before switching. Never silently edit the other card. |
| `/t/{cardId}` | Worker resolves the same permanent HTTPS URL from NFC and QR. See [API](API.md) for response contracts. |

## Owner journey

1. A sealed insert holds a six-character ID and a separate six-digit PIN. Keep leading zeroes. The ID is public. PINs never appear on the tag, on the public QR or in a URL.
2. First tap opens `/manage?cardId=8X92AZ&setup=1`. Verify both fields, choose Redirect or Bio, preview exactly what visitors will see and explicitly accept publication. A login alone leaves the card unclaimed.
3. The first successful save activates the card. Show “Đã lưu thay đổi” only after the response. Offer the public link and a fresh tap test. A failed save keeps the draft in memory and allows retry. On conflict, offer reload with a warning before discarding edits.
4. Dashboard shows public ID, status, total opens, preview, edit, Lost toggle, change PIN, logout and wipe. Expiry clears private UI and requests login. Never save private drafts in browser storage.
5. Changing mode fully replaces the old destination. Confirm loss of the previous configuration. Lost temporarily hides the current destination. Returning restores it. A finder sees only the recovery note and call button.
6. Wipe needs the current PIN and a destructive confirmation. Explain that content, recovery contact, consent and counter are removed while the current PIN stays valid. The factory PIN cannot be recovered after a change. Wipe signs out every session.
7. For handover, wipe, set a fresh temporary PIN, pass it privately with the device and have the recipient immediately change it. No ownership claim via public ID. With a forgotten PIN, support can take an abuse report or discuss a replacement. No automated unlock, PIN disclosure or bypass. State this before purchase.

## State model

| Current state | Action | Result |
| --- | --- | --- |
| New | Provision unique ID and PIN in a batch | PROVISIONED (operator lifecycle), UNCLAIMED, empty, not reachable |
| PROVISIONED | Batch reconciled, unit passes QA, operator issues it | ISSUED, UNCLAIMED: the setup flow becomes reachable |
| UNCLAIMED | Save valid destination and consent | ACTIVE |
| ACTIVE | Replace destination | ACTIVE, exactly one of REDIRECT or BIO |
| ACTIVE | Enable Lost with recovery phone | LOST, previous destination retained privately |
| LOST | Replace recovery details | LOST |
| LOST | Disable Lost | ACTIVE, clear phone and note |
| Any issued state | Wipe | UNCLAIMED, empty, counters reset |
| Any issued state | Change PIN | Preserve state, invalidate sessions |

All other transitions fail. Reject destination edits during LOST. A separate administrative suspension prevents public resolution and owner publication regardless of state. Allow login, logout, PIN change and wipe while suspended. Wipe cannot lift suspension.

The owner states above apply only to ISSUED cards. The operator lifecycle (PROVISIONED, QUARANTINED, ISSUED, RETIRED; see [DATABASE](DATABASE.md#operator-lifecycle-and-manufacturing-records)) is separate: a card that is not ISSUED resolves to the generic 404 and refuses login exactly like an unknown ID. Retirement is permanent: it wipes the card, makes every PIN fail, ends sessions and keeps the ID reserved forever, so a returned, defective or compromised card is replaced by a new card with a new ID and the owner copies their configuration across. Wipe (owner, card stays usable), suspension (operator, reversible) and retirement (operator, final) stay distinct actions.

### Implementation status (slices 5 and 6, local and synthetic)

- Steps 2–6 work for **Redirect, Bio and Lost**, except VietQR, which stays closed (slice 6 in the [roadmap](ROADMAP.md)). Slice 5 covers sign-in, the public-link consent, the HTTPS destination with a live preview of the canonical URL and host, activation on the first save, edits, the open count, change PIN, logout and wipe. Slice 6 adds the Bio editor with a preview, the vCard, the mode switch and Lost mode.
- Decisions made without explicit product guidance:
  - The consent box must be ticked on every save, not only the first. The text is a draft for legal review.
  - On a revision conflict the draft is kept on screen. Reloading is a deliberate button, and its text warns that the draft will be dropped.
  - Errors show only after the first save attempt; there is no on-blur validation.
  - Switching between Redirect and Bio needs its own “replace” confirmation. Both drafts stay in memory until a save.
  - Bio text and the Lost note are single paragraphs: the portal turns line breaks into spaces, and the API refuses them.
  - The public Bio page says that the content comes from the card owner and is not verified by VagaLab. There is no report link until the report channel exists (slice 7).
  - Turning Lost on drops an unsaved content draft; the form says so.
  - `/t/{id}` accepts a lowercase ID; `/t/{id}/` and other subpaths are the generic 404.
  - A stored destination that no longer passes the policy is the generic 404 rather than a redirect.
- Verified only in a local browser against synthetic cards. Real NFC tags, the LED, QR scans on phones and in-app browsers are still untested.

## Boundaries

- Bio supports a display name, optional role and short bio, up to five labeled HTTPS links, a downloadable vCard and optional VietQR. Use initials for the avatar. vCard includes name, role and public links only.
- VietQR is a public receiving aid. Require separate opt-in, show the exact bank and account for confirmation, generate locally and advise checking the recipient in the banking app. Do not collect amounts, banking credentials, confirmations or payment histories.
- “Lượt mở” counts successful active and lost GET resolutions on a best-effort basis. QR, NFC, shared links, repeat opens and some bots are indistinguishable. No unique visitor or physical tap claims.
- Target pricing (owner decision, 13/12/2026, from the Signature Series business model) has three tiers on one PCB: **Basic** 149.000đ once, card included, with NFC + LED, QR fallback, free link changes, basic Bio and vCard, VietQR, Lost mode and card management; **Pro** 99.000đ/year, card not included, adding a premium profile, Smart Rules, an analytics dashboard, advanced lead capture and CSV export; **Business** 99.000–149.000đ per card per year, a later direction for corporate branding, an admin dashboard, team management, bulk updates and CRM export. Basic and Pro are planned for 2027. Pro is optional and Basic keeps working when Pro lapses. Prices are targets to validate. Pro and Business features are planned, not part of the current build, and the deferral list below still governs Phase 1. Price and availability live in one config (`src/lib/public-config.ts`). Distinguish a quote from a confirmed order. Retail and corporate inquiries use Zalo or Messenger. No cart or checkout.
- Inquiry messages are built only from fixed choices (product SKU, quantity 1–20, acrylic interest and an optional `?ma=` campaign code that must match the `CAMPAIGN_CODES` allowlist in public config, case-insensitively; any other value is ignored) and copied by the visitor, who sends them personally. They never contain free text, a PIN, a card ID or contact details. The site does not store, send or subscribe anything, and with no verified channel it shows status text only. Orders above 20 cards go to `/b2b`, whose composer uses the same rules with an estimated quantity (1–10 000), purpose, format, branding wishes, time frame and acrylic interest. It never includes the brand name typed into the card preview. A bulk card inquiry is a hardware request, separate from the planned Business subscription.
- Defer GPS, Wi-Fi credentials, image uploads, shop links without verified destinations, team management, detailed analytics and account recovery. No dormant GPS endpoint, permission prompt or table.
- Require approved warranty, delivery, returns, personalization proof, hosting term, renewal price and end-of-service policy before accepting orders. Provide owners a way to copy their configuration and explain that a locked URL depends on domain continuity.
