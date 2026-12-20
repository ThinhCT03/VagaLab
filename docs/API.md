# Worker HTTP contract · Rev 1.1

Use [state transitions](SPEC.md), [data constraints](DATABASE.md) and [security rules](SECURITY.md) together. All paths below are same-origin. The public examples use fictitious ID `8X92AZ`. No production data is required.

## Conventions

- Trim and ASCII-uppercase ID, then require `^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$`. PIN is a string of exactly six ASCII digits. Preserve leading zeroes. Validate raw input before coercion.
- JSON requests use UTF-8, exact keys, no duplicate or unknown fields, maximum 16 KiB. Normalize user-visible text to NFC Unicode, trim, reject control characters and count Unicode code points. All user links are absolute HTTPS, maximum 2,048 characters after canonicalization.
- Every card mutation sends a positive integer `revision` from the latest owner read. Read after success. No automatic overwrite on conflict. All POST and PUT operations check Origin. All API and tap responses include `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.
- Success is JSON unless 204, redirect, HTML, vCard or image. JSON errors use `{"error":{"code":"REVISION_CONFLICT","field":"revision"}}` with optional field. Translate codes in UI. Never echo values, secrets or stack traces.
- 400 INVALID_REQUEST, 401 INVALID_CREDENTIALS or SESSION_REQUIRED, 403 ORIGIN_REJECTED or SUSPENDED, 404 NOT_FOUND including another owner's card, 405 METHOD_NOT_ALLOWED with Allow, 409 REVISION_CONFLICT or INVALID_STATE, 413 TOO_LARGE, 415 UNSUPPORTED_MEDIA, 422 INVALID_FIELD or CONSENT_REQUIRED, 429 RATE_LIMITED with Retry-After seconds, 503 TEMPORARILY_UNAVAILABLE. Failures must not partially save changes.

## Owner endpoints

`{id}` means the session's card. Only verify-pin accepts a PIN without an existing session. Current PIN rechecks use the same limits and generic credential failure.

| Method and path | Body or input | Result |
| --- | --- | --- |
| POST `/api/auth/verify-pin` | `{cardId,pin}` | 200 `{cardId,expiresAt}`, replace session cookie. No activation. |
| GET `/api/auth/session` | Cookie | 200 `{cardId,expiresAt}` or 401. No session extension. |
| POST `/api/auth/logout` | Empty body | Idempotent 204, revoke current session if present, clear cookie. |
| GET `/api/cards/{id}` | Cookie | 200 owner DTO below. |
| PUT `/api/cards/{id}` | One complete destination or Lost action below | 200 `{revision,status}`. |
| POST `/api/cards/{id}/change-pin` | `{revision,currentPin,newPin}`, different PIN | 204, revoke all sessions, clear cookie. |
| POST `/api/cards/{id}/wipe` | `{revision,currentPin,confirm:true}` | 204, reset as specified, revoke all sessions, clear cookie. |

### Implemented in slice 4

verify-pin, session, logout, GET `/api/cards/{id}` and change-pin are live in `worker/routes/auth.ts` and `worker/routes/cards.ts`; PUT and wipe followed in slice 5 (below). Behaviour the table leaves open is decided as follows:

- **Order of checks.** verify-pin runs Origin, media type, size, JSON and exact keys first, then field shape (422 `cardId` or `pin`), then the limiter (429), and only then the credential read and scrypt work. change-pin runs Origin, the body checks and the session, then fields (422 `revision`, `currentPin` or `newPin`, with `newPin` equal to `currentPin` refused), then the limiter, then the revision. Requests rejected before the limiter use no attempt.
- **Who may sign in.** Only ISSUED cards. Unknown IDs and PROVISIONED, QUARANTINED or RETIRED cards get the same 401 `INVALID_CREDENTIALS` after the same dummy scrypt work. A suspended ISSUED card may sign in, read its DTO (`suspended: true`), change its PIN and log out ([SPEC](SPEC.md) allows login, logout, PIN change and wipe while suspended). Suspension itself ends existing sessions.
- **Sessions.** verify-pin always issues a fresh token, and only a successful login deletes the session presented with the request. A token chosen or seen before login is never promoted. Other devices stay signed in. GET session never extends the expiry. Session and card reads answer 401 `SESSION_REQUIRED` and clear the cookie when a presented cookie no longer opens anything.
- **`{id}` checks.** The path ID must be canonical (uppercase). Any other ID, valid or not, answers 404 `NOT_FOUND`, exactly like an unknown card. A session never reads or changes another card.
- **change-pin errors.** A wrong current PIN answers 401 `INVALID_CREDENTIALS` with `field: "currentPin"` and keeps the session. A revision that differs from the stored one answers 409 `REVISION_CONFLICT` before any KDF work. A concurrent change, wipe or suspension makes the guarded write change nothing: 401 `SESSION_REQUIRED` with the cookie cleared, or 409. On 204 the cookie is cleared and every session of the card has ended.
- **Logout.** Requires the exact Origin and a body of zero bytes. It revokes exactly the presented session, if any, and always clears the cookie.
- **Failures.** A missing or malformed secret or binding, a D1 error and a credential with an unsupported scheme or pepper version all answer 503 `TEMPORARILY_UNAVAILABLE` and log only a fixed label. 429 carries `Retry-After` in whole seconds until the window ends.

### Implemented in slice 5

- **PUT `/api/cards/{id}`** with `action: "SAVE"` and `mode: "REDIRECT"` takes exactly `{revision, action, mode, targetUrl, consentAccepted, consentVersion}`. A missing `action` or `mode`, or any extra or missing key, is 400 `INVALID_REQUEST`. An unknown action is 422 `INVALID_FIELD` `action`, and an unknown mode is 422 `INVALID_FIELD` `mode`. The Bio mode and the Lost actions followed in slice 6 (below).
- Order of checks: Origin, body, session (401) and own card (404), then `revision`, then `targetUrl` (422 `INVALID_FIELD`), then consent. Consent requires `consentAccepted: true` (else 422 `CONSENT_REQUIRED` `consentAccepted`) and `consentVersion` equal to the current `"v1"` (`CURRENT_CONSENT_VERSION` in `shared/destination-url.ts`; else 422 `CONSENT_REQUIRED` `consentVersion`). Consent is required on every save, and the first acceptance time per version is kept. Then comes the guarded UPDATE: 403 `SUSPENDED`, 409 `REVISION_CONFLICT` or 409 `INVALID_STATE`. Success is 200 `{revision,status}`, and the first save turns UNCLAIMED into ACTIVE. Login alone never activates.
- **Destination policy** (`shared/destination-url.ts`, the same code in the Worker and the portal preview):
  - Absolute `https://` only, with no user info (even an empty `@`) and no explicit port (the default `:443` is dropped).
  - No IP literal in any form the URL parser accepts (`2130706433`, `0x7f.1` and `[::1]` included).
  - No `localhost`, `.local`, `.internal`, `.home.arpa`, `.test`, `.invalid`, `.onion` or similar reserved and private suffixes. No single-label hosts, trailing-dot hosts or invalid labels.
  - No `vagalab.vn` or its subdomains, and none of the app's own `APP_ORIGIN` host.
  - No control, whitespace or invisible formatting characters anywhere, and at most 2,048 characters before and after canonicalisation.
  - The stored value is `URL.href`: host lowercased, IDN in `xn--` form, path percent-encoded and the fragment kept. Fragments and query strings are allowed.
  - The policy never fetches the destination. Passing it does not make a site safe, and there is no reputation denylist yet.
