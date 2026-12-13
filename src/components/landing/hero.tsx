import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SpecPlate } from "@/components/ui/spec-plate";
import { SECTION_IDS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NfcSimulationProvider, ProductStage, SimulationStatus, TapButton } from "./hero-interaction";
import { PcbAnnotations } from "./pcb-keychain/pcb-annotations";
import { PcbKeychainArt } from "./pcb-keychain/pcb-keychain-art";

/** Design targets only (docs/HARDWARE.md). Nothing here is a measured specification. */
const DESIGN_TARGETS = [
  { key: "Đế mạch", value: "FR4 đen mờ" },
  { key: "Bề mặt", value: "Đồng mạ vàng ENIG" },
  { key: "Kết nối", value: "NFC 13,56 MHz" },
  { key: "Dự phòng", value: "Mã QR in mặt sau" },
] as const;

export function Hero() {
  return (
    <NfcSimulationProvider>
      <section aria-labelledby="hero-title" className="relative overflow-x-clip">
        {/*
          One DOM order for every breakpoint: headline, product, actions, copy, targets.
          From lg the text column is placed explicitly in rows 2–5, centred by two 1fr spacer rows,
          while the product spans all rows on the right.
        */}
        <Container className="grid grid-cols-1 pt-6 pb-14 md:pt-10 lg:min-h-[calc(100svh-var(--nav-height))] lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_auto_1fr] lg:gap-x-8 lg:py-10">
          <div className="lg:col-span-6 lg:row-start-2">
            <p className="mono-label flex flex-wrap items-center gap-x-2 gap-y-1 text-text-secondary">
              <span className="text-accent-gold">VL-K1</span>
              <span aria-hidden="true">·</span>
              <span className="max-sm:hidden">Móc khóa PCB NFC</span>
              <span aria-hidden="true" className="max-sm:hidden">
                ·
              </span>
              <span>Rev 1.0 · Mẫu thử</span>
            </p>
            <h1
              id="hero-title"
              className="mt-4 text-[clamp(32px,8.8vw,36px)] leading-[1.15] font-bold tracking-[-0.012em] text-text-primary sm:text-[44px] lg:text-[52px] xl:text-[56px]"
            >
              <span className="block">Chạm một lần.</span>{" "}
              <span className="block text-balance">Mở thế giới của bạn.</span>
            </h1>
          </div>

          <div className="mt-3 lg:col-span-6 lg:col-start-7 lg:row-span-6 lg:row-start-1 lg:mt-0 lg:self-center">
            <ProductStage
              art={<PcbKeychainArt />}
              annotations={<PcbAnnotations />}
              className="mx-auto aspect-[600/700] w-[min(100%,calc(39svh*0.857))] sm:w-[min(100%,calc(52svh*0.857))] lg:w-[min(100%,calc((100svh-var(--nav-height)-72px)*0.857))]"
            />
            <p id="nfc-sim-note" className="mono-label mx-auto mt-1 max-w-sm text-center text-[10px] leading-relaxed text-text-secondary">
              Mô phỏng tương tác · Hình minh họa ý tưởng
              <span className="max-sm:hidden">, không phải sơ đồ mạch đã kiểm chứng</span>
            </p>
          </div>

          <HeroActions className="mt-5 lg:col-span-6 lg:col-start-1 lg:row-start-4 lg:mt-8" />
          <HeroCopy className="lg:col-span-6 lg:col-start-1 lg:row-start-3" />
          <SpecPlate
            caption="Mục tiêu thiết kế · chưa đo kiểm"
            rows={DESIGN_TARGETS}
            className="mt-10 max-w-md lg:col-span-6 lg:col-start-1 lg:row-start-5"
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
        Móc khóa NFC chế tác từ bo mạch PCB thật, với hoa văn đồng mạ vàng ENIG. Hôm nay mở portfolio, ngày mai mở dự án
        mới: bạn đổi đường dẫn trực tuyến, không cần ghi lại chip.
      </p>
      <p className="text-[15px] text-text-secondary">
        Điện thoại không có NFC vẫn quét được mã QR in ở mặt sau, dẫn tới cùng một địa chỉ.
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
