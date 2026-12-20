import { describe, expect, it } from "vitest";
import { portalMessages } from "../../src/components/portal/messages";
import { b2bContent, docSections, docStatusLabel, faqGroups, privacyContent } from "../../src/content/localized";
import { localeOfPath, localizedPath } from "../../src/lib/i18n";

describe("language paths", () => {
  it.each([
    ["/", "/en"],
    ["/docs", "/en/docs"],
    ["/manage?cardId=2A2A2A&setup=1", "/en/manage?cardId=2A2A2A&setup=1"],
    ["/#faq", "/en#faq"],
    ["/docs#nfc", "/en/docs#nfc"],
    // Only a whole first segment is a language.
    ["/energy", "/en/energy"],
  ])("%s and %s are the same page", (vi, en) => {
    expect(localizedPath(vi, "en")).toBe(en);
    expect(localizedPath(en, "vi")).toBe(vi);
    expect(localizedPath(vi, "vi")).toBe(vi);
    expect(localizedPath(en, "en")).toBe(en);
    expect([localeOfPath(vi), localeOfPath(en)]).toEqual(["vi", "en"]);
  });
});

const VIETNAMESE = /[ăâđêôơưĂÂĐÊÔƠƯ\u1EA0-\u1EF9]/;

/** Keys, array lengths and value types. Ids and links must match exactly, since both share anchors. */
function shape(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((item) => shape(item));
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v, k)]));
  return ["id", "href", "scope", "illustration"].includes(key) ? value : typeof value;
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value !== null && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

const CONTENT = [
  ["guide", docSections],
  ["guide status labels", docStatusLabel],
  ["FAQ", faqGroups],
  ["business", b2bContent],
  ["privacy", privacyContent],
  ["portal messages", portalMessages],
] as const;

describe("English content", () => {
  it.each(CONTENT)("%s keeps the structure of the Vietnamese original and leaves nothing untranslated", (_name, content) => {
    expect(shape(content("en"))).toEqual(shape(content("vi")));
    expect(strings(content("en")).filter((text) => VIETNAMESE.test(text.replaceAll(/\dđ|NĐ-CP/g, "")))).toEqual([]);
  });

  // The same limits as the Vietnamese copy (faq.test.ts, supporting-content.test.ts).
  it.each([
    ["water rating", /\bIP[X\d]{2}\b|waterproof/i],
    ["warranty or lifetime", /\bwarrant|\blifetime\b|\bforever\b/i],
    ["universal compatibility", /\b(all|every|any) (smart)?phones?\b|100%/i],
    ["measured figures", /\d+\s?(cm|mm|lux|mcd|ms|seconds?)\b/i],
    ["unlimited changes", /\bunlimited\b/i],
    ["compliance", /fully compl|\bcertified\b/i],
    ["business promises", /minimum order|\bMOQ\b|\bdiscounts?\b|working days|trusted by/i],
  ])("makes no %s claim", (_name, pattern) => {
    const faq = faqGroups("en").flatMap((group) => group.items).map((item) => item.answer);
    const text = strings([docSections("en"), faq, b2bContent("en"), privacyContent("en")]);
    expect(text.filter((line) => pattern.test(line))).toEqual([]);
  });
});
