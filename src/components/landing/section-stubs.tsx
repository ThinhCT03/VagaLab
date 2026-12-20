import { Check } from "lucide-react";
import { Section } from "@/components/ui/section";
import { SpecPlate } from "@/components/ui/spec-plate";
import { type Locale, type Translate, translator } from "@/lib/i18n";
import { SECTION_IDS } from "@/lib/navigation";
import { formatPrice, pricingFor, type PriceTier } from "@/lib/public-config";
import { cn } from "@/lib/utils";
import { PcbCardBackArt } from "./pcb-card/pcb-card-back-art";

/**
 * Landing sections for the navigation anchors. Hardware and pricing follow the Signature Series
 * concept (Rev 1.0). The playground stays a short placeholder until slice 2B builds the previews.
 */

const cardSpecs = (t: Translate) => [
  { key: "PCB", value: t("FR4 · 2 lớp", "FR4 · 2 layers") },
  { key: t("Kích thước", "Size"), value: t("85,6 × 54 mm", "85.6 × 54 mm") },
  { key: t("Độ dày", "Thickness"), value: t("1,6 mm", "1.6 mm") },
  { key: t("Góc bo", "Corners"), value: "R3 mm" },
  { key: t("Lỗ lắp mica", "Acrylic holes"), value: t("4 × Ø2,2 mm NPTH", "4 × Ø2.2 mm NPTH") },
  { key: t("Lỗ móc khóa", "Keyring hole"), value: "1 × Ø5–6 mm NPTH" },
  { key: t("Cạnh bo", "Board edge"), value: t("FR4 tự nhiên, không mạ cạnh", "Bare FR4, no edge plating") },
  { key: "LED", value: t("Amber, sáng khi đủ năng lượng RF, không cần pin", "Amber, lights up from RF energy, no battery") },
];

const acrylic = (t: Translate) => [
  { key: t("Cấu trúc", "Structure"), value: t("Hai tấm mica trong 1 mm, trước và sau", "Two clear 1 mm acrylic plates, front and back") },
  { key: t("Lắp ráp", "Assembly"), value: t("4 ốc nylon M2 và spacer, tháo rời được", "4 nylon M2 screws with spacers, removable") },
  { key: t("Tổng độ dày", "Total thickness"), value: t("Khoảng 4–5 mm, chưa tính đầu ốc", "About 4–5 mm, not counting screw heads") },
  { key: t("Mặt sau", "Back"), value: t("Không che mã QR và Card ID", "QR code and Card ID stay visible") },
];

export function HardwareStub({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <Section
      id={SECTION_IDS.hardware}
      index="01"
      label={t("Phần cứng", "Hardware")}
      title={t("Bo mạch thật, cỡ thẻ ngân hàng.", "A real circuit board, the size of a bank card.")}
    >
      <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="max-w-xl text-[17px]">
            {t(
              "Mặt trước là PCB Art và vùng chạm NFC. Mặt sau in hướng dẫn, mã QR riêng và Card ID của từng thẻ, cùng dẫn tới một địa chỉ cố định. PIN bí mật nằm trong bao bì kích hoạt, không in trên PCB.",
              "The front carries the PCB Art and the NFC touch zone. The back carries instructions, an individual QR code and the Card ID, all leading to one permanent address. The secret PIN comes in the activation packaging and is never printed on the PCB.",
            )}
          </p>
          <figure className="mt-8">
            <div className="aspect-[936/630] w-full">
              <PcbCardBackArt locale={locale} />
            </div>
            <figcaption className="mono-label mt-2 text-center text-[10px] text-text-secondary">
              {t("Mặt sau · Mã QR trong hình là minh họa", "Back · The QR code shown is an illustration")}
            </figcaption>
          </figure>
        </div>
        <div className="space-y-10 lg:col-span-5">
          <SpecPlate caption={t("Thông số dự kiến · chưa phải bản vẽ sản xuất", "Target specifications · not a production drawing")} rows={cardSpecs(t)} />
          <SpecPlate caption={t("Bộ mica bảo vệ · phụ kiện tùy chọn", "Acrylic protection set · optional accessory")} rows={acrylic(t)} />
        </div>
      </div>
    </Section>
  );
}

function TierColumn({ tier, locale }: { tier: PriceTier; locale: Locale }) {
  const future = tier.id === "business";
  return (
    <article
      aria-labelledby={`tier-${tier.id}`}
      data-testid={`tier-${tier.id}`}
      className={cn(
        "flex flex-col border-t py-6 md:px-6 md:first:pl-0 md:last:pr-0",
        tier.emphasis ? "border-t-2 border-accent-gold" : "border-border-subtle",
      )}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h3 id={`tier-${tier.id}`} className="text-[20px] font-bold text-text-primary">
          {tier.name}
        </h3>
        <span className={cn("mono-label", future ? "text-text-secondary" : "text-accent-gold")}>{tier.availability}</span>
      </header>
      <p
        className={cn(
          "mt-4 text-[32px] leading-none font-bold tracking-[-0.01em]",
          tier.emphasis ? "text-accent-gold" : "text-text-primary",
          future && "text-text-primary/80",
        )}
      >
        {formatPrice(tier.price, locale)}
      </p>
      <p className="mt-2 text-[14px] text-text-secondary">{tier.unit}</p>
      <ul className="mt-6 space-y-2.5 border-t border-border-subtle pt-5 text-[15px]">
        {tier.features.map((feature) => (
          <li key={feature} className={cn("flex gap-2.5", future ? "text-text-secondary" : "text-text-primary/90")}>
            <Check aria-hidden="true" className={cn("mt-1 size-4 shrink-0", future ? "text-text-secondary" : "text-accent-gold")} />
            {feature}
          </li>
        ))}
      </ul>
      {tier.footnote ? <p className="mt-auto pt-6 text-[13px] text-text-secondary">{tier.footnote}</p> : null}
    </article>
  );
}

export function PricingStub({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const pricing = pricingFor(locale);
  return (
    <Section
      id={SECTION_IDS.pricing}
      index="03"
      label={t("Bảng giá", "Pricing")}
      title={t("Một phần cứng, nhiều cấp dịch vụ.", "One piece of hardware, several service levels.")}
    >
      <p className="mt-6 max-w-2xl text-[17px]">
        {t(
          "Basic và Pro dự kiến triển khai năm 2027 trên cùng một PCB: phần cứng không đổi khi nâng cấp phần mềm. Business là định hướng mở rộng.",
          "Basic and Pro are planned for 2027 on the same PCB: the hardware stays the same when you upgrade the software. Business is a future direction.",
        )}
      </p>
      <p className="mono-label mt-6 text-accent-gold" data-testid="pricing-status">
        {pricing.status}
      </p>
      <div className="mt-4 grid md:grid-cols-3">
        {pricing.tiers.map((tier) => (
          <TierColumn key={tier.id} tier={tier} locale={locale} />
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-[14px] text-text-secondary">{pricing.note}</p>
      <p className="mt-6">
        <a
          href={`#${SECTION_IDS.contact}`}
          data-testid="pricing-inquiry-link"
          className="inline-flex min-h-11 items-center text-accent-gold underline-offset-4 hover:underline"
        >
          {t("Hỏi về ngày mở bán", "Ask about the launch date")}
        </a>
      </p>
    </Section>
  );
}
