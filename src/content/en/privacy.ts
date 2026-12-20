/**
 * English draft privacy notice. Same sections, ids, scopes and statements as ../privacy.ts; change
 * both together. The Vietnamese text is the reference until the legal review (roadmap slice 7).
 */
import type { PrivacyScope, PrivacySection } from "../privacy";

export const PRIVACY_SCOPE_LABEL_EN: Record<PrivacyScope, string> = {
  current: "Today",
  planned: "Planned",
  pending: "To be confirmed",
};

export const PRIVACY_DRAFT_EN = {
  status: "Draft",
  date: "13/12/2026",
  notice:
    "This draft explains openly how the website works today and how the card platform is planned to handle data. It is not the official policy, has not been reviewed by a lawyer and does not confirm compliance with any regulation. It is a translation: if the two versions differ, the Vietnamese one applies.",
} as const;

export const PRIVACY_SECTIONS_EN: readonly PrivacySection[] = [
  {
    id: "pham-vi",
    index: "01",
    title: "Introduction and scope",
    short: "Scope",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "This draft covers the VagaLab website (home page, guides, business page and card management page) and the Signature NFC Card platform once cards are released.",
      },
      {
        kind: "p",
        text: "Each section is marked “Today” if it describes how the website works now, “Planned” if it describes the card platform being built, or “To be confirmed” if something has not been decided. Cards have not been released and the management page is not live, so the planned sections do not yet process anyone's real data.",
      },
      {
        kind: "p",
        text: "The draft is being checked against the legal texts below. Listing them does not mean that VagaLab already meets them in full; the legal review will be finished before launch.",
      },
      {
        kind: "links",
        items: [
          {
            label: "Law on Personal Data Protection No. 91/2025/QH15",
            href: "https://chinhphu.vn/?docid=214590&pageid=27160",
            note: "Issued 26/06/2025, in force from 01/01/2026. In Vietnamese.",
          },
          {
            label: "Decree 356/2025/NĐ-CP",
            href: "https://vanban.chinhphu.vn/?docid=216387&pageid=27160",
            note: "Details the Law on Personal Data Protection, issued 31/12/2025, in force from 01/01/2026. In Vietnamese.",
          },
          {
            label: "Law on E-commerce No. 122/2025/QH15",
            href: "https://vanban.chinhphu.vn/?classid=1&docid=216503&pageid=27160",
            note: "Relevant to presenting and selling products online. In Vietnamese.",
          },
        ],
      },
    ],
  },
  {
    id: "truy-cap",
    index: "02",
    title: "Data when you visit the website",
    short: "Visiting the site",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "The website is served through Cloudflare's infrastructure. Like any web server, it receives technical data about each visit, such as the IP address, browser information, requested address and time, in order to return the page to you and prevent abuse. The infrastructure provider's logs follow its own terms.",
      },
      {
        kind: "list",
        items: [
          "Public pages set no cookies, use no analytics or advertising trackers and load no third-party code.",
          "Fonts are hosted with the website, so your browser sends no request to an external font service.",
          "If you choose the light theme, that choice is kept in your own browser (localStorage) and is never sent anywhere. Switching back to dark removes it.",
          "VagaLab's own code only logs fixed error labels, never request contents, card links, cookies or PINs.",
        ],
      },
      { kind: "pending", items: ["How long the infrastructure provider keeps logs"] },
    ],
  },
  {
    id: "minh-hoa",
    index: "03",
    title: "Interactive demos",
    short: "Demos",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "The “Features” section of the home page and the brand preview on the business page let you type a name, role or brand name to preview it. What you type stays in the memory of the browser tab and disappears when you reload the page.",
      },
      {
        kind: "list",
        items: [
          "The text is not sent to a server, not saved in browser storage and not used to create a card.",
          "The NFC tap simulation does not ask for NFC, location or contacts permission on your phone.",
          "The bank details and phone numbers in the demos are fictional.",
        ],
      },
    ],
  },
  {
    id: "loi-nhan",
    index: "04",
    title: "Copying a message and contacting us",
    short: "Messages",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "The message composer turns your choices into a piece of text. The website has no form that submits anything and does not collect email addresses or phone numbers.",
      },
      {
        kind: "list",
        items: [
          "The website only writes to the clipboard when you press “Copy message”, and never reads your clipboard.",
          "The brand name you type in the preview is not added to the message.",
          "A campaign code in the link (the ma parameter) is only added to the message if it is on the configured list; any other value is ignored.",
          "You send the message yourself through Zalo or Messenger once those channels are announced. Your message and account are then handled under that platform's policy.",
        ],
      },
    ],
  },
  {
    id: "du-lieu-the",
    index: "05",
    title: "NFC card data",
    short: "Card data",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "The NFC chip and the QR code on the card only hold a permanent link containing the card ID. The chip does not hold a profile, an account number or a PIN. The content you choose to show is stored on the server and can be changed at any time.",
      },
      {
        kind: "list",
        items: [
          "The content being shown: a redirect link, a profile, bank transfer details or lost-card details, depending on the mode you choose.",
          "Your confirmation that the content may be public, and the “Opens” counter, which only the card owner can see.",
          "The counter is only an estimated number of opens; the system does not record who opened the card.",
        ],
      },
    ],
  },
  {
    id: "ho-so",
    index: "06",
    title: "Public profile information",
    short: "Public profile",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "The profile and links you save are shown to anyone who has the card's link, including someone who finds the card or receives a photo of its QR code. The management page will say so plainly: “Anyone with the link can see this”.",
      },
      {
        kind: "list",
        items: [
          "Only the fields in use are public. Old content is replaced when you save.",
          "Don't put information in the profile that you don't want to be public.",
        ],
      },
    ],
  },
  {
    id: "id-pin",
    index: "07",
    title: "Card ID and PIN",
    short: "ID and PIN",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "Each card has a public ID and a six-digit PIN printed on the activation slip that comes with it. The PIN is not printed on the card or in the QR code.",
      },
      {
        kind: "list",
        items: [
          "The system only stores a check value derived from the PIN, not the PIN itself, and never shows the PIN again.",
          "VagaLab never asks for your PIN in a message.",
          "PIN attempts are limited per card and per source. The system counts them with keyed values and does not store the original IP address in the application database.",
          "Once you change the PIN, the old one cannot be recovered.",
        ],
      },
    ],
  },
  {
    id: "vietqr",
    index: "08",
    title: "Optional VietQR details",
    short: "VietQR",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "If you turn on bank transfers, the bank name, account number and account holder's name are shown publicly to people who open the card so that they can transfer money to you. This feature will only open after it has been tested with banking apps.",
      },
      {
        kind: "list",
        items: [
          "VagaLab does not process transactions, hold money or verify identities.",
          "Account details are never placed in third-party links or in logs.",
        ],
      },
    ],
  },
  {
    id: "bao-mat",
    index: "09",
    title: "Contact details in Lost mode",
    short: "Lost mode",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "When you turn on Lost mode, the note and contact phone number you enter are shown to whoever finds the card.",
      },
      {
        kind: "list",
        items: [
          "The phone number is only shown while the card is in Lost mode and is deleted when you turn it off or erase the card.",
          "You have to confirm that the number may be public every time you turn it on.",
          "The platform does not collect the location of the card, of you or of the person who finds it.",
        ],
      },
    ],
  },
  {
    id: "phien",
    index: "10",
    title: "Sessions and security",
    short: "Sessions",
    scope: "planned",
    blocks: [
      {
        kind: "p",
        text: "When you sign in to the management page with your ID and PIN, your browser receives a strictly necessary session cookie that keeps you signed in. It is used only for the management page and never for tracking.",
      },
      {
        kind: "list",
        items: [
          "Sessions expire after at most 2 hours. The server only stores a hash of the session token.",
          "Changing the PIN, erasing the card or signing out ends the session concerned; changing the PIN and erasing the card end every session of that card.",
          "The management page is never cached and is not indexed by search engines.",
        ],
      },
    ],
  },
  {
    id: "luu-giu",
    index: "11",
    title: "Keeping and deleting data",
    short: "Retention",
    scope: "planned",
    blocks: [
      { kind: "p", text: "The periods below are design targets and have not been confirmed for real operation." },
      {
        kind: "list",
        items: [
          "Sessions: expire after 2 hours.",
          "PIN attempt counters: expire after 15 minutes.",
          "Diagnostic data: we propose keeping it for 7 days in aggregated form, without request contents, card links, cookies or PINs.",
          "Erasing a card deletes its content, lost-card details, recorded confirmations and counter. The ID and the PIN check value are kept so that the card can be used again.",
        ],
      },
      {
        kind: "p",
        text: "Erasing a card cannot recall what other people already saved or received, such as downloaded contacts, screenshots or pages they have open.",
      },
      {
        kind: "pending",
        items: ["How long backups are kept", "How a card is retired permanently", "How long sales conversations on Zalo or Messenger are kept"],
      },
    ],
  },
  {
    id: "dich-vu-ngoai",
    index: "12",
    title: "External services",
    short: "External services",
    scope: "current",
    blocks: [
      {
        kind: "list",
        items: [
          "Cloudflare: serves the website, handles requests and, once the card platform is running, stores card data.",
          "Zalo and Messenger: only when you choose to open them to send a message. Your browser may tell that platform that you came from the VagaLab website.",
          "External links in a profile or redirect are chosen by the card owner. The destination has its own policy.",
        ],
      },
      { kind: "pending", items: ["Where data is stored and who processes it in real operation"] },
    ],
  },
  {
    id: "quyen",
    index: "13",
    title: "Your rights and how to send a request",
    short: "Your rights",
    scope: "pending",
    blocks: [
      {
        kind: "p",
        text: "Personal data protection law gives you rights such as being informed about processing, giving or withdrawing consent, and accessing, correcting and asking for the deletion of your data. Once the card platform is running, card owners can edit their content, turn off Lost mode or erase everything on the management page.",
      },
      {
        kind: "p",
        text: "The website currently stores no personal data about visitors in VagaLab's database. Channels for data requests and for reporting abusive content will be announced before cards are released.",
      },
      { kind: "pending", items: ["Channel for personal data requests", "Response time for requests", "Channel for reporting abusive content"] },
    ],
  },
  {
    id: "van-hanh",
    index: "14",
    title: "Operator and contact",
    short: "Operator",
    scope: "pending",
    blocks: [
      { kind: "p", text: "Full details of the organisation responsible for running VagaLab will be published before sales open." },
      { kind: "pending", items: ["Name of the operator", "Business registration details", "Contact address", "Official email or contact channel"] },
    ],
  },
  {
    id: "cap-nhat",
    index: "15",
    title: "Changes to this notice",
    short: "Changes",
    scope: "current",
    blocks: [
      {
        kind: "p",
        text: "This draft will be revised when the platform changes or after the legal review. The official version will state its effective date at the top, and important changes will be pointed out on this page.",
      },
    ],
  },
];
