/**
 * Bio field limits from docs/API.md ("PUT actions"). Lengths count Unicode code points after
 * NFC normalization and trimming, so a Vietnamese name costs the same whether it was typed with
 * precomposed or combining marks. The storefront demo and the future Worker validator share these.
 */
export const BIO_LIMITS = {
  displayName: { min: 1, max: 60 },
  role: { min: 1, max: 80 },
  bio: { min: 1, max: 280 },
  linkLabel: { min: 1, max: 40 },
  links: { min: 0, max: 5 },
} as const;

/** Text exactly as the API would count it: NFC-normalized and trimmed. */
export function normalizeBioText(value: string): string {
  return value.normalize("NFC").trim();
}

/** Number of Unicode code points (not UTF-16 units) in already-normalized text. */
export function codePointLength(value: string): number {
  return Array.from(value).length;
}

/**
 * Cut free-typed input so its NFC form has at most `max` code points. Input within the limit is
 * returned untouched, so an IME composing Vietnamese marks is never rewritten mid-word. Spaces are
 * kept while typing; validation trims. Never splits a surrogate pair.
 */
export function clampCodePoints(value: string, max: number): string {
  const normalized = value.normalize("NFC");
  if (codePointLength(normalized) <= max) return value;
  return Array.from(normalized).slice(0, max).join("");
}
