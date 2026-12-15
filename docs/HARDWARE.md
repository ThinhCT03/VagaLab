# Hardware selection and release checks

This is a prototype plan. The bill of materials, LED brightness, read distance, environmental resistance and device coverage are unverified.

## Select by measurement

| Candidate | Evidence | Decision |
| --- | --- | --- |
| [NXP NTAG213](https://www.nxp.com/docs/en/data-sheet/NTAG213_215_216.pdf) | NFC Forum Type 2, ISO 14443A, 144 bytes of user memory | Use as a passive URL baseline. No dedicated LED supply assumed. |
| [ST25DV04K](https://www.st.com/en/nfc/st25dv04k.html) | ST lists the older part as NRND | Keep as historical reference. Avoid a new production dependency. |
| [ST25DV04KC](https://www.st.com/en/nfc/st25dv04kc.html) | Active Type 5, ISO 15693, energy harvesting output | Prototype the LED variant and compare read reliability with LED load enabled and disabled. |

Target 13.56 MHz, matte black FR4 and ENIG artwork. Treat protective coating and acrylic as prototype variables. Compare the card with its acrylic sandwich, keyring and printed QR. Check PCB edges, attachment strength, readability, abrasion and fit. Do not advertise water resistance or universal compatibility. An LED flicker is not evidence of a completed read.

**LED wording (owner decision, 13/12/2026).** The site may present the amber LED as a feature: it lights from the NFC field's RF energy, without a battery. Do not quote brightness, read range or that it lights on every phone until the pilot protocol below measures them.

## Signature card, Rev 1.0 concept

Design targets from the Signature Series concept slides. They are not a fabrication drawing or tolerance set.

| Item | Target |
| --- | --- |
| PCB | FR4, 2 layers, 1.6 mm, matte black solder mask |
| Outline | 85.6 × 54 mm (ID-1), R3 mm corners |
| Holes | 4 × Ø2.2 mm NPTH for the acrylic sandwich, 1 × Ø5–6 mm NPTH keyring hole (top-left on the front) |
| Finish | ENIG only on pads and exposed copper artwork. Natural FR4 edge, no edge plating |
| Front | VagaLab logo and “TAP. CONNECT. SHARE.”, PCB Art traces, NFC touch zone, IC and passives, amber LED. Components face up |
| Back | Tap and QR instructions, management URL, per-card QR to `vagalab.vn/t/{cardId}` and the Card ID. Shared Gerber; QR and ID are marked per card after PCB fabrication. The PIN is never printed on the PCB; it ships on the activation insert |
| Acrylic (optional) | Clear 1 mm front and back plates, nylon M2 screws and spacers, removable. Total about 4–5 mm before screw heads. Clear the LED and IC; keep QR and Card ID visible; limit metal near the antenna |

The slides show the Card ID as `VG7X92A`; the platform format in [API](API.md) is six characters (for example `8X92AZ`). Use the API format on hardware.

## Phone guidance references

`/docs` states only what these official pages support, checked 13/12/2026. It gives no read distance, timing or universal compatibility. Recheck before launch and after major OS releases.

- Apple, [Adding support for background tag reading](https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading): iPhone XS and later read tags in the background; unavailable before the first unlock, while Apple Pay Wallet or the camera is in use, or in Airplane mode; a locked phone asks to unlock.
- Apple, [Human Interface Guidelines · NFC](https://developer.apple.com/design/human-interface-guidelines/nfc): the tag must be in close proximity and need not touch; wording “hold near”.
- Apple Support, [Apple Pay contactless](https://support.apple.com/en-us/102626): hold the top of the iPhone near the reader.
- Google, [Wallet help 12200245](https://support.google.com/wallet/answer/12200245): the NFC antenna may be near the top or middle; thick cases, moving too fast or being too far can interrupt; unlock and hold for a few seconds.
- Google, [Wallet help 14186809](https://support.google.com/wallet/answer/14186809): turn NFC on in Settings; steps differ by device.

Measure tap position, case thickness and acrylic effects on the phones in the pilot protocol below before adding device-specific advice.

## Pilot protocol

1. Test at least three finished samples per proposed shape on two NFC-capable iPhone generations and three Android models from different price ranges. Include a non-NFC phone for QR. Record model, OS, case, sample revision and test conditions.
2. For each sample and NFC device, do ten independent approaches with screen awake and unlocked, first bare then with an ordinary case. Separate trials to clear repeat-read suppression. Record notification within two seconds, LED visible under stated light, correct link after user confirmation, and network time separately.
3. Proposed pilot threshold per combination is at least 9/10 prompt successes and 10/10 correct destinations on successful reads. For quantitative LED claims (brightness, range, per-phone behaviour) also require at least 9/10 visible flashes. Stop on any wrong destination. Repeat weak combinations with load disabled. Redesign or disclose exclusions and retest before advertising.
4. Scan the actual printed QR after assembly in two lighting conditions. Require correct resolution on every test phone. Check legibility after ordinary handling. If NFC fails, QR must still work without an app installation.
5. Use test cards to verify activation, a link change, Lost on/off and wipe from a second phone. Test offline messaging separately. Publish a compatibility list from measurements.

| Revision / unit | Phone / OS / case | LED load / lighting | Prompts / 10 | Visible / 10 | Correct / reads | QR | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pending | — | — | — | — | — | — | — |

## Release each unit

- Confirm control and renewal of the permanent production domain before writing any production tag. Use a separate domain and dataset for disposable prototypes.
- Use the [provisioning process](SECURITY.md). Encode a single NDEF HTTPS URI, e.g. `https://vagalab.vn/t/8X92AZ`. Print exactly that URL as the fallback QR. No PIN or tracking suffix.
- Compare decoded NFC, scanned QR, insert ID and the batch record one-to-one, using internal operator tooling against the reconciled batch (the card is still PROVISIONED, so the public URL returns the generic 404 by design; do not issue a card to look at its setup screen). Apply the selected chip's write protection only after verification. Read back again and verify modification is blocked on a sacrificial sample. Record QA_PASSED, then CARD_ISSUED, only when every check passed; the public setup screen becomes reachable at that moment. The synthetic rehearsal of this procedure, with commands, reason codes and recovery, is the [operator runbook](RUNBOOK.md#standard-workflow).
- Quarantine duplicates, mismatches and damaged envelopes (QA_FAILED or CARD_QUARANTINED with a reason code). Batch, public ID, SKU, revision, operator code and pass/fail are recorded in `operator_events`, separately from customers and secrets. A quarantined unit needs a fresh QA pass before it can be issued. Seal the insert. Returned identifiers are retired, never reused; the database refuses to insert an ID twice. Retirement replaces the stored verifier, so the PIN on a returned card's insert stops working. A damaged insert is never reprinted: fail or quarantine the unit, and retire it if it cannot ship with its original insert. Write protection cannot prevent copying a public URL.