- **POST `/api/cards/{id}/wipe`** needs exactly `{revision, currentPin, confirm: true}`. `confirm` must be the boolean `true`, else 422 `INVALID_FIELD` `confirm`. The current-PIN recheck is the same as change-pin: limiter first, 409 on a stale revision before the KDF, 401 `INVALID_CREDENTIALS` `currentPin`. It is allowed while suspended. On 204 the cookie is cleared, the guarded UPDATE has bumped the epoch, and every session is gone. Content, Bio, Lost fields, consent and counter are cleared, status is UNCLAIMED, and PIN, ID and suspension stay.
- **GET or HEAD `/t/{id}`** (`worker/routes/tap.ts`):
  - The ID is percent-decoded, trimmed and uppercased. Anything but exactly `/t/{id}` (a trailing slash, subresources) is the generic 404.
  - UNCLAIMED is a 302 to `/manage?cardId={id}&setup=1`. ACTIVE REDIRECT is a 302 to the stored URL after re-running the policy. A stored value that now fails, or differs from its canonical form, is the generic 404 and is logged as `tap_destination_refused` without the value.
  - ACTIVE BIO and LOST pages followed in slice 6 (below). A D1 failure is a 503 page with `Retry-After: 30`.
  - The query string is ignored, except that `lang=en` shows VagaLab's own labels in English on the pages rendered here. It never changes which page, text of the owner or destination is served. Responses carry the private headers (`no-store`, `no-referrer`, so the destination never learns the card URL) and no cookie.
