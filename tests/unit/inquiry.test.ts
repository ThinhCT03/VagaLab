import { describe, expect, it } from "vitest";
import { normalizeCardId } from "../../shared/card-id";
import { buildInquiryMessage, readCampaignCode, resolveInquiry, toCampaignCode, validateQuantity } from "../../src/lib/inquiry";
import { CAMPAIGN_CODES, INQUIRY_LIMITS, INQUIRY_PRODUCTS, publicConfig, type CampaignCode } from "../../src/lib/public-config";

const ZALO = "https://zalo.me/0000000000";
const MESSENGER = "https://m.me/vagalab.example";
const product = INQUIRY_PRODUCTS[0];

describe("resolveInquiry", () => {
  it("is closed with no channel, offering no channel and no signup", () => {
    const view = resolveInquiry({ contact: { zalo: null, messenger: null }, salesEnabled: false });
    expect(view.state).toBe("closed");
    expect(view.channels).toEqual([]);
    expect(view.status).toMatch(/chưa mở bán/i);
    expect(`${view.status} ${view.lead}`).not.toMatch(/đã đăng ký|đăng ký thành công|đặt hàng thành công/i);
  });

  it("matches the shipped configuration, which keeps sales disabled", () => {
    const view = resolveInquiry(publicConfig);
    expect(view.state).not.toBe("preorder");
    expect(view.intent).toBe("launch");
  });

  it.each([
    ["plain http", "http://zalo.me/0000000000"],
    ["lookalike host", "https://zalo.me.example.com/0000000000"],
    ["javascript URL", "javascript:alert(1)"],
    ["empty", ""],
  ])("hides an invalid Zalo URL (%s)", (_label, url) => {
    const view = resolveInquiry({ contact: { zalo: url, messenger: undefined }, salesEnabled: false });
    expect(view.state).toBe("closed");
    expect(view.channels).toEqual([]);
  });

  it("lists verified channels, Zalo first, while sales stay closed", () => {
    const view = resolveInquiry({ contact: { zalo: ZALO, messenger: MESSENGER }, salesEnabled: false });
    expect(view.state).toBe("channels");
    expect(view.intent).toBe("launch");
    expect(view.channels.map((c) => [c.id, c.label, c.url])).toEqual([
      ["zalo", "Zalo", ZALO],
      ["messenger", "Messenger", MESSENGER],
    ]);
    expect(view.lead).toMatch(/không tự đăng ký hay gửi tin thay bạn/);
  });

  it("keeps only the valid channel when one URL is wrong", () => {
    const view = resolveInquiry({ contact: { zalo: ZALO, messenger: "https://evil.example/m" }, salesEnabled: false });
    expect(view.channels.map((c) => c.id)).toEqual(["zalo"]);
  });

  it("supports a future pre-order state without checkout wording", () => {
    const view = resolveInquiry({ contact: { zalo: ZALO, messenger: null }, salesEnabled: true });
    expect(view.state).toBe("preorder");
    expect(view.intent).toBe("preorder");
    expect(view.lead).toMatch(/không có giỏ hàng hay thanh toán/);
  });

  it("never opens pre-orders without a channel to answer them", () => {
    expect(resolveInquiry({ contact: { zalo: null, messenger: null }, salesEnabled: true }).state).toBe("closed");
  });
});

describe("validateQuantity", () => {
  it.each(["1", " 2 ", "20", "07"])("accepts %j", (raw) => {
    const result = validateQuantity(raw);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toBe(Number(raw.trim()));
  });

  it.each([
    ["", /Nhập số lượng/],
    ["0", /tối thiểu là 1/],
    ["-1", /số nguyên/],
    ["1.5", /số nguyên/],
    ["1e2", /số nguyên/],
    ["hai", /số nguyên/],
  ])("rejects %j", (raw, message) => {
    const result = validateQuantity(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(message);
      expect(result.bulk).toBe(false);
    }
  });

  it("sends orders above the retail limit to the B2B page", () => {
    const result = validateQuantity(String(INQUIRY_LIMITS.maxQuantity + 1));
    expect(result).toMatchObject({ ok: false, bulk: true });
    if (!result.ok) expect(result.error).toMatch(/Doanh nghiệp/);
  });
});

