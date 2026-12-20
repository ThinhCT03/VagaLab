/**
 * vCard 4.0 (RFC 6350) for GET /t/{id}/contact.vcf: name, optional role and public links only
 * (docs/SPEC.md "Boundaries"). Text values are escaped, lines end in CRLF and are folded at 75
 * octets without splitting a character.
 */
export type VCardInput = { displayName: string; role?: string; urls: readonly string[] };

export function renderVCard({ displayName, role, urls }: VCardInput): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:4.0",
    `FN:${escapeText(displayName)}`,
    ...(role === undefined ? [] : [`TITLE:${escapeText(role)}`]),
    // URI values are not escaped. They are canonical URLs, so they hold no line breaks.
    ...urls.map((url) => `URL:${url}`),
    "END:VCARD",
  ];
  return lines.map((line) => `${foldLine(line)}\r\n`).join("");
}

function escapeText(value: string): string {
  return value.replace(/[\\,;]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let used = 0;
  for (const character of line) {
    const size = encoder.encode(character).byteLength;
    if (used + size > 75) {
      out += "\r\n ";
      used = 1;
    }
    out += character;
    used += size;
  }
  return out;
}
