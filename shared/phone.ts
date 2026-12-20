/**
 * Recovery phone for Lost mode (docs/API.md, LOST_ON): normalised to E.164, 8–15 digits after the
 * plus sign. One implementation for the Worker and the portal, so the owner confirms exactly the
 * number that finders will dial.
 *
 * Accepted: "+<country>…", "00<country>…" and Vietnamese national numbers starting with 0, with
 * spaces, dots, hyphens and parentheses as separators. Vietnamese numbers must have 9 or 10 digits
 * after the country code, which refuses a kept trunk zero ("+84 0912…") and short service numbers.
 */
const E164 = /^\+[1-9][0-9]{7,14}$/;

export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 40) return null;
  const trimmed = raw.trim();
  if (!/^\+?[0-9 .()\-]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/[ .()\-]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  else if (digits.startsWith("0")) digits = `+84${digits.slice(1)}`;
  if (!isE164(digits)) return null;
  if (digits.startsWith("+84") && !/^\+84[1-9][0-9]{8,9}$/.test(digits)) return null;
  return digits;
}

/** A canonical number, safe to place after "tel:". */
export function isE164(value: string): boolean {
  return E164.test(value);
}

/** Grouped for reading only: "+84 912 345 678". Other countries are shown as stored. */
export function formatPhone(e164: string): string {
  const match = /^\+84([0-9]{3})([0-9]{3})([0-9]{3,4})$/.exec(e164);
  return match ? `+84 ${match[1]} ${match[2]} ${match[3]}` : e164;
}
