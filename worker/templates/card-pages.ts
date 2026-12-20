import { initialsOf } from "../../shared/bio";
import { BANNER_ART, BANNER_LOGO, BANNER_VIEWBOX } from "../../shared/brand-art";
import type { BioProfile } from "../../shared/dto";
import { formatPhone } from "../../shared/phone";
import { html, type SafeHtml } from "../html/escape";
import { type PageLocale, renderDocument } from "./document";

/**
 * Public pages of an ACTIVE Bio card and a LOST card (docs/SPEC.md). Plain escaped HTML without
 * scripts, forms or third-party resources. Each page gets only the fields its state may show.
 * The owner's text is shown as written; only VagaLab's own labels change with the language.
 */

const join = (parts: readonly SafeHtml[]): SafeHtml => ({ __safeHtml: parts.map((part) => part.__safeHtml).join("") });
const EMPTY: SafeHtml = { __safeHtml: "" };

const COPY = {
  vi: {
    save: "Lưu danh bạ",
    links: "Liên kết",
    bioFoot: "Nội dung do chủ thẻ đăng. VagaLab không xác minh danh tính hay các trang được liên kết.",
    lostState: "Thẻ đang được báo mất",
    lostTitle: "Cảm ơn bạn đã nhặt được thẻ này.",
    phone: "Số điện thoại chủ thẻ",
    call: "Gọi cho chủ thẻ",
    lostFoot: "Nội dung thẻ đang được ẩn. Trang này không ghi lại vị trí của bạn.",
  },
  en: {
    save: "Save contact",
    links: "Links",
    bioFoot: "Content posted by the card owner. VagaLab does not verify identities or the linked pages.",
    lostState: "This card has been reported lost",
    lostTitle: "Thank you for finding this card.",
    phone: "Owner's phone number",
    call: "Call the owner",
    lostFoot: "The card's content is hidden. This page does not record your location.",
  },
} as const;

/** 24-unit stroke icons drawn for these pages; constants only. */
const icon = (paths: string, size = 20): SafeHtml => ({
  __safeHtml: `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
});
const CONTACT_ICON = icon('<circle cx="9" cy="8" r="4"/><path d="M2 20a7 7 0 0 1 14 0M19 8v6M16 11h6"/>');
const OPEN_ICON = icon('<path d="M7 17 17 7M9 7h8v8"/>', 18);
const PHONE_ICON = icon(
  '<path d="M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z"/>',
);
const BANNER: SafeHtml = {
  __safeHtml: `<div class="banner"><svg aria-hidden="true" viewBox="${BANNER_VIEWBOX}" width="480" height="152">${BANNER_ART}${BANNER_LOGO}</svg></div>`,
};

/** The note, a link home and the same page in the other language. */
function footer(cardId: string, locale: PageLocale, note: string): SafeHtml {
  const en = locale === "en";
  return html`<footer class="foot"><p>${note}</p>
<nav><a href="${en ? "/en" : "/"}">VagaLab</a>${
    en ? html`<a href="/t/${cardId}" lang="vi" hreflang="vi">Tiếng Việt</a>` : html`<a href="/t/${cardId}?lang=en" lang="en" hreflang="en">English</a>`
  }</nav></footer>`;
}

/** First character of a label for its tile, whole even for composed or astral characters. */
const tileLetter = (label: string): string => (Array.from(label.normalize("NFC"))[0] ?? "").toLocaleUpperCase("vi");

export type BioPage = {
  cardId: string;
  revision: number;
  bio: BioProfile;
  /** Links that passed the destination policy for this request, with the host to show. */
  links: readonly { label: string; url: string; host: string }[];
  locale: PageLocale;
};

export function renderBioPage({ cardId, revision, bio, links, locale }: BioPage): string {
  const copy = COPY[locale];
  const items = links.map(
    (link) =>
      html`<li><a href="${link.url}" rel="noopener noreferrer nofollow"><span class="tile" aria-hidden="true">${tileLetter(link.label)}</span><span class="text"><strong>${link.label}</strong><span>${link.host}</span></span>${OPEN_ICON}</a></li>`,
  );
  return renderDocument({
    locale,
    title: bio.displayName,
    body: html`<main class="card"><article class="sheet">
${BANNER}
<div class="body">
<p class="avatar" aria-hidden="true">${initialsOf(bio.displayName)}</p>
<h1>${bio.displayName}</h1>
${bio.role === undefined ? EMPTY : html`<p class="role">${bio.role}</p>`}
${bio.bio === undefined ? EMPTY : html`<p class="about">${bio.bio}</p>`}
<a class="button" href="/t/${cardId}/contact.vcf?v=${revision}">${CONTACT_ICON}${copy.save}</a>
${items.length === 0 ? EMPTY : html`<ul class="links" aria-label="${copy.links}">${join(items)}</ul>`}
</div></article>
${footer(cardId, locale, copy.bioFoot)}
</main>`,
  });
}

export type LostPage = { cardId: string; lostPhone: string; lostNote: string | null; locale: PageLocale };

/** Recovery only: nothing from the hidden destination, no location, no contact download. */
export function renderLostPage({ cardId, lostPhone, lostNote, locale }: LostPage): string {
  const copy = COPY[locale];
  return renderDocument({
    locale,
    title: copy.lostState,
    body: html`<main class="card lost"><article class="sheet"><div class="body">
<p class="state">${copy.lostState}</p>
<h1>${copy.lostTitle}</h1>
${lostNote === null ? EMPTY : html`<p class="note">${lostNote}</p>`}
<p class="phone"><span>${copy.phone}</span><b>${formatPhone(lostPhone)}</b></p>
<a class="button" href="tel:${lostPhone}">${PHONE_ICON}${copy.call}</a>
</div></article>
${footer(cardId, locale, copy.lostFoot)}
</main>`,
  });
}
