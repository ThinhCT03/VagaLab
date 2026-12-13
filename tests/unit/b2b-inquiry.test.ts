import { describe, expect, it } from "vitest";
import {
  B2B_BRANDING,
  B2B_QUANTITY_LIMITS,
  buildB2bInquiryMessage,
  validateB2bQuantity,
  type B2bChoices,
} from "../../src/lib/b2b-inquiry";
import type { CampaignCode } from "../../src/lib/public-config";

const base: B2bChoices = {
  useCase: null,
  quantity: 50,
  format: "branded",
  branding: ["logo"],
  timeframe: "unsure",
  acrylic: false,
};

describe("validateB2bQuantity", () => {
  it.each([
    ["50", 50],
    [" 150 ", 150],
    ["1.200", 1200],
    ["10 000", 10_000],
    ["1", 1],
  ])("accepts %j as %d", (raw, value) => {
    expect(validateB2bQuantity(raw)).toEqual({ ok: true, value });
  });

  it.each([
    ["", "Nhập số lượng thẻ dự kiến."],
    ["   ", "Nhập số lượng thẻ dự kiến."],
    ["abc", "Số lượng là số nguyên, ví dụ 50."],
    ["-5", "Số lượng là số nguyên, ví dụ 50."],
    ["2,5", "Số lượng là số nguyên, ví dụ 50."],
    ["1e3", "Số lượng là số nguyên, ví dụ 50."],
    ["0", "Số lượng dự kiến tối thiểu là 1 thẻ."],
    ["10001", "Nhập tối đa 10.000 ở đây; số lớn hơn hãy ghi rõ khi trao đổi."],
  ])("rejects %j", (raw, error) => {
    expect(validateB2bQuantity(raw)).toEqual({ ok: false, error });
  });
});

describe("buildB2bInquiryMessage", () => {
  it("writes the default request in natural Vietnamese", () => {
    expect(buildB2bInquiryMessage(base)).toBe(
      [
        "Chào VagaLab, bên mình muốn tìm hiểu Signature NFC Card (VL-SC1) cho doanh nghiệp.",
        "Số lượng dự kiến: khoảng 50 thẻ.",
        "Định dạng: thêm nhận diện thương hiệu lên thẻ.",
        "Nhận diện mong muốn: logo hoặc tên thương hiệu trên mặt trước.",
        "Thời gian mong muốn: chưa xác định.",
        "Mình muốn trao đổi thêm về khả năng thực hiện và báo giá.",
      ].join("\n"),
    );
  });

  it("adds purpose, acrylic and a formatted quantity when chosen", () => {
    const message = buildB2bInquiryMessage({ ...base, useCase: "events", quantity: 1200, acrylic: true, timeframe: "1-3m" });
    expect(message).toContain("Mục đích: hội nghị hoặc sự kiện công nghệ.");
    expect(message).toContain("Số lượng dự kiến: khoảng 1.200 thẻ.");
    expect(message).toContain("Bộ mica bảo vệ: có quan tâm.");
    expect(message).toContain("Thời gian mong muốn: trong 1–3 tháng.");
  });

  it("lists branding in a fixed order and omits the line when none is chosen", () => {
    const message = buildB2bInquiryMessage({ ...base, branding: ["packaging", "logo", "pcb"] });
    expect(message).toContain(
      "Nhận diện mong muốn: logo hoặc tên thương hiệu trên mặt trước, màu hoặc họa tiết PCB riêng, bao bì quà tặng.",
    );
    expect(buildB2bInquiryMessage({ ...base, format: "vagalab", branding: [] })).not.toContain("Nhận diện mong muốn");
  });

  it("asks rather than promises: no prices, minimums, deadlines or discounts", () => {
    const all = buildB2bInquiryMessage({
      ...base,
      useCase: "partners",
      branding: B2B_BRANDING.map((o) => o.id),
      acrylic: true,
      timeframe: "1m",
    });
    expect(all).not.toMatch(/\d{2,3}\.\d{3}\s?đ|tối thiểu|chiết khấu|giảm giá|cam kết|đảm bảo|bảo hành/i);
  });

  it("appends only allowlisted campaign codes", () => {
    expect(buildB2bInquiryMessage({ ...base, code: "DEMO01" })).toMatch(/\nMã: DEMO01$/);
    for (const raw of ["123456", "8X92AZ", "demo01 "]) {
      expect(buildB2bInquiryMessage({ ...base, code: raw as CampaignCode })).not.toMatch(/Mã:.*(123456|8X92AZ)/);
    }
  });

  it("throws on quantities that skipped validation", () => {
    for (const quantity of [0, -1, 2.5, B2B_QUANTITY_LIMITS.max + 1, Number.NaN]) {
      expect(() => buildB2bInquiryMessage({ ...base, quantity })).toThrow(RangeError);
    }
  });

  it("has no field that could carry the preview brand name or contact details", () => {
    // The builder takes only fixed option ids, a number and a campaign code; there is no free-text field.
    expect(Object.keys(base).sort()).toEqual(["acrylic", "branding", "format", "quantity", "timeframe", "useCase"]);
    const withExtra = { ...base, brand: "Lumen Studio", phone: "0900000000" } as B2bChoices;
    const message = buildB2bInquiryMessage(withExtra);
    expect(message).not.toContain("Lumen");
    expect(message).not.toContain("0900000000");
  });
});
