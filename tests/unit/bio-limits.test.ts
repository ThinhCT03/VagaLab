import { describe, expect, it } from "vitest";
import { BIO_LIMITS, clampCodePoints, codePointLength, normalizeBioText } from "../../shared/bio-limits";

describe("Bio field limits", () => {
  it("match docs/API.md", () => {
    expect(BIO_LIMITS.displayName).toEqual({ min: 1, max: 60 });
    expect(BIO_LIMITS.role).toEqual({ min: 1, max: 80 });
    expect(BIO_LIMITS.bio).toEqual({ min: 1, max: 280 });
    expect(BIO_LIMITS.linkLabel).toEqual({ min: 1, max: 40 });
    expect(BIO_LIMITS.links).toEqual({ min: 0, max: 5 });
  });

  it("counts code points, not UTF-16 units", () => {
    expect(codePointLength("An")).toBe(2);
    expect(codePointLength("😀")).toBe(1);
    expect("😀".length).toBe(2);
  });

  it("counts Vietnamese the same whether typed precomposed or with combining marks", () => {
    const precomposed = "Trần";
    const decomposed = precomposed.normalize("NFD");
    expect(decomposed.length).toBeGreaterThan(precomposed.length);
    expect(codePointLength(normalizeBioText(decomposed))).toBe(4);
  });

  it("trims and NFC-normalizes for validation", () => {
    expect(normalizeBioText("  Minh An \n")).toBe("Minh An");
  });

  it("leaves input within the limit untouched so an IME is never rewritten mid-word", () => {
    const composing = "Tràn";
    expect(clampCodePoints(composing, 60)).toBe(composing);
  });

  it("cuts long input to the limit without splitting a surrogate pair", () => {
    expect(codePointLength(clampCodePoints("a".repeat(75), 60))).toBe(60);
    const emoji = "😀".repeat(70);
    const clamped = clampCodePoints(emoji, 60);
    expect(codePointLength(clamped)).toBe(60);
    expect(clamped).toBe("😀".repeat(60));
  });
});
