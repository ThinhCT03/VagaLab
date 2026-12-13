import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SpecPlate } from "@/components/ui/spec-plate";
import { SECTION_IDS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NfcSimulationProvider, ProductStage, SimulationStatus, TapButton } from "./hero-interaction";
import { PcbCardAnnotations } from "./pcb-card/pcb-card-annotations";
import { PcbCardArt } from "./pcb-card/pcb-card-art";

/** Design targets from the Rev 1.0 concept (docs/HARDWARE.md). Not a fabrication drawing. */
const DESIGN_TARGETS = [
  { key: "Kích thước", value: "85,6 × 54 mm" },
  { key: "Vật liệu", value: "FR4 1,6 mm · ENIG" },
  { key: "Kết nối", value: "NFC 13,56 MHz" },
  { key: "Dự phòng", value: "Mã QR ở mặt sau" },
] as const;

export function Hero() {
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
              <span>Rev 1.0 · Mẫu thử</span>
            </p>
            <h1
              id="hero-title"
              className="mt-4 text-[clamp(32px,8.8vw,36px)] leading-[1.15] font-bold tracking-[-0.012em] text-text-primary sm:text-[44px] lg:text-[38px] xl:text-[46px]"
            >
              <span className="block">Chạm một lần.</span>{" "}
              <span className="block text-balance">Mở thế giới của bạn.</span>
            </h1>
          </div>

          <div className="mt-2 lg:col-span-7 lg:col-start-6 lg:row-span-6 lg:row-start-1 lg:mt-0 lg:self-center">
            <ProductStage
              art={<PcbCardArt />}
              annotations={<PcbCardAnnotations />}
              className="mx-auto aspect-[1000/780] w-full max-md:-my-[9%] md:max-w-[680px] lg:max-w-none"
            />
            <p id="nfc-sim-note" className="mono-label mx-auto mt-1 max-w-md text-center text-[10px] leading-relaxed text-text-secondary">
              Mô phỏng tương tác · Hình minh họa concept
              <span className="max-sm:hidden">, chưa phải bản vẽ sản xuất</span>
            </p>
          </div>

          <HeroActions className="mt-5 lg:col-span-5 lg:col-start-1 lg:row-start-4 lg:mt-8" />
          <HeroCopy className="lg:col-span-5 lg:col-start-1 lg:row-start-3" />
          <SpecPlate
            caption="Thông số dự kiến"
            rows={DESIGN_TARGETS}
            className="mt-10 max-w-md lg:col-span-5 lg:col-start-1 lg:row-start-5"
          />
        </Container>
        <SimulationStatus />
      </section>
    </NfcSimulationProvider>
  );
}

function HeroCopy({ className }: { className?: string }) {
  return (
    <div className={cn("mt-6 max-w-[34rem] space-y-3 text-[17px] leading-[1.6]", className)}>
      <p className="text-text-primary/85">
        Thẻ NFC làm từ bo mạch PCB thật: nền đen mờ, đường đồng mạ vàng ENIG và đèn LED amber sáng lên khi bạn chạm,
        không cần pin. Hôm nay mở portfolio, ngày mai mở dự án mới: đổi đường dẫn trực tuyến, không cần ghi lại chip.
      </p>
      <p className="text-[15px] text-text-secondary">
        Điện thoại không có NFC vẫn quét được mã QR ở mặt sau, dẫn tới cùng một địa chỉ.
      </p>
    </div>
  );
}

function HeroActions({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      <TapButton className="max-sm:flex-1" />
      <Link href={`/#${SECTION_IDS.hardware}`} className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "max-sm:flex-1")}>
        Khám phá phần cứng
        <ArrowDown aria-hidden="true" />
      </Link>
    </div>
  );
}
