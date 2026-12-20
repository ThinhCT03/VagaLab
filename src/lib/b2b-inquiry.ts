/**
 * Business inquiry options and message builder for /b2b. Like the retail inquiry, the message is
 * built only from fixed choices and a validated quantity: no free text, no brand name from the
 * preview, no contact details. It asks about feasibility and a quote; it promises nothing.
 */
import { type Locale, translator } from "./i18n";
import { toCampaignCode } from "./inquiry";
import { INQUIRY_PRODUCTS, type CampaignCode } from "./public-config";

type Option<Id extends string> = { id: Id; label: string; phrase: string; labelEn: string; phraseEn: string };

export const B2B_USE_CASES = [
  { id: "staff", label: "Danh thiếp nhân viên", phrase: "danh thiếp nhân viên", labelEn: "Staff business cards", phraseEn: "staff business cards" },
  { id: "gifts", label: "Quà tặng doanh nghiệp", phrase: "quà tặng doanh nghiệp", labelEn: "Corporate gifts", phraseEn: "corporate gifts" },
  { id: "events", label: "Hội nghị và sự kiện công nghệ", phrase: "hội nghị hoặc sự kiện công nghệ", labelEn: "Conferences and tech events", phraseEn: "a conference or tech event" },
  { id: "hackathon", label: "Hackathon và cộng đồng sáng tạo", phrase: "hackathon hoặc cộng đồng sáng tạo", labelEn: "Hackathons and maker communities", phraseEn: "a hackathon or maker community" },
  { id: "partners", label: "Bộ quà tặng đối tác", phrase: "bộ quà tặng đối tác", labelEn: "Partner gift sets", phraseEn: "partner gift sets" },
] as const satisfies readonly Option<string>[];

export const B2B_FORMATS = [
  { id: "vagalab", label: "Giữ thiết kế VagaLab", phrase: "giữ thiết kế Signature của VagaLab", labelEn: "Keep the VagaLab design", phraseEn: "keep VagaLab's Signature design" },
  { id: "branded", label: "Thêm nhận diện thương hiệu", phrase: "thêm nhận diện thương hiệu lên thẻ", labelEn: "Add our branding", phraseEn: "add our branding to the card" },
  { id: "custom", label: "Cần tư vấn hình dạng khác", phrase: "cần tư vấn hình dạng hoặc kích thước khác", labelEn: "Advice on another shape", phraseEn: "we need advice on a different shape or size" },
] as const satisfies readonly Option<string>[];

export const B2B_BRANDING = [
  { id: "logo", label: "Logo hoặc tên trên mặt trước", phrase: "logo hoặc tên thương hiệu trên mặt trước", labelEn: "Logo or name on the front", phraseEn: "logo or brand name on the front" },
  { id: "pcb", label: "Màu hoặc họa tiết PCB riêng", phrase: "màu hoặc họa tiết PCB riêng", labelEn: "Own PCB colour or artwork", phraseEn: "our own PCB colour or artwork" },
  { id: "names", label: "In hoặc khắc tên từng người", phrase: "in hoặc khắc tên từng người", labelEn: "Printed or engraved names", phraseEn: "a printed or engraved name per person" },
  { id: "packaging", label: "Bao bì quà tặng", phrase: "bao bì quà tặng", labelEn: "Gift packaging", phraseEn: "gift packaging" },
  { id: "destinations", label: "Trang đích riêng cho từng thẻ", phrase: "trang đích riêng cho từng thẻ", labelEn: "A landing page per card", phraseEn: "a separate landing page for each card" },
] as const satisfies readonly Option<string>[];

export const B2B_TIMEFRAMES = [
  { id: "1m", label: "Trong 1 tháng", phrase: "trong vòng 1 tháng", labelEn: "Within 1 month", phraseEn: "within 1 month" },
  { id: "1-3m", label: "1–3 tháng", phrase: "trong 1–3 tháng", labelEn: "1–3 months", phraseEn: "in 1–3 months" },
  { id: "3m+", label: "Trên 3 tháng", phrase: "sau 3 tháng", labelEn: "More than 3 months", phraseEn: "after 3 months" },
  { id: "unsure", label: "Chưa xác định", phrase: "chưa xác định", labelEn: "Not decided", phraseEn: "not decided yet" },
] as const satisfies readonly Option<string>[];

export type B2bUseCaseId = (typeof B2B_USE_CASES)[number]["id"];
export type B2bFormatId = (typeof B2B_FORMATS)[number]["id"];
export type B2bBrandingId = (typeof B2B_BRANDING)[number]["id"];
export type B2bTimeframeId = (typeof B2B_TIMEFRAMES)[number]["id"];