- **Open counter.** Only a successful GET redirect counts, in `waitUntil`, for the revision that was served: `incrementTapCount` changes nothing once an edit or wipe has moved the revision. HEAD, setup, 404 and 503 never count. It counts URL opens, not taps or people. NFC, QR and shared links are the same URL and cannot be told apart, and link previewers may count.

### Implemented in slice 6

- **SAVE with `mode: "BIO"`** takes exactly `{revision, action, mode, bio, consentAccepted, consentVersion}`. `bio` is `{displayName, role?, bio?, links}` and each link is `{label, url}`; any other structure is 400 `INVALID_REQUEST`. An invalid value is 422 `INVALID_FIELD` with a path such as `bio.displayName` or `bio.links.0.url`. The rules live in `shared/bio.ts`, which the portal also uses. Omit an optional field instead of sending it empty. Text with control, bidirectional or invisible characters is refused, line breaks included; the zero-width joiner is allowed because emoji need it. Links use the destination policy above.
- **VietQR is closed.** `bio.vietQr` is 422 `INVALID_FIELD` `bio.vietQr`, and `bankConsentAccepted` is an unknown key (400). `/t/{id}/vietqr.png` is the generic 404, and stored bank details, if any existed, are never rendered. The contract further down describes the planned behaviour.
- **LOST_ON** takes `{revision, action, lostPhone, publishPhone: true}` and optionally `lostNote`. `shared/phone.ts` normalises the phone: `+…`, `00…` and Vietnamese numbers starting with 0, with spaces, dots, hyphens and parentheses allowed. Vietnamese numbers need 9 or 10 digits after +84, so short service numbers are refused. A missing confirmation is 422 `CONSENT_REQUIRED` `publishPhone`. **LOST_OFF** takes exactly `{revision, action}`.
- A Lost action from UNCLAIMED, LOST_OFF from ACTIVE and SAVE during LOST are 409 `INVALID_STATE`. A suspended card gets 403 for all of them.
- **`/t/{id}`** serves the Bio or Lost page with 200 under the strict Worker CSP: no scripts, no forms, no third-party resources. Bio links are checked against the destination policy on every request. A link that no longer passes is left out of the page and the vCard, and `tap_link_refused` is logged without the value. The Lost page reads only the phone and note. A stored phone that is not E.164 is the generic 404 (`tap_phone_refused`).
- **`/t/{id}/contact.vcf?v={revision}`** needs exactly one `v` equal to the current revision of an ACTIVE BIO card. Any edit, mode change, Lost or wipe makes an older link a 404. Downloads never count as opens.

Owner DTO example after activation, with Unix times in seconds. Return nulls for fields without values. The suspended flag remains visible. The underlying destination remains visible to its owner during LOST.

```json
{
  "cardId": "8X92AZ", "revision": 2, "status": "ACTIVE", "suspended": false,
  "mode": "REDIRECT", "targetUrl": "https://example.org/work", "bio": null,
  "lostPhone": null, "lostNote": null, "tapCount": 0,
  "consentVersion": "v1", "consentAt": 1797120000, "bankConsentAt": null
}
```

### PUT actions

```json
{"revision":1,"action":"SAVE","mode":"REDIRECT","targetUrl":"https://example.org/work","consentAccepted":true,"consentVersion":"v1"}
```

