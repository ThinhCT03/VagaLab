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

Added in slice 1 to prove same-origin Worker routing and local D1 together. Any other `/api/*` path returns JSON 404 NOT_FOUND. Until slice 5 every `/t/*` path returns the generic branded 404.

Issuance gate (data layer in slice 3A, routes in slices 4–5). Only cards whose operator lifecycle is ISSUED take part in anything below: PROVISIONED, QUARANTINED and RETIRED cards are treated exactly like unknown IDs (generic 404 on `/t/{id}`, INVALID_CREDENTIALS with the dummy verifier on login, no session). The repository functions in `worker/db/` already enforce this in SQL; no route uses them yet.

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
