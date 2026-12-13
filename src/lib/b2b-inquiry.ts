/**
 * Business inquiry options and message builder for /b2b. Like the retail inquiry, the message is
 * built only from fixed choices and a validated quantity: no free text, no brand name from the
 * preview, no contact details. It asks about feasibility and a quote; it promises nothing.
 */
import { toCampaignCode } from "./inquiry";
import { INQUIRY_PRODUCTS, type CampaignCode } from "./public-config";

type Option<Id extends string> = { id: Id; label: string; phrase: string };

export const B2B_USE_CASES = [
  { id: "staff", label: "Danh thiếp nhân viên", phrase: "danh thiếp nhân viên" },
  { id: "gifts", label: "Quà tặng doanh nghiệp", phrase: "quà tặng doanh nghiệp" },
  { id: "events", label: "Hội nghị và sự kiện công nghệ", phrase: "hội nghị hoặc sự kiện công nghệ" },
  { id: "hackathon", label: "Hackathon và cộng đồng sáng tạo", phrase: "hackathon hoặc cộng đồng sáng tạo" },
  { id: "partners", label: "Bộ quà tặng đối tác", phrase: "bộ quà tặng đối tác" },
] as const satisfies readonly Option<string>[];

export const B2B_FORMATS = [
  { id: "vagalab", label: "Giữ thiết kế VagaLab", phrase: "giữ thiết kế Signature của VagaLab" },
  { id: "branded", label: "Thêm nhận diện thương hiệu", phrase: "thêm nhận diện thương hiệu lên thẻ" },
  { id: "custom", label: "Cần tư vấn hình dạng khác", phrase: "cần tư vấn hình dạng hoặc kích thước khác" },
] as const satisfies readonly Option<string>[];

export const B2B_BRANDING = [
  { id: "logo", label: "Logo hoặc tên trên mặt trước", phrase: "logo hoặc tên thương hiệu trên mặt trước" },
  { id: "pcb", label: "Màu hoặc họa tiết PCB riêng", phrase: "màu hoặc họa tiết PCB riêng" },
  { id: "names", label: "In hoặc khắc tên từng người", phrase: "in hoặc khắc tên từng người" },
  { id: "packaging", label: "Bao bì quà tặng", phrase: "bao bì quà tặng" },
  { id: "destinations", label: "Trang đích riêng cho từng thẻ", phrase: "trang đích riêng cho từng thẻ" },
] as const satisfies readonly Option<string>[];

export const B2B_TIMEFRAMES = [
  { id: "1m", label: "Trong 1 tháng", phrase: "trong vòng 1 tháng" },
  { id: "1-3m", label: "1–3 tháng", phrase: "trong 1–3 tháng" },
  { id: "3m+", label: "Trên 3 tháng", phrase: "sau 3 tháng" },
  { id: "unsure", label: "Chưa xác định", phrase: "chưa xác định" },
] as const satisfies readonly Option<string>[];

export type B2bUseCaseId = (typeof B2B_USE_CASES)[number]["id"];
export type B2bFormatId = (typeof B2B_FORMATS)[number]["id"];
export type B2bBrandingId = (typeof B2B_BRANDING)[number]["id"];
export type B2bTimeframeId = (typeof B2B_TIMEFRAMES)[number]["id"];

/** An estimate for the conversation, not a minimum or maximum order. */
export const B2B_QUANTITY_LIMITS = { min: 1, max: 10_000 } as const;

export type B2bQuantityResult = { ok: true; value: number } | { ok: false; error: string };

export function validateB2bQuantity(raw: string): B2bQuantityResult {
  const value = raw.trim().replace(/[.\s]/g, "");
  if (value === "") return { ok: false, error: "Nhập số lượng thẻ dự kiến." };
  if (!/^\d+$/.test(value)) return { ok: false, error: "Số lượng là số nguyên, ví dụ 50." };
  const quantity = Number(value);
  if (quantity < B2B_QUANTITY_LIMITS.min) return { ok: false, error: "Số lượng dự kiến tối thiểu là 1 thẻ." };
  if (quantity > B2B_QUANTITY_LIMITS.max) {
    return { ok: false, error: "Nhập tối đa 10.000 ở đây; số lớn hơn hãy ghi rõ khi trao đổi." };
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
};

const vi = new Intl.NumberFormat("vi-VN");

function phraseOf<T extends { id: string; phrase: string }>(options: readonly T[], id: string): string {
  const found = options.find((o) => o.id === id);
  if (!found) throw new RangeError(`unknown option ${id}`);
  return found.phrase;
}

/** Fixed Vietnamese template. Throws on a quantity that did not pass validateB2bQuantity. */
export function buildB2bInquiryMessage(choices: B2bChoices): string {
  const { quantity } = choices;
  if (!Number.isInteger(quantity) || quantity < B2B_QUANTITY_LIMITS.min || quantity > B2B_QUANTITY_LIMITS.max) {
    throw new RangeError("quantity outside the B2B inquiry range");
  }
  const product = INQUIRY_PRODUCTS[0];
  const lines = [`Chào VagaLab, bên mình muốn tìm hiểu ${product.name} (${product.sku}) cho doanh nghiệp.`];
  if (choices.useCase) lines.push(`Mục đích: ${phraseOf(B2B_USE_CASES, choices.useCase)}.`);
  lines.push(`Số lượng dự kiến: khoảng ${vi.format(quantity)} thẻ.`);
  lines.push(`Định dạng: ${phraseOf(B2B_FORMATS, choices.format)}.`);
  // Keep the canonical order whatever order the boxes were ticked in.
  const branding = B2B_BRANDING.filter((o) => choices.branding.includes(o.id)).map((o) => o.phrase);
  if (branding.length > 0) lines.push(`Nhận diện mong muốn: ${branding.join(", ")}.`);
  if (choices.acrylic) lines.push("Bộ mica bảo vệ: có quan tâm.");
  lines.push(`Thời gian mong muốn: ${phraseOf(B2B_TIMEFRAMES, choices.timeframe)}.`);
  lines.push("Mình muốn trao đổi thêm về khả năng thực hiện và báo giá.");
  const campaign = toCampaignCode(choices.code);
  if (campaign) lines.push(`Mã: ${campaign}`);
  return lines.join("\n");
}
