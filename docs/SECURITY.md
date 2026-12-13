# Security, privacy and operations

Pilot baseline. Review changes alongside [the API](API.md) and [storage](DATABASE.md). Never publish claims of legal compliance based only on this document.

## Issuance and ownership

- Use a restricted operator utility outside the public Worker. Generate IDs uniformly from the 32-symbol alphabet in the API and PINs uniformly from 000000–999999 with a cryptographic RNG. Retry primary-key collisions without overwriting an issued card. Use the same salt, KDF and secret version as login. Test with synthetic secrets and a local database first.
- For production provision in a controlled operator environment with access to the matching protected pepper. Import only ID, random salt, verifier and version metadata. Reconcile committed IDs before printing. Never print a failed import or replay a batch after uncertain completion. Limit to 100 units per job for the pilot. No public mint API.
- Prefer direct secure printing. If a print file is necessary, keep it encrypted and outside the repository, restrict access, preserve PIN leading zeroes, remove it and clear print queues after reconciliation. Send no PIN to the PCB vendor. Keep batch QA separate from order data. Never request a customer's PIN over chat.
- A six-digit PIN has only one million possibilities. Treat it as a low-entropy credential. Do not use this service to hold funds, verify identity or authorize financial transactions.

## Authentication and sessions

- Proposed scrypt-v1 verifier is HMAC-SHA-256 with a versioned server pepper over the 32-byte output of scrypt with a fresh 16-byte random salt, N=16384, r=8, p=5. Compare in constant time. Use the same implementation for mint, login and rotation. Never store the pepper with D1 or in browser configuration. See [OWASP storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [Workers Node crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/).
- This replaces the older Web Crypto PBKDF2 suggestion. Test Node and Worker against the same fixture and benchmark concurrent logins on staging before minting. Check CPU, memory and timeouts. If unsupported or over budget, keep issuance disabled and move verification to a compatible controlled runtime. Never silently weaken the KDF. Retain previous keys during migration, rehash on successful login and plan reissue for compromised credentials.
- Limit before expensive work. For the pilot reserve at most 5 PIN checks per card and 20 per source IP per fixed 15-minute window across login, PIN change and wipe. Use separate HMAC keys for bucket identifiers and PIN verification. Derive IP only from trusted platform metadata. Atomic conditional upserts with expiry must enforce both limits across instances. Count attempts including successes, throttle unknown IDs too, and expire old buckets. Reject if limiter storage is unavailable. Monitor deliberate lockouts. Keep public resolution independent.
- Use the same generic message and a dummy verifier for unknown valid-format IDs. Never reveal whether the ID exists through login errors. Issue a fresh random 32-byte opaque token. Store only SHA-256(token) with card ID, epoch and two-hour absolute expiry. Replace and revoke the old browser session on login. Cookie `__Host-vagalab_session` uses Secure, HttpOnly, SameSite=Lax, Path=/, Max-Age=7200 and no Domain. Use HTTPS in staging. See [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
- Require exact configured Origin on all writes including login and logout. Reject missing, null or mismatched origins. No cross-origin credential access. Check card ownership server-side for reads and writes. Expiry, logout, PIN change and wipe must hold across tabs. Clear private views on page restoration until the session is rechecked.

## Public content and abuse

- Parse with URL, require HTTPS, no credentials, no nonstandard ports, no IP literals, localhost, private hostnames or control characters. Reject VagaLab domains and subdomains as destinations to prevent internal chains. Compare canonical ASCII hostnames against a maintained blocklist. No server fetches of arbitrary links. Apply checks to every Bio URL and redirect at save and render.
- Display normalized hosts in previews. Flag suspicious changes for review. A blocklist cannot guarantee a safe external site. Publish a report channel on the storefront, guide and public profiles. Accept reports using public ID and issue description only. An authorized operator can suspend by ID, bump revision and auth epoch and document review. Recheck before reactivation. Do not let a wipe undo suspension.
- Escape all text and attributes. Use safe tel construction. Serve Worker HTML with restrictive CSP, same-origin resources, frame-ancestors 'none', base-uri 'none', object-src 'none', nosniff and noindex. Apply a separately tested policy to Next static pages. No third-party scripts or tracking pixels on private or card routes.
- For VietQR, evaluate the [offline library](https://www.vietqr.io/generate) and a reviewed [bank catalog](https://www.vietqr.io/api-bank). Verify Worker compatibility and decode synthetic fixtures in multiple banking apps without completing transfers. If unsupported, keep the feature hidden. The [provider notice](https://www.vietqr.io/thong-bao-cap-nhat) distinguishes the retiring Generate endpoint from Quicklink. Avoid exposing account data in third-party URLs, logs and cache keys.

## Data and launch review

| Data | Exposure and retention target |
| --- | --- |
| URL, public Bio and optional bank fields | Anyone with the link when ACTIVE in the matching mode. Replace on save, clear on wipe. Show “Ai có đường dẫn cũng có thể xem”. |
| Recovery phone and note | Public only during LOST, removed on disable or wipe. Explicit publication confirmation each time. No geolocation. |
| Consent, counter | Owner only, reset on wipe. Avoid recording visitor identities. |
| ID and PIN verifier | Retained for reuse after content wipe. Provide a separate retirement request process for permanent decommissioning. |
| Sessions and throttles | Expire in 2 hours and 15 minutes respectively. Purge hourly. No raw IP in application tables. |
| Diagnostics | Proposed seven days of aggregate error and timing data. Exclude request bodies, path identifiers, URLs, cookies, account fields and PINs. Verify provider logs separately. |
| Sales, backups, support and third parties | Document actual processors, locations, retention, restoration and deletion procedures before accepting real data. Order handling in Zalo or Messenger is separate from card wipe. |

Explain that downloaded contacts, screenshots, backups and already delivered responses cannot be recalled by a wipe. Publish support contact, terms, consent withdrawal steps and an incident procedure. On exposure suspend affected publication, revoke sessions, preserve minimal evidence, assess notifications with qualified local advice and verify remediation before reopening.

Review the actual site and data flows under [Law 91/2025/QH15](https://chinhphu.vn/?docid=214590&pageid=27160), [Decree 356/2025/NĐ-CP](https://vanban.chinhphu.vn/?docid=216387&pageid=27160) and [E-Commerce Law 122/2025/QH15](https://vanban.chinhphu.vn/?classid=1&docid=216503&pageid=27160). Check applicable implementing rules, site classification and notification, consumer disclosures, data transfers, user rights, age and consent handling with a Vietnamese professional. A chat-only sales flow does not settle those questions.
