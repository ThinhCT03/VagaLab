/**
 * Customer inquiry logic, free of React and the DOM so it is unit-testable. Visitors only pick
 * values from fixed choices; nothing typed freely reaches the message, so a PIN or other private
 * data cannot end up in it. Nothing here sends, stores or subscribes anything.
 */
import { type Locale, translator } from "./i18n";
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

export function resolveInquiry(config: InquiryConfig, locale: Locale = "vi"): InquiryView {
  const t = translator(locale);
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
      status: t("Chưa mở bán · chưa có kênh liên hệ chính thức", "Not on sale yet · no official contact channel"),
      lead: t(
        "Kênh Zalo và Messenger chính thức sẽ được công bố tại đây sau khi xác minh. Trang này không thu thập email hay số điện thoại và chưa có danh sách nhận tin.",
        "The official Zalo and Messenger channels will be announced here once they are verified. This page does not collect email addresses or phone numbers, and there is no mailing list yet.",
      ),
    };
  }

  if (config.salesEnabled) {
    return {
      state: "preorder",
      intent: "preorder",
      channels,
      status: t("Nhận đặt trước qua tin nhắn", "Taking pre-orders by message"),
      lead: t(
        "Gửi lời nhắn để hỏi đặt trước. Đơn chỉ được xác nhận khi VagaLab trả lời kèm báo giá; trang này không có giỏ hàng hay thanh toán.",
        "Send a message to ask about a pre-order. An order is only confirmed when VagaLab replies with a quote; this page has no cart or payment.",
      ),
    };
  }

  return {
    state: "channels",
    intent: "launch",
    channels,
    status: t("Chưa mở bán · đang nhận câu hỏi", "Not on sale yet · questions welcome"),
    lead: t(
      "Soạn lời nhắn, sao chép rồi tự gửi qua kênh bạn chọn. VagaLab không tự đăng ký hay gửi tin thay bạn; câu trả lời đến trong chính cuộc trò chuyện đó.",
      "Write the message, copy it and send it yourself through the channel you choose. VagaLab does not sign you up or send anything for you; the reply arrives in that same conversation.",
    ),
  };
}

export type QuantityResult =
  | { ok: true; value: number }
  | { ok: false; error: string; /** True when the visitor should use the B2B page instead. */ bulk: boolean };

/** Accepts whole numbers within the retail limits only. */
export function validateQuantity(raw: string, locale: Locale = "vi"): QuantityResult {
  const t = translator(locale);
  const value = raw.trim();
  if (value === "") return { ok: false, error: t("Nhập số lượng thẻ.", "Enter the number of cards."), bulk: false };
  if (!/^\d+$/.test(value)) return { ok: false, error: t("Số lượng là số nguyên, ví dụ 1 hoặc 2.", "Enter a whole number, such as 1 or 2."), bulk: false };
  const quantity = Number(value);
  if (quantity < INQUIRY_LIMITS.minQuantity) {
    return { ok: false, error: t(`Số lượng tối thiểu là ${INQUIRY_LIMITS.minQuantity} thẻ.`, `The minimum is ${INQUIRY_LIMITS.minQuantity} card.`), bulk: false };
  }
  if (quantity > INQUIRY_LIMITS.maxQuantity) {
    return {
      ok: false,
      error: t(
        `Từ ${INQUIRY_LIMITS.maxQuantity + 1} thẻ trở lên được xử lý như đơn Doanh nghiệp.`,
        `${INQUIRY_LIMITS.maxQuantity + 1} cards or more are handled as a Business order.`,
      ),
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
  locale?: Locale;
};

/** Fixed template in the visitor's language. Throws on a quantity that did not pass validateQuantity. */
export function buildInquiryMessage({ product, quantity, acrylic, intent, code, locale = "vi" }: MessageInput): string {
  const t = translator(locale);
  if (!Number.isInteger(quantity) || quantity < INQUIRY_LIMITS.minQuantity || quantity > INQUIRY_LIMITS.maxQuantity) {
    throw new RangeError("quantity outside retail inquiry limits");
  }
  const lines = [
    t(`Chào VagaLab, mình quan tâm đến ${product.name} (${product.sku}).`, `Hello VagaLab, I'm interested in the ${product.name} (${product.sku}).`),
    t(`Số lượng: ${quantity} thẻ.`, `Quantity: ${quantity} ${quantity === 1 ? "card" : "cards"}.`),
  ];
  if (acrylic) lines.push(t("Bộ mica bảo vệ: có quan tâm.", "Acrylic protection set: interested."));
  lines.push(
    intent === "preorder"
      ? t("Mình muốn đặt trước và nhận báo giá.", "I would like to pre-order and receive a quote.")
      : t("Mình muốn nhận thêm thông tin khi sản phẩm mở bán.", "I would like more information when the product goes on sale."),
  );
  appendCampaignCode(lines, code, t("Mã", "Code"));
  return lines.join("\n");
}

/** Returns the configured campaign code matching `value`, or null for anything not on the allowlist. */
export function toCampaignCode(value: string | null | undefined): CampaignCode | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return (CAMPAIGN_CODES as readonly string[]).includes(code) ? (code as CampaignCode) : null;
}

/** Re-checks the allowlist at the point of use, so a caller cannot pass an arbitrary string through. */
function appendCampaignCode(lines: string[], code: CampaignCode | null | undefined, label: string): void {
  const campaign = toCampaignCode(code);
  if (campaign) lines.push(`${label}: ${campaign}`);
}

/**
 * Optional campaign code from `?ma=` (docs/MARKET.md: “mã ngắn A/B trong lời nhắn sao chép
 * được”). Only identifiers in CAMPAIGN_CODES are used; anything else is ignored. Never stored.
 */
export function readCampaignCode(search: string): CampaignCode | null {
  return toCampaignCode(new URLSearchParams(search).get("ma"));
}
