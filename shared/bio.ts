import { BIO_LIMITS, codePointLength, normalizeBioText } from "./bio-limits.ts";
import { checkDestinationUrl } from "./destination-url.ts";
import type { BioLink, BioProfile } from "./dto.ts";

/**
 * Bio validation (docs/API.md, "PUT actions"), used by the Worker before storing and by the portal
 * for field errors and the preview. Text is NFC-normalised, trimmed and counted in code points.
 * Links go through the same destination policy as a redirect. `vietQr` is refused: bank details stay
 * closed until the offline QR exists and has been checked in real banking apps (docs/ROADMAP.md).
 */

export type TextProblem = "REQUIRED" | "TOO_LONG" | "FORBIDDEN_CHARACTERS";
export type TextCheck = { ok: true; value: string } | { ok: false; problem: TextProblem };

// C0/C1 controls, line separators, lone surrogates, and invisible or direction-changing characters
// that could disguise a name or link label. The zero-width joiner stays allowed: emoji need it.
const FORBIDDEN_TEXT = /[\p{Cc}\p{Cs}\u00ad\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/u;

export function checkText(raw: unknown, limits: { min: number; max: number }): TextCheck {
  if (typeof raw !== "string") return { ok: false, problem: "REQUIRED" };
  const value = normalizeBioText(raw);
  const length = codePointLength(value);
  if (length < limits.min) return { ok: false, problem: "REQUIRED" };
  if (length > limits.max) return { ok: false, problem: "TOO_LONG" };
  // Checked on the raw input too: trimming would hide a leading or trailing line break or BOM.
  if (FORBIDDEN_TEXT.test(raw) || FORBIDDEN_TEXT.test(value)) return { ok: false, problem: "FORBIDDEN_CHARACTERS" };
  return { ok: true, value };
}

export const LOST_NOTE_LIMITS = { min: 1, max: 280 } as const;

/** SHAPE: unknown, missing or mistyped structure (400). FIELD: one value is invalid (422). */
export type BioCheck = { ok: true; bio: BioProfile } | { ok: false; kind: "SHAPE" } | { ok: false; kind: "FIELD"; field: string };

/** `blockedHosts` are refused like VagaLab's own domains: the caller passes the app's own host. */
export function checkBio(raw: unknown, blockedHosts: readonly string[]): BioCheck {
  if (!isRecord(raw) || !hasKeys(raw, ["displayName", "links"], ["role", "bio", "vietQr"])) return { ok: false, kind: "SHAPE" };
  if (!Array.isArray(raw.links)) return { ok: false, kind: "SHAPE" };
  if (Object.hasOwn(raw, "vietQr")) return invalid("bio.vietQr");

  const displayName = checkText(raw.displayName, BIO_LIMITS.displayName);
  if (!displayName.ok) return invalid("bio.displayName");
  const bio: BioProfile = { displayName: displayName.value, links: [] };
  if (raw.role !== undefined) {
    const role = checkText(raw.role, BIO_LIMITS.role);
    if (!role.ok) return invalid("bio.role");
    bio.role = role.value;
  }
  if (raw.bio !== undefined) {
    const text = checkText(raw.bio, BIO_LIMITS.bio);
    if (!text.ok) return invalid("bio.bio");
    bio.bio = text.value;
  }

  if (raw.links.length > BIO_LIMITS.links.max) return invalid("bio.links");
  for (const [index, link] of raw.links.entries()) {
    if (!isRecord(link) || !hasKeys(link, ["label", "url"], [])) return { ok: false, kind: "SHAPE" };
    const label = checkText(link.label, BIO_LIMITS.linkLabel);
    if (!label.ok) return invalid(`bio.links.${index}.label`);
    const url = checkDestinationUrl(link.url, blockedHosts);
    if (!url.ok) return invalid(`bio.links.${index}.url`);
    bio.links.push({ label: label.value, url: url.url });
  }

  return { ok: true, bio };
}

/**
 * Stored links that still pass the policy unchanged, with the host to show. A link that a later
 * policy refuses is dropped from the page and the vCard rather than followed.
 */
export function publicLinks(links: readonly BioLink[], blockedHosts: readonly string[]): (BioLink & { host: string })[] {
  return links.flatMap((link) => {
    const check = checkDestinationUrl(link.url, blockedHosts);
    return check.ok && check.url === link.url ? [{ ...link, host: check.host }] : [];
  });
}

/**
 * Avatar initials, Vietnamese style: the given name is the last word, so “Trần Minh An” → “MA”.
 * One word gives one letter. Used by the Bio page, the portal preview and the storefront demo.
 */
export function initialsOf(displayName: string): string {
  const words = normalizeBioText(displayName).split(/\s+/u).filter(Boolean);
  return words
    .slice(-2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase("vi");
}

function invalid(field: string): { ok: false; kind: "FIELD"; field: string } {
  return { ok: false, kind: "FIELD", field };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[]): boolean {
  return required.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}
