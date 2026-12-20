/** English FAQ. Same groups, ids, order and claims as ../faq.ts; change both together. */
import { formatPrice, pricingFor, type PriceTier } from "../../lib/public-config";
import type { FaqGroup } from "../faq";

function tier(id: PriceTier["id"]): PriceTier {
  const found = pricingFor("en").tiers.find((t) => t.id === id);
  if (!found) throw new Error(`missing price tier ${id}`);
  return found;
}

const basic = tier("basic");
const pro = tier("pro");

export const FAQ_GROUPS_EN: readonly FaqGroup[] = [
  {
    id: "san-pham",
    title: "Product and technology",
    items: [
      {
        id: "tuong-thich",
        question: "Will VagaLab work with my phone?",
        answer: [
          "The card holds a standard NFC web link, the kind most phones with NFC can read: bring the back of the phone to the “TAP HERE” zone, then open the notification that appears. On some Android phones you need to turn NFC on in the settings.",
          "The card is still a prototype, so VagaLab does not promise any particular model yet. A list of phones we have actually tried will be published after testing on samples. If tapping does not work, the QR code on the back always opens the same address.",
        ],
      },
      {
        id: "pin",
        question: "Does the card need a battery or charging?",
        answer: [
          "No. The card has no battery and never needs charging: the NFC chip and the amber LED draw their energy from your phone's RF field when you tap.",
          "The brightness of the light and the reading distance will be measured and published after tests on real samples.",
        ],
      },
      {
        id: "khong-nfc",
        question: "What if a phone has no NFC?",
        answer: [
          "The back of the card has its own printed QR code. Open the camera or a scanner app and scan it to reach the same page an NFC tap would open. Both ways need an internet connection.",
        ],
      },
      {
        id: "chiu-nuoc",
        question: "Is the card waterproof or scratch-resistant?",
        answer: [
          "We can't say yet. The card is an FR4 board with a black solder mask and ENIG-plated copper, but its resistance to water, humidity and scratches will only be stated after tests on samples.",
          "Until then, avoid soaking it, bending it or letting it rub against metal keys. The clear acrylic set is an optional accessory that covers both sides of the PCB.",
        ],
      },
    ],
  },
  {
    id: "su-dung",
    title: "Using it and security",
    items: [
      {
        id: "ung-dung",
        question: "Do I need to install an app?",
        answer: [
          "No. The other person only needs the browser on their phone. You manage the card at vagalab.vn/manage with the card ID and PIN, without creating an account or giving an email address.",
        ],
      },
      {
        id: "doi-duong-dan",
        question: "How many times can I change the link?",
        answer: [
          "The Basic plan is expected to include free link changes. You make them online on the management page while the NFC chip and the QR code stay the same; the next time the card is opened it goes to the new address.",
        ],
      },
      {
        id: "nguoi-khac",
        question: "Can someone else change my card's information?",
        answer: [
          "Editing the content requires the 6-digit PIN that comes with the card. The PIN is not printed on the PCB or in the QR code; it is on a separate activation slip, and the number of wrong attempts is limited. Keep the slip safe and change the PIN when you pass the card on.",
          "Anyone with the link can see what you publish, so don't put private information on the card.",
        ],
      },
      {
        id: "quen-pin",
        question: "What if I forget my PIN?",
        answer: [
          "VagaLab cannot see or recover your PIN, and has no way to unlock the card for you. If you have not changed it, the original PIN is still on the activation slip.",
          "If you changed the PIN and then forgot it, you can contact support to discuss replacing the card. Store the new PIN somewhere safe as soon as you change it.",
        ],
      },
    ],
  },
  {
    id: "gia",
    title: "Pricing and service",
    items: [
      {
        id: "basic-pro",
        question: "What is the difference between Basic and Pro?",
        answer: [
          `Basic (${formatPrice(basic.price, "en")}, one-time payment, card included) covers the card and the main features: link changes, a basic profile and vCard, VietQR, Lost mode and the management page.`,
          `Pro (${formatPrice(pro.price, "en")} per year, card not included) is an optional software upgrade that adds the Premium profile, Smart Rules, statistics, Lead Capture and CSV export.`,
          `Both are expected to launch in ${basic.availability} and are not on sale yet. These are target prices and may change before launch.`,
        ],
      },
      {
        id: "het-pro",
        question: "Does the card keep working if I stop renewing Pro?",
        answer: [
          "Yes. When Pro ends, the card keeps running with the Basic features; only the Pro-only features pause. The hardware stays the same whether you upgrade or stop upgrading.",
        ],
      },
    ],
  },
];
