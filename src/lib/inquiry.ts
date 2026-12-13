/**
 * Customer inquiry logic, free of React and the DOM so it is unit-testable. Visitors only pick
 * values from fixed choices; nothing typed freely reaches the message, so a PIN or other private
 * data cannot end up in it. Nothing here sends, stores or subscribes anything.
 */
import {
  CAMPAIGN_CODES,
  INQUIRY_LIMITS,
  parseChannelUrl,
  type CampaignCode,
  type ContactChannel,
  type InquiryProduct,
} from "./public-config";

/** closed: no verified channel · channels: sales off, verified channels · preorder: future, sales on. */
export type InquiryState = "closed" | "channels" | "preorder";

export type InquiryChannel = { id: ContactChannel; label: string; url: string };

export type InquiryIntent = "launch" | "preorder";

export type InquiryView = {
  state: InquiryState;
  intent: InquiryIntent;
  channels: readonly InquiryChannel[];
  status: string;
  lead: string;
};

type InquiryConfig = {
  contact: Readonly<Record<ContactChannel, string | null | undefined>>;
  salesEnabled: boolean;
};

/** Zalo is the primary channel in Vietnam, Messenger the fallback (docs/MARKET.md). */
const CHANNEL_ORDER: readonly ContactChannel[] = ["zalo", "messenger"];
const CHANNEL_LABEL: Record<ContactChannel, string> = { zalo: "Zalo", messenger: "Messenger" };

export function resolveInquiry(config: InquiryConfig): InquiryView {
  // Re-validate even though publicConfig already parsed: callers and tests may pass raw values.
  const channels = CHANNEL_ORDER.flatMap((id) => {
    const url = parseChannelUrl(id, config.contact[id] ?? undefined);
    return url ? [{ id, label: CHANNEL_LABEL[id], url }] : [];
  });

  if (channels.length === 0) {
    return {
      state: "closed",
      intent: "launch",
      channels,
      status: "Chưa mở bán · chưa có kênh liên hệ chính thức",
      lead: "Kênh Zalo và Messenger chính thức sẽ được công bố tại đây sau khi xác minh. Trang này không thu thập email hay số điện thoại và chưa có danh sách nhận tin.",
    };
  }

  if (config.salesEnabled) {
    return {
      state: "preorder",
      intent: "preorder",
      channels,
      status: "Nhận đặt trước qua tin nhắn",
      lead: "Gửi lời nhắn để hỏi đặt trước. Đơn chỉ được xác nhận khi VagaLab trả lời kèm báo giá; trang này không có giỏ hàng hay thanh toán.",
    };
  }

  return {
    state: "channels",
    intent: "launch",
    channels,
    status: "Chưa mở bán · đang nhận câu hỏi",
    lead: "Soạn lời nhắn, sao chép rồi tự gửi qua kênh bạn chọn. VagaLab không tự đăng ký hay gửi tin thay bạn; câu trả lời đến trong chính cuộc trò chuyện đó.",
  };
}

export type QuantityResult =
  | { ok: true; value: number }
  | { ok: false; error: string; /** True when the visitor should use the B2B page instead. */ bulk: boolean };

/** Accepts whole numbers within the retail limits only. */
export function validateQuantity(raw: string): QuantityResult {
  const value = raw.trim();
  if (value === "") return { ok: false, error: "Nhập số lượng thẻ.", bulk: false };
  if (!/^\d+$/.test(value)) return { ok: false, error: "Số lượng là số nguyên, ví dụ 1 hoặc 2.", bulk: false };
  const quantity = Number(value);
  if (quantity < INQUIRY_LIMITS.minQuantity) {
    return { ok: false, error: `Số lượng tối thiểu là ${INQUIRY_LIMITS.minQuantity} thẻ.`, bulk: false };
  }
  if (quantity > INQUIRY_LIMITS.maxQuantity) {
    return {
      ok: false,
      error: `Từ ${INQUIRY_LIMITS.maxQuantity + 1} thẻ trở lên được xử lý như đơn Doanh nghiệp.`,
      bulk: true,
    };
  }
  return { ok: true, value: quantity };
}

type MessageInput = {
  product: InquiryProduct;
  quantity: number;
  acrylic: boolean;
  intent: InquiryIntent;
  code?: CampaignCode | null;
};

/** Fixed Vietnamese template. Throws on a quantity that did not pass validateQuantity. */
export function buildInquiryMessage({ product, quantity, acrylic, intent, code }: MessageInput): string {
  if (!Number.isInteger(quantity) || quantity < INQUIRY_LIMITS.minQuantity || quantity > INQUIRY_LIMITS.maxQuantity) {
    throw new RangeError("quantity outside retail inquiry limits");
  }
  const lines = [`Chào VagaLab, mình quan tâm đến ${product.name} (${product.sku}).`, `Số lượng: ${quantity} thẻ.`];
  if (acrylic) lines.push("Bộ mica bảo vệ: có quan tâm.");
  lines.push(
    intent === "preorder"
      ? "Mình muốn đặt trước và nhận báo giá."
      : "Mình muốn nhận thêm thông tin khi sản phẩm mở bán.",
  );
  appendCampaignCode(lines, code);
  return lines.join("\n");
}

/** Returns the configured campaign code matching `value`, or null for anything not on the allowlist. */
export function toCampaignCode(value: string | null | undefined): CampaignCode | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return (CAMPAIGN_CODES as readonly string[]).includes(code) ? (code as CampaignCode) : null;
}

/** Re-checks the allowlist at the point of use, so a caller cannot pass an arbitrary string through. */
function appendCampaignCode(lines: string[], code: CampaignCode | null | undefined): void {
  const campaign = toCampaignCode(code);
  if (campaign) lines.push(`Mã: ${campaign}`);
}

/**
 * Optional campaign code from `?ma=` (docs/MARKET.md: “mã ngắn A/B trong lời nhắn sao chép
 * được”). Only identifiers in CAMPAIGN_CODES are used; anything else is ignored. Never stored.
 */
export function readCampaignCode(search: string): CampaignCode | null {
  return toCampaignCode(new URLSearchParams(search).get("ma"));
}
