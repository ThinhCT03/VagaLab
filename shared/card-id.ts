/** 32-symbol alphabet from docs/API.md: no 0, 1, I or O. */
export const CARD_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CARD_ID_LENGTH = 6;

const CARD_ID_PATTERN = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

/**
 * Trims and ASCII-uppercases a raw card ID, then validates it.
 * Returns null for any value that is not a valid ID. Non-ASCII letters are never case-folded.
 */
export function normalizeCardId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const upper = raw.trim().replace(/[a-z]/g, (c) => c.toUpperCase());
  return CARD_ID_PATTERN.test(upper) ? upper : null;
}
