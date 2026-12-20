/** English /b2b copy. Same items, order and claims as ../b2b.ts; change both together. */
import type { CustomOption, CustomStatus, UseCase } from "../b2b";

export const USE_CASES_EN: readonly UseCase[] = [
  {
    id: "staff",
    index: "01",
    title: "Staff business cards",
    scenario: "One card per employee with your company's identity. A tap opens their profile or contact page.",
    detail: "When staff change, the content is erased and the card can go to someone new with a new PIN.",
  },
  {
    id: "gifts",
    index: "02",
    title: "Corporate gifts",
    scenario: "A gift made from a real circuit board that stays useful after the day it is given.",
    detail: "The link on the card can later move to a thank-you page, a catalogue or new information, without collecting the cards.",
  },
  {
    id: "events",
    index: "03",
    title: "Conferences and tech events",
    scenario: "Cards for speakers and organisers: tap to open a profile, slides or the schedule.",
    detail: "After the event, each holder changes the content for the next programme.",
  },
  {
    id: "hackathon",
    index: "04",
    title: "Hackathons and maker communities",
    scenario: "A keepsake with an engineering spirit for participants and mentors.",
    detail: "Each card can open a project page, the results or a community channel chosen by the person holding it.",
  },
  {
    id: "partners",
    index: "05",
    title: "Partner gift sets",
    scenario: "The card, the acrylic set and the packaging combined into one considered gift.",
    detail: "Each card has its own ID and QR code, so every partner gets their own landing page.",
  },
];

export const CUSTOM_STATUS_LABEL_EN: Record<CustomStatus, string> = {
  design: "Part of the Gen 1 design",
  proposed: "Proposed · needs samples and engineering approval",
  later: "Software service for later · not available",
};

export const CUSTOMIZATION_EN: readonly CustomOption[] = [
  {
    title: "Configurable digital destination",
    body: "Each card redirects to a link or opens a profile, and can be changed online without rewriting the chip.",
    status: "design",
  },
  {
    title: "Individual QR code and card ID",
    body: "The back of every card has its own QR code and card ID, for phones without NFC.",
    status: "design",
  },
  {
    title: "Acrylic protection set",
    body: "Two clear acrylic plates covering both sides of the PCB, an optional accessory that can be taken off.",
    status: "design",
  },
  {
    title: "Brand identity on the PCB",
    body: "Your logo or brand name in silkscreen or ENIG copper, placed in the card's identity area.",
    status: "proposed",
  },
  {
    title: "PCB colour and artwork",
    body: "Trace artwork or a solder mask colour that follows your identity. The NFC antenna area has to be checked again.",
    status: "proposed",
  },
  {
    title: "Personal names",
    body: "A printed or engraved name on each card for your team or speakers.",
    status: "proposed",
  },
  {
    title: "Gift packaging",
    body: "Branded box and greeting card ideas for partner sets.",
    status: "proposed",
  },
  {
    title: "Business plan",
    body: "Central administration, team management, bulk updates and data export. This is a recurring software service, separate from card orders, and it is not available yet.",
    status: "later",
  },
];
