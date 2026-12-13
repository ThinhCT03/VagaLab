import { describe, expect, it } from "vitest";
import { FAQ_GROUPS } from "../../src/content/faq";
import { PRICING, formatPrice } from "../../src/lib/public-config";

const items = FAQ_GROUPS.flatMap((group) => group.items);
const allText = items.map((item) => [item.question, ...item.answer].join(" ")).join("\n");

describe("FAQ content", () => {
  it("has the ten agreed questions in three groups, in order", () => {
    expect(FAQ_GROUPS.map((g) => [g.title, g.items.length])).toEqual([
      ["Sản phẩm và công nghệ", 4],
      ["Sử dụng và bảo mật", 4],
      ["Giá và dịch vụ", 2],
    ]);
    expect(items.map((i) => i.question)).toEqual([
      "Điện thoại của tôi có sử dụng được VagaLab không?",
      "Thẻ có cần pin hay sạc điện không?",
      "Nếu điện thoại không có NFC thì sao?",
      "Thẻ có chống nước và chống trầy xước không?",
      "Tôi có cần cài ứng dụng không?",
      "Tôi có thể thay đổi đường dẫn bao nhiêu lần?",
      "Người khác có thể thay đổi thông tin thẻ của tôi không?",
      "Nếu tôi quên mã PIN thì sao?",
      "Gói Basic và Pro khác nhau như thế nào?",
      "Nếu tôi ngừng gia hạn Pro thì thẻ còn hoạt động không?",
    ]);
  });

  it("uses unique ids and non-empty answers", () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const item of items) expect(item.answer.join("").trim().length).toBeGreaterThan(40);
  });

  it("quotes prices from public config only", () => {
    const tier = (id: string) => PRICING.tiers.find((t) => t.id === id)!;
    expect(allText).toContain(formatPrice(tier("basic").price));
    expect(allText).toContain(formatPrice(tier("pro").price));
    const quoted = allText.match(/\d{1,3}(?:\.\d{3})+đ/g) ?? [];
    const configured = PRICING.tiers.flatMap((t) => formatPrice(t.price).split("–").map((p) => (p.endsWith("đ") ? p : `${p}đ`)));
    for (const price of quoted) expect(configured).toContain(price);
  });

  it("states that nothing is on sale yet", () => {
    expect(allText).toMatch(/chưa mở bán/);
  });

  // Claims the product cannot back yet (CLAUDE.md, docs/HARDWARE.md). The question about water and
  // scratches may name the topic; answers may not promise it.
  it.each([
    ["water rating", /\bIP[X\d]{2}\b|chống nước hoàn toàn|chống nước tốt/i],
    ["warranty", /bảo hành/i],
    ["lifetime promise", /trọn đời|vĩnh viễn|mãi mãi/i],
    ["universal compatibility", /mọi điện thoại|tất cả điện thoại|100%/i],
    ["PIN recovery", /lấy lại (mã )?PIN|khôi phục PIN cho bạn|đặt lại PIN qua/i],
    ["measured figures", /\d+\s?(cm|mm|lux|mcd|m)\b/i],
    ["unlimited changes", /không giới hạn|vô hạn/i],
  ])("makes no %s claim", (_label, pattern) => {
    const answers = items.flatMap((item) => item.answer).join("\n");
    expect(answers).not.toMatch(pattern);
  });

  it("keeps the LED wording to the approved exception", () => {
    const led = items.flatMap((item) => item.answer).filter((a) => /LED/.test(a));
    expect(led.length).toBeGreaterThan(0);
    for (const answer of led) expect(answer).toMatch(/LED amber lấy năng lượng từ trường RF/);
  });

  it("says PINs cannot be recovered by VagaLab", () => {
    const forgot = items.find((i) => i.id === "quen-pin")!;
    expect(forgot.answer.join(" ")).toMatch(/không xem được và không khôi phục được PIN/);
  });
});
