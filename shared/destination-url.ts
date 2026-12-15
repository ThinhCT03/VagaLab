/**
 * Destination URL policy (docs/SECURITY.md "Public content and abuse", docs/API.md conventions).
 * One implementation for the Worker (save and every redirect) and the portal preview, so the
 * owner sees exactly the canonical URL that will be stored. It is a syntactic policy only: it
 * never fetches anything, and passing it does not make a destination safe.
 *
 * Accepted: an absolute https URL with no user info and the default port (":443" is dropped), whose host is a public
 * DNS name of at least two labels (IDNs are stored in their ASCII "xn--" form), at most 2,048
 * characters after canonicalisation. Refused: other schemes, credentials, explicit ports, IP
 * literals in any notation the URL parser accepts, localhost and private or reserved suffixes,
 * single-label and trailing-dot hosts, VagaLab's own domains and the app's own host (no chains
 * back into /t/), and control or whitespace characters anywhere in the raw input.
 */

export const MAX_DESTINATION_LENGTH = 2048;

export type DestinationProblem =
  | "EMPTY"
  | "TOO_LONG"
  | "CONTROL_CHARACTERS"
  | "MALFORMED"
  | "NOT_HTTPS"
  | "CREDENTIALS"
  | "PORT"
  | "IP_ADDRESS"
  | "LOCAL_HOST"
  | "INVALID_HOST"
  | "OWN_DOMAIN";

export type DestinationCheck = { ok: true; url: string; host: string } | { ok: false; problem: DestinationProblem };

/** VagaLab's own domains: a card may never point at another card or at the service itself. */
export const OWN_DOMAINS = ["vagalab.vn"] as const;

/**
 * Hosts that never resolve publicly or are reserved for testing and internal use (RFC 6761,
 * RFC 6762, RFC 8375 and common private zones). Matched as the whole host or as a suffix.
 * This is a fixed reviewed list, not a reputation denylist.
 */
const LOCAL_SUFFIXES = [
  "localhost",
  "local",
  "localdomain",
  "internal",
  "intranet",
  "private",
  "corp",
  "home",
  "lan",
  "home.arpa",
  "arpa",
  "test",
  "invalid",
  "onion",
  "alt",
] as const;

// C0 controls, DEL, C1 controls, and every whitespace or invisible formatting character that the
// URL parser would silently strip or that could disguise a destination.
const FORBIDDEN_CHARACTERS = /[\u0000-\u0020\u007f-\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]/u;

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

function endsWithSuffix(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`);
}

/**
 * Validates and canonicalises a destination. `extraBlockedHosts` adds hosts that are refused
 * like VagaLab's own domains (the Worker passes its APP_ORIGIN host).
 */
export function checkDestinationUrl(raw: unknown, extraBlockedHosts: readonly string[] = []): DestinationCheck {
  if (typeof raw !== "string" || raw.length === 0) return { ok: false, problem: "EMPTY" };
  if (raw.length > MAX_DESTINATION_LENGTH) return { ok: false, problem: "TOO_LONG" };
  if (FORBIDDEN_CHARACTERS.test(raw)) return { ok: false, problem: "CONTROL_CHARACTERS" };
  // Only an explicit absolute https URL: no scheme-relative or bare-host input is completed.
  if (!/^https:\/\//i.test(raw)) {
    const otherScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https:/i.test(raw);
    return { ok: false, problem: otherScheme ? "NOT_HTTPS" : "MALFORMED" };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, problem: "MALFORMED" };
  }
  if (url.protocol !== "https:") return { ok: false, problem: "NOT_HTTPS" };
  // "https://a@b" style user info is refused even when empty ("https://@b").
  if (url.username !== "" || url.password !== "" || /^https:\/\/[^/?#]*@/i.test(raw)) return { ok: false, problem: "CREDENTIALS" };
  // The parser drops the default port (":443"), so any remaining port is nonstandard.
  if (url.port !== "") return { ok: false, problem: "PORT" };

  const host = url.hostname;
  if (host.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(host)) return { ok: false, problem: "IP_ADDRESS" };
  if (host.endsWith(".")) return { ok: false, problem: "INVALID_HOST" };
  if (LOCAL_SUFFIXES.some((suffix) => endsWithSuffix(host, suffix))) return { ok: false, problem: "LOCAL_HOST" };
  const labels = host.split(".");
  if (host.length > 253 || labels.length < 2 || !labels.every((label) => LABEL.test(label))) return { ok: false, problem: "INVALID_HOST" };
  // A numeric last label is never a public TLD; the URL parser may also treat it as IPv4.
  if (/^[0-9]+$/.test(labels[labels.length - 1] as string)) return { ok: false, problem: "INVALID_HOST" };
  const blocked = [...OWN_DOMAINS, ...extraBlockedHosts.map((h) => h.toLowerCase())];
  if (blocked.some((domain) => endsWithSuffix(host, domain))) return { ok: false, problem: "OWN_DOMAIN" };

  const canonical = url.href;
  if (canonical.length > MAX_DESTINATION_LENGTH) return { ok: false, problem: "TOO_LONG" };
  return { ok: true, url: canonical, host };
}

/** The consent version the owner must accept with every SAVE (docs/API.md, PUT actions). */
export const CURRENT_CONSENT_VERSION = "v1";
