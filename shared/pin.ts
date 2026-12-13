const PIN_PATTERN = /^[0-9]{6}$/;

/** A PIN is exactly six ASCII digits kept as a string, so leading zeroes survive. No coercion. */
export function isValidPinFormat(raw: unknown): raw is string {
  return typeof raw === "string" && PIN_PATTERN.test(raw);
}
