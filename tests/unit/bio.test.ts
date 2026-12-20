import { describe, expect, it } from "vitest";
import { checkBio, checkText, initialsOf, publicLinks } from "../../shared/bio";
import { formatPhone, normalizePhone } from "../../shared/phone";
import { renderBioPage, renderLostPage } from "../../worker/templates/card-pages";
import { renderVCard } from "../../worker/vcard";

const link = { label: "Portfolio", url: "https://example.com/work" };

describe("checkBio", () => {
  it("normalises text to NFC, trims, canonicalises links and keeps only known fields", () => {
    const check = checkBio({ displayName: "  Trần Minh An ".normalize("NFD"), role: "Kỹ sư", bio: "Xin chào 👨‍🔧", links: [{ label: " Blog ", url: "https://EXAMPLE.com" }] }, []);
    expect(check).toEqual({
      ok: true,
      bio: { displayName: "Trần Minh An".normalize("NFC"), role: "Kỹ sư", bio: "Xin chào 👨‍🔧", links: [{ label: "Blog", url: "https://example.com/" }] },
    });
  });

  it("accepts the limits in code points and refuses one more", () => {
    expect(checkBio({ displayName: "😀".repeat(60), role: "r".repeat(80), bio: "b".repeat(280), links: Array(5).fill({ ...link, label: "l".repeat(40) }) }, []).ok).toBe(true);
    const field = (value: unknown) => {
      const check = checkBio(value, []);
      return check.ok ? null : check.kind === "FIELD" ? check.field : check.kind;
    };
    expect(field({ displayName: "😀".repeat(61), links: [] })).toBe("bio.displayName");
    expect(field({ displayName: "   ", links: [] })).toBe("bio.displayName");
    expect(field({ displayName: "An", role: "r".repeat(81), links: [] })).toBe("bio.role");
    expect(field({ displayName: "An", role: "", links: [] })).toBe("bio.role");
    expect(field({ displayName: "An", bio: "b".repeat(281), links: [] })).toBe("bio.bio");
    expect(field({ displayName: "An", links: Array(6).fill(link) })).toBe("bio.links");
    expect(field({ displayName: "An", links: [link, { ...link, label: "l".repeat(41) }] })).toBe("bio.links.1.label");
    expect(field({ displayName: "An", links: [{ ...link, url: "http://example.com" }] })).toBe("bio.links.0.url");
    expect(field({ displayName: "An", links: [{ ...link, url: "javascript:alert(1)" }] })).toBe("bio.links.0.url");
  });

  it("refuses unknown structure, the app's own host and bank details", () => {
    for (const value of [null, [], "x", {}, { displayName: "An" }, { displayName: "An", links: {} }, { displayName: "An", links: [], avatar: "x" }, { displayName: "An", links: [{ ...link, icon: "x" }] }, { displayName: "An", links: ["x"] }]) {
      expect(checkBio(value, []), JSON.stringify(value)).toEqual({ ok: false, kind: "SHAPE" });
    }
    expect(checkBio({ displayName: "An", links: [{ ...link, url: "https://cards.example/t/2A2A2A" }] }, ["cards.example"])).toEqual({ ok: false, kind: "FIELD", field: "bio.links.0.url" });
    expect(checkBio({ displayName: "An", links: [], vietQr: { bankBin: "970436", accountNo: "0123456789", accountName: "AN" } }, [])).toEqual({ ok: false, kind: "FIELD", field: "bio.vietQr" });
  });

  it.each([["line\nbreak"], ["nul\u0000"], ["\u202eevil"], ["zero\u200bwidth"], ["\ufeffbom"], ["lone\ud800"], ["trailing\n"]])("refuses control, bidi and invisible characters in %j", (value) => {
    expect(checkText(value, { min: 1, max: 60 })).toEqual({ ok: false, problem: "FORBIDDEN_CHARACTERS" });
  });
});