```json
{
  "revision": 2, "action": "SAVE", "mode": "BIO",
  "bio": {
    "displayName": "An", "role": "Thiết kế", "bio": "Các dự án của mình",
    "links": [{"label":"Portfolio","url":"https://example.org/work"}]
  },
  "consentAccepted": true, "consentVersion": "v1"
}
```

- SAVE only from UNCLAIMED or ACTIVE. Require current policy version and consent. Persist first acceptance timestamp per version. Mode replacement clears obsolete fields. No implicit merge.
- Bio requires displayName 1–60 and links array 0–5. Optional role 1–80, bio 1–280. Each link has label 1–40 and validated url. No HTML, uploaded images or arbitrary CSS.
- Optional `bio.vietQr` requires `{bankBin,accountNo,accountName}`. Use a supported six-digit BIN from a versioned catalog, account number as 6–19 digits for the pilot, account name 1–60. Restrict further to supported bank formats. A QR save requires top-level `bankConsentAccepted:true`. Refresh timestamp on account change. Omit both keys to remove and clear consent. Reject unsupported banks or unchecked consent. No server claim of account ownership.
- LOST_ON accepts `{revision,action:"LOST_ON",lostPhone,lostNote?,publishPhone:true}` from ACTIVE or LOST. Normalize to E.164 with 8–15 digits after the plus sign. Show the normalized phone before submission. Optional note 1–280. A replacement removes any omitted note.
- LOST_OFF accepts only `{revision,action:"LOST_OFF"}` from LOST. Clear phone and note atomically and restore ACTIVE.

## Operational endpoint

| Method and path | Result |
| --- | --- |
| GET or HEAD `/api/health` | 200 `{"status":"ok"}` only when DB, `APP_ORIGIN` and both secrets are valid and the migrated `cards` table answers a zero-row primary query. Otherwise 503 TEMPORARILY_UNAVAILABLE with no reason. Other methods 405 with `Allow: GET, HEAD`. Returns no row data, no counts and no configuration values. |

Added in slice 1 to prove same-origin Worker routing and local D1 together. Any other `/api/*` path returns JSON 404 NOT_FOUND. Since slice 5 `/t/{id}` resolves as below.

Issuance gate (data layer in slice 3A, routes in slices 4–5). Only cards whose operator lifecycle is ISSUED take part in anything below: PROVISIONED, QUARANTINED and RETIRED cards are treated exactly like unknown IDs (generic 404 on `/t/{id}`, INVALID_CREDENTIALS with the dummy verifier on login, no session). The repository functions in `worker/db/` enforce this in SQL, and since slices 4 and 5 the auth, card and `/t` routes go through them.

## Public resolution

| Request or state | Response |
| --- | --- |
| GET `/t/{id}` malformed, absent, not ISSUED or suspended | Generic branded HTML 404 without private details |
| UNCLAIMED | 302 to `/manage?cardId={id}&setup=1` |
| ACTIVE REDIRECT | 302 to revalidated stored HTTPS destination. Never redirect from a query parameter. |
| ACTIVE BIO | 200 minimal escaped HTML with public Bio fields, optional QR and download links |
| LOST | 200 recovery-only HTML with note and tel link. No previous content, QR, GPS or contact export. |
| GET `/t/{id}/contact.vcf?v={revision}` | Only matching ACTIVE BIO. 200 text/vcard UTF-8 attachment. Escape vCard 4.0 values, fold lines and use CRLF. Include FN, optional TITLE and public URL entries. |
| GET `/t/{id}/vietqr.png?v={revision}` | Only matching ACTIVE BIO with opted-in bank data. 200 image/png produced locally. On encoder failure show copyable account details on the profile. |

Return 404 for unavailable, suspended or stale subresources. HEAD uses GET headers without body or increment. Count only successful main GET responses for ACTIVE and LOST. Never count setup, exports, QR images or errors. On storage outage return 503 with Vietnamese retry guidance. Never serve stale data. Minting, QA, issue, suspension and retirement run offline through operator tooling that inserts `operator_events`; there is no public admin, mint or location endpoint.
