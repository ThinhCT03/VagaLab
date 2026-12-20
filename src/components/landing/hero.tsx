import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SpecPlate } from "@/components/ui/spec-plate";
import { type Locale, localizedPath, type Translate, translator } from "@/lib/i18n";
import { SECTION_IDS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NfcSimulationProvider, ProductStage, SimulationStatus, TapButton } from "./hero-interaction";
import { PcbCardAnnotations } from "./pcb-card/pcb-card-annotations";
import { CARD_TITLE, PcbCardArt } from "./pcb-card/pcb-card-art";

/** Design targets from the Rev 1.0 concept (docs/HARDWARE.md). Not a fabrication drawing. */
const designTargets = (t: Translate) => [
  { key: t("Kích thước", "Size"), value: t("85,6 × 54 mm", "85.6 × 54 mm") },
  { key: t("Vật liệu", "Material"), value: t("FR4 1,6 mm · ENIG", "FR4 1.6 mm · ENIG") },
  { key: t("Kết nối", "Connection"), value: t("NFC 13,56 MHz", "NFC 13.56 MHz") },
  { key: t("Dự phòng", "Backup"), value: t("Mã QR ở mặt sau", "QR code on the back") },
];

export function Hero({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <NfcSimulationProvider>
      <section aria-labelledby="hero-title" className="relative overflow-x-clip">
        {/*
          One DOM order for every breakpoint: headline, product, actions, copy, targets.
          From lg the text column (5 of 12) is placed in rows 2–5, centred by two 1fr spacer rows,
          while the landscape card spans every row on the right (7 of 12).
        */}
        <Container className="grid grid-cols-1 pt-6 pb-14 md:pt-10 lg:min-h-[calc(100svh-var(--nav-height))] lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_auto_1fr] lg:gap-x-8 lg:py-10">
          <div className="lg:col-span-5 lg:row-start-2">
            <p className="mono-label flex flex-wrap items-center gap-x-2 gap-y-1 text-text-secondary">
              <span className="text-accent-gold">Signature NFC Card</span>
              <span aria-hidden="true">·</span>
              <span>{t("Rev 1.0 · Mẫu thử", "Rev 1.0 · Prototype")}</span>
            </p>
            <h1
              id="hero-title"
              className="mt-4 text-[clamp(32px,8.8vw,36px)] leading-[1.15] font-bold tracking-[-0.012em] text-text-primary sm:text-[44px] lg:text-[38px] xl:text-[46px]"
            >
              <span className="block">{t("Chạm một lần.", "Tap once.")}</span>{" "}
              <span className="block text-balance">{t("Mở thế giới của bạn.", "Open your world.")}</span>
            </h1>
          </div>

          <div className="mt-2 lg:col-span-7 lg:col-start-6 lg:row-span-6 lg:row-start-1 lg:mt-0 lg:self-center">
            <ProductStage
              art={<PcbCardArt title={CARD_TITLE[locale]} />}
              annotations={<PcbCardAnnotations locale={locale} />}
              className="mx-auto aspect-[1000/780] w-full max-md:-my-[9%] md:max-w-[680px] lg:max-w-none"
            />
            <p id="nfc-sim-note" className="mono-label mx-auto mt-1 max-w-md text-center text-[10px] leading-relaxed text-text-secondary">
              {t("Mô phỏng tương tác · Hình minh họa concept", "Interactive simulation · Concept illustration")}
              <span className="max-sm:hidden">{t(", chưa phải bản vẽ sản xuất", ", not a production drawing")}</span>
            </p>
          </div>

          <HeroActions locale={locale} className="mt-5 lg:col-span-5 lg:col-start-1 lg:row-start-4 lg:mt-8" />
          <HeroCopy t={t} className="lg:col-span-5 lg:col-start-1 lg:row-start-3" />
          <SpecPlate
            caption={t("Thông số dự kiến", "Target specifications")}
            rows={designTargets(t)}
            className="mt-10 max-w-md lg:col-span-5 lg:col-start-1 lg:row-start-5"
          />
        </Container>
        <SimulationStatus />
      </section>
    </NfcSimulationProvider>
  );
}

function HeroCopy({ t, className }: { t: Translate; className?: string }) {
  return (
    <div className={cn("mt-6 max-w-[34rem] space-y-3 text-[17px] leading-[1.6]", className)}>
      <p className="text-text-primary/85">
        {t(
          "Thẻ NFC làm từ bo mạch PCB thật: nền đen mờ, đường đồng mạ vàng ENIG và đèn LED amber sáng lên khi bạn chạm, không cần pin. Hôm nay mở portfolio, ngày mai mở dự án mới: đổi đường dẫn trực tuyến, không cần ghi lại chip.",
          "An NFC card made from a real PCB: matte black, with ENIG gold-plated copper traces and an amber LED that lights up when you tap, no battery needed. Open your portfolio today and a new project tomorrow: change the link online without rewriting the chip.",
        )}
      </p>
      <p className="text-[15px] text-text-secondary">
        {t(
          "Điện thoại không có NFC vẫn quét được mã QR ở mặt sau, dẫn tới cùng một địa chỉ.",
          "Phones without NFC can scan the QR code on the back, which leads to the same address.",
        )}
      </p>
    </div>
  );
}

function HeroActions({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      <TapButton className="max-sm:flex-1" />
      <Link href={localizedPath(`/#${SECTION_IDS.hardware}`, locale)} className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "max-sm:flex-1")}>
        {translator(locale)("Khám phá phần cứng", "Explore the hardware")}
        <ArrowDown aria-hidden="true" />
      </Link>
    </div>
  );
}
