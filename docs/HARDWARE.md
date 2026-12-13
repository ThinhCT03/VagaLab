# Hardware selection and release checks

This is a prototype plan. The bill of materials, LED brightness, read distance, environmental resistance and device coverage are unverified.

## Select by measurement

| Candidate | Evidence | Decision |
| --- | --- | --- |
| [NXP NTAG213](https://www.nxp.com/docs/en/data-sheet/NTAG213_215_216.pdf) | NFC Forum Type 2, ISO 14443A, 144 bytes of user memory | Use as a passive URL baseline. No dedicated LED supply assumed. |
| [ST25DV04K](https://www.st.com/en/nfc/st25dv04k.html) | ST lists the older part as NRND | Keep as historical reference. Avoid a new production dependency. |
| [ST25DV04KC](https://www.st.com/en/nfc/st25dv04kc.html) | Active Type 5, ISO 15693, energy harvesting output | Prototype the LED variant and compare read reliability with LED load enabled and disabled. |

Target 13.56 MHz, matte black FR4 and ENIG artwork. Treat 1.6 mm, protective coating and acrylic as prototype variables. Compare each shape with its final ring or wallet, enclosure and printed QR. Check PCB edges, attachment strength, readability, abrasion and fit. Do not advertise water resistance, universal compatibility or guaranteed illumination. An LED flicker is not evidence of a completed read.

## Pilot protocol

1. Test at least three finished samples per proposed shape on two NFC-capable iPhone generations and three Android models from different price ranges. Include a non-NFC phone for QR. Record model, OS, case, sample revision and test conditions.
2. For each sample and NFC device, do ten independent approaches with screen awake and unlocked, first bare then with an ordinary case. Separate trials to clear repeat-read suppression. Record notification within two seconds, LED visible under stated light, correct link after user confirmation, and network time separately.
3. Proposed pilot threshold per combination is at least 9/10 prompt successes and 10/10 correct destinations on successful reads. For LED claims also require at least 9/10 visible flashes. Stop on any wrong destination. Repeat weak combinations with load disabled. Redesign or disclose exclusions and retest before advertising.
4. Scan the actual printed QR after assembly in two lighting conditions. Require correct resolution on every test phone. Check legibility after ordinary handling. If NFC fails, QR must still work without an app installation.
5. Use test cards to verify activation, a link change, Lost on/off and wipe from a second phone. Test offline messaging separately. Publish a compatibility list from measurements.

| Revision / unit | Phone / OS / case | LED load / lighting | Prompts / 10 | Visible / 10 | Correct / reads | QR | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pending | — | — | — | — | — | — | — |

## Release each unit

- Confirm control and renewal of the permanent production domain before writing any production tag. Use a separate domain and dataset for disposable prototypes.
- Use the [provisioning process](SECURITY.md). Encode a single NDEF HTTPS URI, e.g. `https://vagalab.vn/t/8X92AZ`. Print exactly that URL as the fallback QR. No PIN or tracking suffix.
- Compare decoded NFC, scanned QR, insert ID and issued record one-to-one. Check the unclaimed screen without activating the customer's card. Apply the selected chip's write protection only after verification. Read back again and verify modification is blocked on a sacrificial sample.
- Quarantine duplicates, mismatches and damaged envelopes. Record batch, public ID, revision, tester and pass/fail separately from customers and secrets. Seal the insert. Do not reuse returned identifiers. Write protection cannot prevent copying a public URL.