describe("buildInquiryMessage", () => {
  it("builds the launch inquiry from fixed choices", () => {
    expect(buildInquiryMessage({ product, quantity: 1, acrylic: false, intent: "launch" })).toBe(
      [
        "Chào VagaLab, mình quan tâm đến Signature NFC Card (VL-SC1).",
        "Số lượng: 1 thẻ.",
        "Mình muốn nhận thêm thông tin khi sản phẩm mở bán.",
      ].join("\n"),
    );
  });

  it("adds acrylic interest and a configured campaign code", () => {
    const message = buildInquiryMessage({ product, quantity: 3, acrylic: true, intent: "launch", code: "TIKTOK01" });
    expect(message.split("\n")).toEqual([
      "Chào VagaLab, mình quan tâm đến Signature NFC Card (VL-SC1).",
      "Số lượng: 3 thẻ.",
      "Bộ mica bảo vệ: có quan tâm.",
      "Mình muốn nhận thêm thông tin khi sản phẩm mở bán.",
      "Mã: TIKTOK01",
    ]);
  });

  it("uses pre-order wording only for the pre-order intent", () => {
    const message = buildInquiryMessage({ product, quantity: 2, acrylic: false, intent: "preorder" });
    expect(message).toMatch(/đặt trước/);
    expect(message).not.toMatch(/khi sản phẩm mở bán/);
  });

  it("re-checks the allowlist even when a caller forces another string through", () => {
    for (const raw of ["123456", "8X92AZ", "A2", "PIN 123456", "<script>", ""]) {
      const code = raw as CampaignCode;
      expect(buildInquiryMessage({ product, quantity: 1, acrylic: false, intent: "launch", code })).not.toMatch(/Mã:/);
    }
  });

  it("contains no PIN, card ID or contact field", () => {
    const message = buildInquiryMessage({ product, quantity: 20, acrylic: true, intent: "launch", code: "DEMO01" });
    expect(message).not.toMatch(/PIN|mã thẻ|email|@|\d{6}/i);
  });

  it.each([0, 21, 1.5, Number.NaN])("refuses quantity %s", (quantity) => {
    expect(() => buildInquiryMessage({ product, quantity, acrylic: false, intent: "launch" })).toThrow(RangeError);
  });
});

describe("campaign code allowlist", () => {
  it.each([
    ["?ma=TIKTOK01", "TIKTOK01"],
    ["?ma=tiktok01", "TIKTOK01"],
    ["?utm=x&ma=REELS01", "REELS01"],
    ["?ma=%20demo01%20", "DEMO01"],
  ])("reads configured code %j", (search, expected) => {
    expect(readCampaignCode(search)).toBe(expected);
  });

  it.each([
    ["missing", ""],
    ["empty", "?ma="],
    ["six-digit PIN", "?ma=123456"],
    ["PIN with leading zero", "?ma=012345"],
    ["valid Card ID", "?ma=8X92AZ"],
    ["lowercase Card ID", "?ma=8x92az"],
    ["unknown tag", "?ma=A"],
    ["near miss", "?ma=TIKTOK02"],
    ["code with extra text", "?ma=TIKTOK01%20123456"],
    ["markup", "?ma=%3Cscript%3E"],
    ["Vietnamese text", "?ma=Nguy%E1%BB%85n"],
  ])("ignores %s", (_label, search) => {
    expect(readCampaignCode(search)).toBeNull();
  });

  it("only lists codes that cannot be mistaken for a Card ID or a PIN", () => {
    expect(CAMPAIGN_CODES.length).toBeGreaterThan(0);
    for (const code of CAMPAIGN_CODES) {
      expect(code).toMatch(/^[A-Z0-9]{1,8}$/);
      expect(normalizeCardId(code)).toBeNull();
      expect(code).not.toMatch(/^\d{6}$/);
      expect(toCampaignCode(code.toLowerCase())).toBe(code);
    }
  });
});

describe("inquiry products", () => {
  it("lists the Signature card once, as the Basic bundle", () => {
    expect(INQUIRY_PRODUCTS.map((p) => p.sku)).toEqual(["VL-SC1"]);
    expect(product.note).toMatch(/Basic/);
  });
});
