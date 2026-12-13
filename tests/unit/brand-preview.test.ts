import { describe, expect, it } from "vitest";
import { BRAND_PREVIEW, brandDisplay, brandLength, clampBrandInput, normalizeBrandName } from "../../src/lib/brand-preview";

describe("normalizeBrandName", () => {
  it("collapses whitespace and trims", () => {
    expect(normalizeBrandName("  Lumen \t  Studio \n")).toBe("Lumen Studio");
  });

  it("composes decomposed Vietnamese to NFC", () => {
    const decomposed = "Ánh Dương";
    expect(normalizeBrandName(decomposed)).toBe("Ánh Dương");
  });

  it("drops control and format characters", () => {
    expect(normalizeBrandName("Lu​men\u0007 Studio‮")).toBe("Lumen Studio");
  });
});

describe("grapheme limit", () => {
  it("counts a Vietnamese letter with stacked marks once", () => {
    expect(brandLength("Ánh Dương")).toBe(9);
    expect(brandLength("Ánh Dương")).toBe(9);
    expect(brandLength("Đổi Mới")).toBe(7);
  });

  it("caps input at the configured grapheme count without splitting a letter", () => {
    const long = "Ệ".repeat(BRAND_PREVIEW.maxGraphemes + 5);
    const clamped = clampBrandInput(long);
    expect(brandLength(clamped)).toBe(BRAND_PREVIEW.maxGraphemes);
    const decomposed = "Ệ".repeat(BRAND_PREVIEW.maxGraphemes + 1);
    expect(clampBrandInput(decomposed)).toBe("Ệ".repeat(BRAND_PREVIEW.maxGraphemes));
  });

  it("leaves input under the limit untouched, including an in-progress composition", () => {
    expect(clampBrandInput("Ánh D")).toBe("Ánh D");
    expect(clampBrandInput("Lumen ")).toBe("Lumen ");
  });
});

describe("brandDisplay", () => {
  it("falls back to the fictional example when empty", () => {
    for (const raw of ["", "   ", "​"]) {
      const d = brandDisplay(raw);
      expect(d.isExample).toBe(true);
      expect(d.name).toBe(BRAND_PREVIEW.example);
    }
  });

  it("shows the example on one line", () => {
    const d = brandDisplay(BRAND_PREVIEW.example);
    expect(d.lines).toEqual([BRAND_PREVIEW.example]);
    expect(d.isExample).toBe(false);
  });

  it("upper-cases the first letter for the monogram, keeping diacritics", () => {
    expect(brandDisplay("ánh dương").monogram).toBe("Á");
    expect(brandDisplay("đổi mới").monogram).toBe("Đ");
    expect(brandDisplay("3D Lab").monogram).toBe("3");
  });

  it("keeps short names large and inside the font range", () => {
    const d = brandDisplay("Ánh Dương");
    expect(d.lines).toHaveLength(1);
    expect(d.fontSize).toBeGreaterThanOrEqual(BRAND_PREVIEW.wrapBelow);
    expect(d.fontSize).toBeLessThanOrEqual(BRAND_PREVIEW.maxFontSize);
  });

  it("wraps long multi-word names onto two balanced lines", () => {
    const d = brandDisplay("Công ty Cổ phần Đổi Mới Sáng Tạo");
    expect(d.lines).toHaveLength(2);
    expect(d.lines.join(" ")).toBe(normalizeBrandName(clampBrandInput("Công ty Cổ phần Đổi Mới Sáng Tạo")));
    expect(d.widths).toEqual(BRAND_PREVIEW.twoLineWidths);
    expect(d.fontSize).toBeGreaterThanOrEqual(BRAND_PREVIEW.minFontSize);
    expect(d.fontSize).toBeLessThanOrEqual(BRAND_PREVIEW.maxTwoLineFontSize);
  });

  it("keeps a single long word on one line at no less than the minimum size", () => {
    const d = brandDisplay("Supercalifragilisticexpi");
    expect(d.lines).toHaveLength(1);
    expect(d.fontSize).toBe(BRAND_PREVIEW.minFontSize);
  });

  it("never exceeds the grapheme limit", () => {
    const d = brandDisplay("Một hai ba bốn năm sáu bảy tám chín mười");
    expect(brandLength(d.name)).toBeLessThanOrEqual(BRAND_PREVIEW.maxGraphemes);
  });
});
