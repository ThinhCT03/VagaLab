/**
 * Rules for the /b2b brand preview. Pure functions, unit-tested. The name lives only in React
 * state: it is never stored, sent, or added to an inquiry message.
 */

export const BRAND_PREVIEW = {
  /** Fictional example brand shown by default. */
  example: "Lumen Studio",
  /** Maximum length in user-perceived characters, so “Ấ” counts once. */
  maxGraphemes: 24,
  /** Silkscreen wordmark sizes on the card, in SVG units. */
  maxFontSize: 60,
  maxTwoLineFontSize: 42,
  minFontSize: 28,
  /** One-line names below this size wrap onto two lines when they contain a space. */
  wrapBelow: 36,
  /**
   * Widths between the logo slot (x 254) and the diagonal ENIG trace that crosses the top right of
   * the board (x = 646 − y). The second line sits lower, where the trace is further left.
   */
  oneLineWidth: 252,
  twoLineWidths: [262, 226],
} as const;

const segmenter = new Intl.Segmenter("vi", { granularity: "grapheme" });

function graphemes(value: string): string[] {
  return Array.from(segmenter.segment(value), (s) => s.segment);
}

/** NFC-normalises, drops control characters and collapses whitespace. */
export function normalizeBrandName(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

export function brandLength(value: string): number {
  return graphemes(value.normalize("NFC")).length;
}

/**
 * Caps typed input at the grapheme limit without normalising, so an in-progress Vietnamese IME
 * composition is left alone until the limit is reached.
 */
export function clampBrandInput(raw: string): string {
  const parts = graphemes(raw);
  return parts.length <= BRAND_PREVIEW.maxGraphemes ? raw : parts.slice(0, BRAND_PREVIEW.maxGraphemes).join("");
}

/** Rough advance widths for Plus Jakarta Sans Bold, in em. Only used to choose a font size. */
function estimateEm(text: string): number {
  let em = 0;
  for (const ch of graphemes(text)) {
    const base = ch.normalize("NFD").charAt(0);
    if (base === " ") em += 0.28;
    else if (/[MWmw]/u.test(base)) em += 0.86;
    else if (/[A-Z0-9]/u.test(base)) em += 0.68;
    else if (/[ijlt.,'’!|]/u.test(base)) em += 0.32;
    else em += 0.56;
  }
  return em;
}

export type BrandDisplay = {
  /** One or two lines drawn on the card. */
  lines: readonly string[];
  /** The full name, for labels. */
  name: string;
  /** First character, upper-cased, for the monogram plate. */
  monogram: string;
  fontSize: number;
  /** Width each line must fit, in SVG units; the overlay compresses a line that still overflows. */
  widths: readonly number[];
  /** True when the field is empty and the example name is shown instead. */
  isExample: boolean;
};

const fontFor = (text: string, width: number) => width / Math.max(estimateEm(text), 0.01);
const clamp = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));

export function brandDisplay(raw: string): BrandDisplay {
  const cleaned = normalizeBrandName(clampBrandInput(raw));
  const name = cleaned === "" ? BRAND_PREVIEW.example : cleaned;
  const first = graphemes(name)[0] ?? "V";
  const base = { name, monogram: first.toLocaleUpperCase("vi"), isExample: cleaned === "" };

  const single = fontFor(name, BRAND_PREVIEW.oneLineWidth);
  const words = name.split(" ");
  if (single >= BRAND_PREVIEW.wrapBelow || words.length < 2) {
    return {
      ...base,
      lines: [name],
      widths: [BRAND_PREVIEW.oneLineWidth],
      fontSize: clamp(single, BRAND_PREVIEW.minFontSize, BRAND_PREVIEW.maxFontSize),
    };
  }

  // Choose the word break that allows the largest common font size for both lines.
  const [w1, w2] = BRAND_PREVIEW.twoLineWidths;
  let best = { size: 0, lines: [name] as string[] };
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(" ");
    const l2 = words.slice(i).join(" ");
    const size = Math.min(fontFor(l1, w1), fontFor(l2, w2));
    if (size > best.size) best = { size, lines: [l1, l2] };
  }
  return {
    ...base,
    lines: best.lines,
    widths: BRAND_PREVIEW.twoLineWidths,
    fontSize: clamp(best.size, BRAND_PREVIEW.minFontSize, BRAND_PREVIEW.maxTwoLineFontSize),
  };
}
