import { Check } from "lucide-react";
import { Section } from "@/components/ui/section";
import { SpecPlate } from "@/components/ui/spec-plate";
import { SECTION_IDS } from "@/lib/navigation";
import { formatPrice, publicConfig, type PriceTier } from "@/lib/public-config";
import { cn } from "@/lib/utils";
import { PcbCardBackArt } from "./pcb-card/pcb-card-back-art";

/**
 * Landing sections for the navigation anchors. Hardware and pricing follow the Signature Series
 * concept (Rev 1.0). The playground stays a short placeholder until slice 2B builds the previews.
 */

const CARD_SPECS = [
  { key: "PCB", value: "FR4 · 2 lớp" },
  { key: "Kích thước", value: "85,6 × 54 mm" },
  { key: "Độ dày", value: "1,6 mm" },
  { key: "Góc bo", value: "R3 mm" },
  { key: "Lỗ lắp mica", value: "4 × Ø2,2 mm NPTH" },
  { key: "Lỗ móc khóa", value: "1 × Ø5–6 mm NPTH" },
  { key: "Cạnh bo", value: "FR4 tự nhiên, không mạ cạnh" },
  { key: "LED", value: "Amber, sáng khi đủ năng lượng RF, không cần pin" },
] as const;

const ACRYLIC = [
  { key: "Cấu trúc", value: "Hai tấm mica trong 1 mm, trước và sau" },
  { key: "Lắp ráp", value: "4 ốc nylon M2 và spacer, tháo rời được" },
  { key: "Tổng độ dày", value: "Khoảng 4–5 mm, chưa tính đầu ốc" },
  { key: "Mặt sau", value: "Không che mã QR và Card ID" },
] as const;

const MODES = [
  { key: "Link nhanh", value: "Mở thẳng portfolio, mạng xã hội hoặc trang dự án." },
  { key: "Danh thiếp số", value: "Tên, vai trò, tối đa năm liên kết và nút lưu danh bạ." },
  { key: "VietQR", value: "Tùy chọn nhận chuyển khoản, tắt cho tới khi được kiểm tra." },
  { key: "Báo mất", value: "Tạm ẩn nội dung, chỉ hiện lời nhắn và nút gọi cho chủ thẻ." },
] as const;

export function HardwareStub() {
  return (
    <Section id={SECTION_IDS.hardware} index="01" label="Phần cứng" title="Bo mạch thật, cỡ thẻ ngân hàng.">
      <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="max-w-xl text-[17px]">
            Mặt trước là PCB Art và vùng chạm NFC. Mặt sau in hướng dẫn, mã QR riêng và Card ID của từng thẻ, cùng dẫn tới
            một địa chỉ cố định. PIN bí mật nằm trong bao bì kích hoạt, không in trên PCB.
          </p>
          <figure className="mt-8">
            <div className="aspect-[936/630] w-full">
              <PcbCardBackArt />
            </div>
            <figcaption className="mono-label mt-2 text-center text-[10px] text-text-secondary">
              Mặt sau · Mã QR trong hình là minh họa
            </figcaption>
          </figure>
        </div>
        <div className="space-y-10 lg:col-span-5">
          <SpecPlate caption="Thông số dự kiến · chưa phải bản vẽ sản xuất" rows={CARD_SPECS} />
          <SpecPlate caption="Bộ mica bảo vệ · phụ kiện tùy chọn" rows={ACRYLIC} />
        </div>
      </div>
    </Section>
  );
}

export function PlaygroundStub() {
  return (
    <Section id={SECTION_IDS.playground} index="02" label="Tính năng" title="Một đường dẫn, bốn cách dùng.">
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <p className="max-w-xl text-[17px] lg:col-span-5">
          Chọn cách chiếc thẻ phản hồi khi được chạm và đổi lại bất cứ lúc nào. Bản xem thử tương tác cho từng chế độ đang
          được hoàn thiện.
        </p>
        <SpecPlate caption="Chế độ dự kiến" rows={MODES} className="lg:col-span-6 lg:col-start-7" />
      </div>
    </Section>
  );
}

function TierColumn({ tier }: { tier: PriceTier }) {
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
        {formatPrice(tier.price)}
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

export function PricingStub() {
  const { pricing, contact } = publicConfig;
  const channelUrl = contact.zalo ?? contact.messenger;
  const channelName = contact.zalo ? "Zalo" : "Messenger";
  return (
    <Section id={SECTION_IDS.pricing} index="03" label="Bảng giá" title="Một phần cứng, nhiều cấp dịch vụ.">
      <p className="mt-6 max-w-2xl text-[17px]">
        Basic và Pro dự kiến triển khai năm 2027 trên cùng một PCB: phần cứng không đổi khi nâng cấp phần mềm. Business là
        định hướng mở rộng.
      </p>
      <p className="mono-label mt-6 text-accent-gold" data-testid="pricing-status">
        {pricing.status}
      </p>
      <div className="mt-4 grid md:grid-cols-3">
        {pricing.tiers.map((tier) => (
          <TierColumn key={tier.id} tier={tier} />
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-[14px] text-text-secondary">{pricing.note}</p>
      {channelUrl ? (
        <p className="mt-6">
          <a
            href={channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-accent-gold underline-offset-4 hover:underline"
          >
            Nhận tin khi mở bán qua {channelName}
          </a>
        </p>
      ) : null}
    </Section>
  );
}
