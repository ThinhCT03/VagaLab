import { describe, expect, it } from "vitest";
import { CUSTOMIZATION, USE_CASES } from "../../src/content/b2b";
import { DOC_SECTIONS } from "../../src/content/docs";
import { LEGAL_REFERENCES, PRIVACY_DRAFT, PRIVACY_SECTIONS, type PrivacyBlock } from "../../src/content/privacy";

const docsText = DOC_SECTIONS.flatMap((s) => [
  s.title,
  s.lead,
  ...(s.steps ?? []),
  ...(s.notes ?? []),
  ...(s.troubleshooting ?? []).flatMap((t) => [t.problem, t.fix]),
]).join("\n");

const b2bText = [
  ...USE_CASES.flatMap((u) => [u.title, u.scenario, u.detail]),
  ...CUSTOMIZATION.flatMap((c) => [c.title, c.body]),
].join("\n");

const blockText = (b: PrivacyBlock): string[] => {
  switch (b.kind) {
    case "p":
      return [b.text];
    case "list":
    case "pending":
      return [...b.items];
    case "links":
      return b.items.flatMap((i) => [i.label, i.note]);
  }
};
const privacyText = PRIVACY_SECTIONS.flatMap((s) => [s.title, ...s.blocks.flatMap(blockText)]).join("\n");

describe("/docs content", () => {
  it("has the nine agreed sections in order with unique anchors", () => {
    expect(DOC_SECTIONS.map((s) => s.index)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08", "09"]);
    expect(DOC_SECTIONS.map((s) => s.title)).toEqual([
      "Cách sử dụng NFC trên iPhone",
      "Cách sử dụng NFC trên Android",
      "Quét mã QR dự phòng",
      "Kích hoạt thẻ lần đầu",
      "Thay đổi đường dẫn và hồ sơ",
      "Quản lý mã PIN",
      "Chế độ báo mất",
      "Chuyển giao thẻ cho người khác",
      "Xử lý sự cố thường gặp",
    ]);
    expect(new Set(DOC_SECTIONS.map((s) => s.id)).size).toBe(DOC_SECTIONS.length);
    for (const s of DOC_SECTIONS) expect(s.id).toMatch(/^[a-z0-9-]+$/);
  });

  it("marks portal workflows as planned", () => {
    const planned = DOC_SECTIONS.filter((s) => s.status === "planned").map((s) => s.index);
    expect(planned).toEqual(expect.arrayContaining(["04", "05", "06", "07", "08"]));
  });

  it("says antenna placement varies between phones", () => {
    expect(docsText).toMatch(/khác nhau theo/);
  });
});

describe("/privacy draft", () => {
  it("is labelled as a draft that claims no compliance", () => {
    expect(PRIVACY_DRAFT.status).toBe("Bản nháp");
    expect(PRIVACY_DRAFT.notice).toMatch(/chưa phải chính sách chính thức/);
    expect(PRIVACY_DRAFT.notice).toMatch(/chưa xác nhận tuân thủ/);
  });

  it("separates current, planned and pending sections", () => {
    const scopes = new Set(PRIVACY_SECTIONS.map((s) => s.scope));
    expect([...scopes].sort()).toEqual(["current", "pending", "planned"]);
    expect(new Set(PRIVACY_SECTIONS.map((s) => s.id)).size).toBe(PRIVACY_SECTIONS.length);
  });

  it("keeps operator details as visible pending fields", () => {
    const operator = PRIVACY_SECTIONS.find((s) => s.id === "van-hanh")!;
    const pending = operator.blocks.filter((b) => b.kind === "pending").flatMap((b) => [...b.items]);
    expect(pending).toEqual(expect.arrayContaining(["Tên đơn vị vận hành", "Địa chỉ liên hệ"]));
  });

  it("acknowledges hosting infrastructure instead of claiming no data is processed", () => {
    expect(privacyText).toMatch(/địa chỉ IP/);
    expect(privacyText).not.toMatch(/không (thu thập|xử lý) (bất kỳ|bất cứ)/i);
  });

  it("cites official government sources only", () => {
    for (const ref of LEGAL_REFERENCES) expect(new URL(ref.href).hostname).toMatch(/(^|\.)chinhphu\.vn$/);
  });
});

describe("supporting pages make no unbacked claims", () => {
  const all = [docsText, b2bText, privacyText].join("\n");

  it.each([
    ["contact details", /@[a-z0-9-]+\.[a-z]{2,}|\b0\d{9}\b|\+84/i],
    ["registration numbers", /mã số (thuế|doanh nghiệp)\s*:?\s*\d/i],
    ["compliance", /tuân thủ đầy đủ|đã tuân thủ|đạt chuẩn|chứng nhận/i],
    ["universal compatibility", /mọi điện thoại|tất cả điện thoại|100%/i],
    ["read distance or timing", /\d+\s?(cm|mm|giây|ms)\b/i],
    ["warranty or lifetime", /bảo hành|trọn đời|mãi mãi/i],
  ])("has no %s", (_label, pattern) => {
    expect(all).not.toMatch(pattern);
  });

  it.each([
    ["minimum order", /đơn (hàng )?tối thiểu|MOQ/i],
    ["discounts", /chiết khấu|giảm giá|giá sỉ từ/i],
    ["lead times", /giao hàng trong|sản xuất trong \d|\d+\s?ngày làm việc/i],
    ["customers or partners", /khách hàng (của chúng tôi|tiêu biểu)|đối tác chiến lược|đã tin dùng/i],
  ])("B2B copy has no %s", (_label, pattern) => {
    expect(b2bText).not.toMatch(pattern);
  });
});