/** An estimate for the conversation, not a minimum or maximum order. */
export const B2B_QUANTITY_LIMITS = { min: 1, max: 10_000 } as const;

export type B2bQuantityResult = { ok: true; value: number } | { ok: false; error: string };

export function validateB2bQuantity(raw: string, locale: Locale = "vi"): B2bQuantityResult {
  const t = translator(locale);
  // "1.000" in Vietnamese, "1,000" in English.
  const value = raw.trim().replace(locale === "en" ? /[,\s]/g : /[.\s]/g, "");
  if (value === "") return { ok: false, error: t("Nhập số lượng thẻ dự kiến.", "Enter the estimated number of cards.") };
  if (!/^\d+$/.test(value)) return { ok: false, error: t("Số lượng là số nguyên, ví dụ 50.", "Enter a whole number, such as 50.") };
  const quantity = Number(value);
  if (quantity < B2B_QUANTITY_LIMITS.min) return { ok: false, error: t("Số lượng dự kiến tối thiểu là 1 thẻ.", "The smallest estimate is 1 card.") };
  if (quantity > B2B_QUANTITY_LIMITS.max) {
    return { ok: false, error: t("Nhập tối đa 10.000 ở đây; số lớn hơn hãy ghi rõ khi trao đổi.", "Enter up to 10,000 here; mention a larger number when we talk.") };
  }
  return { ok: true, value: quantity };
}

export type B2bChoices = {
  useCase: B2bUseCaseId | null;
  quantity: number;
  format: B2bFormatId;
  branding: readonly B2bBrandingId[];
  timeframe: B2bTimeframeId;
  acrylic: boolean;
  code?: CampaignCode | null;
  locale?: Locale;
};

const NUMBER: Record<Locale, Intl.NumberFormat> = { vi: new Intl.NumberFormat("vi-VN"), en: new Intl.NumberFormat("en-US") };

function phraseOf(options: readonly Option<string>[], id: string, locale: Locale): string {
  const found = options.find((o) => o.id === id);
  if (!found) throw new RangeError(`unknown option ${id}`);
  return locale === "en" ? found.phraseEn : found.phrase;
}

/** Fixed template in the visitor's language. Throws on a quantity that did not pass validateB2bQuantity. */
export function buildB2bInquiryMessage(choices: B2bChoices): string {
  const { quantity, locale = "vi" } = choices;
  const t = translator(locale);
  if (!Number.isInteger(quantity) || quantity < B2B_QUANTITY_LIMITS.min || quantity > B2B_QUANTITY_LIMITS.max) {
    throw new RangeError("quantity outside the B2B inquiry range");
  }
  const product = INQUIRY_PRODUCTS[0];
  const lines = [
    t(
      `Chào VagaLab, bên mình muốn tìm hiểu ${product.name} (${product.sku}) cho doanh nghiệp.`,
      `Hello VagaLab, we would like to know more about the ${product.name} (${product.sku}) for our business.`,
    ),
  ];
  if (choices.useCase) lines.push(`${t("Mục đích", "Purpose")}: ${phraseOf(B2B_USE_CASES, choices.useCase, locale)}.`);
  lines.push(t(`Số lượng dự kiến: khoảng ${NUMBER.vi.format(quantity)} thẻ.`, `Estimated quantity: about ${NUMBER.en.format(quantity)} ${quantity === 1 ? "card" : "cards"}.`));
  lines.push(`${t("Định dạng", "Format")}: ${phraseOf(B2B_FORMATS, choices.format, locale)}.`);
  // Keep the canonical order whatever order the boxes were ticked in.
  const branding = B2B_BRANDING.filter((o) => choices.branding.includes(o.id)).map((o) => t(o.phrase, o.phraseEn));
  if (branding.length > 0) lines.push(`${t("Nhận diện mong muốn", "Branding we would like")}: ${branding.join(", ")}.`);
  if (choices.acrylic) lines.push(t("Bộ mica bảo vệ: có quan tâm.", "Acrylic protection set: interested."));
  lines.push(`${t("Thời gian mong muốn", "Preferred timing")}: ${phraseOf(B2B_TIMEFRAMES, choices.timeframe, locale)}.`);
  lines.push(t("Mình muốn trao đổi thêm về khả năng thực hiện và báo giá.", "We would like to discuss feasibility and a quote."));
  const campaign = toCampaignCode(choices.code);
  if (campaign) lines.push(`${t("Mã", "Code")}: ${campaign}`);
  return lines.join("\n");
}