describe("publicLinks and initials", () => {
  it("drops stored links that no longer pass or are not canonical", () => {
    const links = [link, { label: "Own", url: "https://vagalab.vn/t/2A2A2A" }, { label: "Raw", url: "https://EXAMPLE.com/x" }, { label: "App", url: "https://cards.example/" }];
    expect(publicLinks(links, ["cards.example"])).toEqual([{ ...link, host: "example.com" }]);
  });

  it("uses the last two words", () => {
    expect([initialsOf("Trần Minh An"), initialsOf("đặng"), initialsOf(" ")]).toEqual(["MA", "Đ", ""]);
  });
});

describe("normalizePhone", () => {
  it.each([
    ["0912 345 678", "+84912345678"],
    ["+84 912.345.678", "+84912345678"],
    ["0084912345678", "+84912345678"],
    ["(028) 3822-1234", "+842838221234"],
    ["+1 415 555 0100", "+14155550100"],
  ])("normalises %s", (raw, expected) => expect(normalizePhone(raw)).toBe(expected));

  it.each([["113"], ["0912"], ["+84 0912 345 678"], ["+1234567"], ["+1234567890123456"], ["0912345678;ext=1"], ["tel:+84912345678"], ["091234567a"], [""], ["+"], [84912345678], [null]])("refuses %j", (raw) =>
    expect(normalizePhone(raw)).toBeNull(),
  );

  it("groups Vietnamese numbers for reading", () => {
    expect([formatPhone("+84912345678"), formatPhone("+842838221234"), formatPhone("+14155550100")]).toEqual(["+84 912 345 678", "+84 283 822 1234", "+14155550100"]);
  });
});

describe("renderVCard", () => {
  it("escapes text, uses CRLF and contains only name, role and links", () => {
    expect(renderVCard({ displayName: "An, Nguyễn; \\ Co", role: "Kỹ sư", urls: ["https://example.com/a,b;c"] })).toBe(
      ["BEGIN:VCARD", "VERSION:4.0", "FN:An\\, Nguyễn\\; \\\\ Co", "TITLE:Kỹ sư", "URL:https://example.com/a,b;c", "END:VCARD", ""].join("\r\n"),
    );
    expect(renderVCard({ displayName: "x\r\nTEL:+84900000000", urls: [] })).not.toMatch(/^TEL:/m);
  });

  it("folds at 75 octets without splitting characters and unfolds to the original", () => {
    const name = "Nguyễn Thị Ánh Nguyệt 😀 ".repeat(8).trim();
    const text = renderVCard({ displayName: name, urls: [`https://example.com/${"a".repeat(300)}`] });
    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
    expect(text.replaceAll("\r\n ", "")).toContain(`FN:${name}\r\n`);
  });
});

describe("public page templates", () => {
  const hostile = `<img src=x onerror=alert(1)>"'&`;
  it("escape every owner value in text and attributes", () => {
    const page = renderBioPage({ cardId: "2A2A2A", revision: 3, bio: { displayName: hostile, role: hostile, bio: hostile, links: [] }, links: [{ label: hostile, url: 'https://example.com/?q="><script>', host: "example.com" }], locale: "vi" });
    const lost = renderLostPage({ cardId: "2A2A2A", locale: "en", lostPhone: "+84912345678", lostNote: hostile });
    for (const output of [page, lost]) {
      expect(output).not.toContain("<img");
      expect(output).not.toContain("<script");
      expect(output).toContain("&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;");
    }
    expect(page).not.toContain('q=">');
  });

  it("stays below the 50 KiB Bio page target at every limit", () => {
    const url = `https://example.com/${"a".repeat(2000)}`;
    const links = Array.from({ length: 5 }, () => ({ label: "Ữ".repeat(40), url, host: "example.com" }));
    const page = renderBioPage({ cardId: "2A2A2A", revision: 3, bio: { displayName: "Ữ".repeat(60), role: "Ữ".repeat(80), bio: "Ữ".repeat(280), links: [] }, links, locale: "vi" });
    expect(Buffer.byteLength(page, "utf8")).toBeLessThan(50 * 1024);
  });
});
