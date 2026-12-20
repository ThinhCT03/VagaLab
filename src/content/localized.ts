import type { Locale } from "../lib/i18n";
import { CUSTOM_STATUS_LABEL, CUSTOMIZATION, USE_CASES } from "./b2b";
import { DOC_SECTIONS, DOC_STATUS_LABEL } from "./docs";
import { CUSTOM_STATUS_LABEL_EN, CUSTOMIZATION_EN, USE_CASES_EN } from "./en/b2b";
import { DOC_SECTIONS_EN, DOC_STATUS_LABEL_EN } from "./en/docs";
import { FAQ_GROUPS_EN } from "./en/faq";
import { PRIVACY_DRAFT_EN, PRIVACY_SCOPE_LABEL_EN, PRIVACY_SECTIONS_EN } from "./en/privacy";
import { FAQ_GROUPS } from "./faq";
import { PRIVACY_DRAFT, PRIVACY_SCOPE_LABEL, PRIVACY_SECTIONS } from "./privacy";

/** Long-form content by language. Both versions must keep the same structure (localized.test.ts). */
export const docSections = (locale: Locale) => (locale === "en" ? DOC_SECTIONS_EN : DOC_SECTIONS);
export const docStatusLabel = (locale: Locale) => (locale === "en" ? DOC_STATUS_LABEL_EN : DOC_STATUS_LABEL);
export const faqGroups = (locale: Locale) => (locale === "en" ? FAQ_GROUPS_EN : FAQ_GROUPS);

const B2B = {
  vi: { useCases: USE_CASES, customization: CUSTOMIZATION, statusLabel: CUSTOM_STATUS_LABEL },
  en: { useCases: USE_CASES_EN, customization: CUSTOMIZATION_EN, statusLabel: CUSTOM_STATUS_LABEL_EN },
} as const;
export const b2bContent = (locale: Locale) => B2B[locale];

const PRIVACY = {
  vi: { draft: PRIVACY_DRAFT, scopeLabel: PRIVACY_SCOPE_LABEL, sections: PRIVACY_SECTIONS },
  en: { draft: PRIVACY_DRAFT_EN, scopeLabel: PRIVACY_SCOPE_LABEL_EN, sections: PRIVACY_SECTIONS_EN },
} as const;
export const privacyContent = (locale: Locale) => PRIVACY[locale];
