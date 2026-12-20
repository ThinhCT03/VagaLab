import { Nfc } from "lucide-react";
import type { ComponentType } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { BrandSymbol } from "@/components/layout/brand-mark";
import { BrowserBar } from "../phone-frame";

export type RedirectScreenPhase = "idle" | "detect" | "loading" | "shown";

export type RedirectPage = { id: "portfolio" | "website" | "social"; host: string; path: string };

type RedirectScreenProps = {
  phase: RedirectScreenPhase;
  cycle: number;
  cardHost: string;
  cardPath: string;
  /** Destination currently saved online (what the next tap opens). */
  saved: RedirectPage;
  /** Destination captured by the last tap. */
  target: RedirectPage;
};

/** Lock screen → system NFC prompt → card URL loading → destination page. Purely visual. */
export function RedirectScreen({ phase, cycle, cardHost, cardPath, saved, target }: RedirectScreenProps) {
  const t = useT();
  const Page = PAGES[target.id];
  if (phase === "loading") {
    return (
      <div className="flex h-full flex-col" data-testid="redirect-loading">
        <BrowserBar host={cardHost} path={cardPath} progress />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 pb-16 text-center">
          <span className="mono-label text-[10px] text-text-secondary">{t("Đang chuyển hướng", "Redirecting")}</span>
          <span className="font-mono text-[11.5px] leading-relaxed text-text-mono">
            {cardHost}
            {cardPath}
            <br />
            <span className="text-accent-gold">↓ 302</span>
            <br />
            {target.host}
            {target.path}
          </span>
        </div>
      </div>
    );
  }

  if (phase === "shown") {
    return (
      <div className="flex h-full flex-col" data-testid="redirect-page" data-destination={target.id}>
        <BrowserBar host={target.host} path={target.path} />
        <div className="min-h-0 flex-1 overflow-hidden"><Page /></div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col items-center px-5" data-testid="redirect-lock">
      <p className="mt-9 text-[13px] font-medium text-text-secondary">{t("Thứ Bảy, 13 tháng 12", "Saturday, 13 December")}</p>
      <p className="text-[64px] leading-none font-semibold tracking-[-0.02em] text-text-primary">9:41</p>

      {/* System NFC prompt, as in the hero simulation. */}
      <div
        data-visible={phase === "detect"}
        className="phone-prompt absolute inset-x-3 top-2 z-10 flex items-start gap-2.5 rounded-[16px] border border-border-subtle bg-bg-surface-hover px-3 py-2.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.8)]"
      >
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] bg-gold-fill text-on-gold">
          <Nfc aria-hidden="true" className="size-[18px]" />
        </span>
        <span className="min-w-0 leading-snug">
          <span className="mono-label block text-[9px] text-text-secondary">{t("Thẻ NFC · bây giờ", "NFC card · now")}</span>
          <span className="block truncate text-[12.5px] font-semibold text-text-primary">
            {t("Mở", "Open")} “{cardHost}
            {cardPath}”
          </span>
        </span>
      </div>

      <div className="relative mt-auto mb-12 flex w-full flex-col items-center">
        {/* A small Signature card approaches the phone on tap; field rings spread from its NFC zone. */}
        <span
          aria-hidden="true"
          data-near={phase === "detect"}
          className="phone-mini-card relative block aspect-[85.6/54] w-[58%] rounded-[9px] border border-accent-gold/25 bg-[#101114] shadow-[0_16px_30px_-14px_rgba(0,0,0,0.9)]"
        >
          <BrandSymbol className="absolute top-[14%] left-[9%] h-[18%] w-auto" />
          <span className="absolute top-[16%] left-[27%] text-[9px] font-bold text-text-primary">VagaLab</span>
          <span className="absolute right-[8%] bottom-[14%] grid aspect-square w-[34%] place-items-center rounded-[6px] border border-accent-gold/60">
            <Nfc className="size-[42%] text-accent-gold" />
            {phase === "detect" ? (
              <span key={cycle} className="absolute top-1/2 left-1/2">
                {[0, 200, 400].map((delay) => (
                  <span
                    key={delay}
                    className="sim-ring absolute top-0 left-0 block size-[110px] rounded-full border border-accent-gold/60"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </span>
            ) : null}
          </span>
          <span className="absolute bottom-[16%] left-[9%] h-px w-[38%] bg-accent-gold/50" />
          <span className="absolute bottom-[26%] left-[9%] h-px w-[24%] bg-accent-gold/35" />
        </span>
        <p className="mt-5 text-center text-[12.5px] leading-snug text-text-primary">{t("Chạm thẻ vào mặt sau điện thoại", "Tap the card on the back of the phone")}</p>
        <p className="mt-2 max-w-full truncate rounded-full border border-border-subtle px-3 py-1 font-mono text-[10.5px] text-text-secondary">
          {t("Đích hiện tại", "Destination")} → <span className="text-text-mono">{saved.host}</span>
        </p>
      </div>
    </div>
  );
}

/* ---------- Fictional destination pages ---------- */

function Trace({ variant }: { variant: number }) {
  const paths = [
    "M6 34 H22 L30 26 H58 M30 26 V12 H46",
    "M6 12 H18 L26 20 V34 H58 M40 34 V22 H52",
    "M6 24 H58 M18 24 V12 H34 L42 4 M42 24 L50 32 H58",
    "M10 36 V20 L18 12 H50 M34 12 V28 H58",
  ];
  return (
    <svg viewBox="0 0 64 40" aria-hidden="true" className="h-auto w-full">
      <path d={paths[variant % paths.length]} fill="none" stroke="#d4af37" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
      <circle cx="58" cy={[26, 34, 24, 28][variant % 4]} r="2.4" fill="#0c0d10" stroke="#d4af37" strokeWidth="1.4" />
    </svg>
  );
}

function PortfolioPage() {
  const t = useT();
  const items = t(
    ["Bộ điều khiển LED", "Cảm biến môi trường", "Bàn phím cơ 40%", "Đồng hồ e-ink"],
    ["LED controller", "Environment sensor", "40% keyboard", "E-ink watch"],
  );
  return (
    <div className="px-4 pt-3">
      <p className="mono-label text-[9.5px] text-accent-gold">Minh An · Portfolio</p>
      <p className="mt-1.5 text-[19px] leading-tight font-bold text-text-primary">{t("Dự án phần cứng", "Hardware projects")}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-text-secondary">{t("Bo mạch, firmware và vỏ in 3D, 2024–2026.", "Boards, firmware and 3D-printed cases, 2024–2026.")}</p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {items.map((item, i) => (
          <div key={item} className="rounded-[10px] border border-white/[0.06] bg-[#14161a] p-2.5">
            <div className="rounded-[6px] bg-[#0f1013] px-2 py-3">
              <Trace variant={i} />
            </div>
            <p className="mt-2 text-[11px] leading-tight font-semibold text-text-primary">{item}</p>
            <p className="font-mono text-[9.5px] text-text-secondary">REV {i + 1}.0</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
        <span className="text-[11.5px] leading-tight text-text-secondary">{t("Nhận dự án mới từ 01/2027", "Open for projects from 01/2027")}</span>
        <span className="rounded-[8px] border border-accent-gold/60 px-2.5 py-1.5 text-[11px] font-semibold text-accent-gold">{t("Liên hệ", "Contact")}</span>
      </div>
    </div>
  );
}

function WebsitePage() {
  const t = useT();
  const services = t(["Thiết kế mạch PCB", "Lập trình firmware", "Làm mẫu số lượng nhỏ"], ["PCB design", "Firmware development", "Small-batch prototypes"]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 pb-2.5">
        <span className="flex items-center gap-2 text-[12px] font-bold text-text-primary">
          <span className="grid size-6 place-items-center rounded-[6px] bg-gold-fill font-mono text-[9px] text-on-gold">MA</span>
          Studio Minh An
        </span>
        <span aria-hidden="true" className="flex flex-col gap-[3px]">
          <span className="h-px w-4 bg-text-secondary" />
          <span className="h-px w-4 bg-text-secondary" />
        </span>
      </div>
      <div className="px-4 pt-5">
        <p className="text-[21px] leading-[1.2] font-bold text-text-primary">{t("Phần cứng theo yêu cầu, từ ý tưởng tới bo mẫu.", "Custom hardware, from idea to prototype board.")}</p>
        <p className="mt-2 text-[11.5px] leading-snug text-text-secondary">{t("Studio nhỏ tại TP.HCM, nhận dự án IoT và đồ điện tử cá nhân.", "A small studio in Ho Chi Minh City for IoT and personal electronics.")}</p>
        <span className="mt-4 inline-flex h-9 items-center rounded-[9px] bg-gold-fill px-3.5 text-[12px] font-semibold text-on-gold">
          {t("Đặt lịch tư vấn", "Book a call")}
        </span>
      </div>
      <ul className="mt-6 border-t border-white/[0.06] px-4">
        {services.map((service, i) => (
          <li key={service} className="flex h-11 items-center gap-3 border-b border-white/[0.06] text-[12px] text-text-primary">
            <span className="font-mono text-[10px] text-accent-gold">0{i + 1}</span>
            {service}
          </li>
        ))}
      </ul>
      <div className="mt-auto px-4 pb-9">
        <p className="mono-label text-[9px] text-text-secondary">{t("Dự án gần đây", "Recent projects")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[2, 3].map((variant) => (
            <span key={variant} className="rounded-[8px] border border-white/[0.06] bg-[#14161a] px-3 py-2.5">
              <Trace variant={variant} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function SocialPage() {
  const t = useT();
  const tones = ["#15171b", "#1a1c21", "#121317", "#191b20", "#14161a", "#1c1e23", "#16181c", "#121418", "#1a1b20", "#131418", "#1b1d22", "#15161a"];
  return (
    <div className="px-4 pt-2">
      <div className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-full border border-accent-gold/60 bg-[#15171b] font-mono text-[16px] font-semibold text-accent-gold">
          MA
        </span>
        <div className="grid flex-1 grid-cols-3 text-center">
          {[
            ["128", t("Bài viết", "Posts")],
            [t("2,4K", "2.4K"), t("Theo dõi", "Followers")],
            ["18K", t("Lượt thích", "Likes")],
          ].map(([value, label]) => (
            <span key={label} className="leading-tight">
              <span className="block text-[13px] font-bold text-text-primary">{value}</span>
              <span className="block text-[9.5px] text-text-secondary">{label}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2.5 text-[12.5px] font-semibold text-text-primary">@minhan.hw</p>
      <p className="text-[11px] leading-snug text-text-secondary">{t("Nhật ký làm phần cứng mỗi tuần.", "A weekly hardware build log.")}</p>
      <span className="mt-3 flex h-8 items-center justify-center rounded-[8px] bg-gold-fill text-[12px] font-semibold text-on-gold">
        {t("Theo dõi", "Follow")}
      </span>
      <div className="mt-3 grid grid-cols-3 gap-[3px]">
        {tones.map((tone, i) => (
          <span key={i} className="grid aspect-square place-items-center p-2.5" style={{ backgroundColor: tone }}>
            {i % 3 === 1 ? <Trace variant={i} /> : null}
          </span>
        ))}
      </div>
    </div>
  );
}

const PAGES: Record<RedirectPage["id"], ComponentType> = {
  portfolio: PortfolioPage,
  website: WebsitePage,
  social: SocialPage,
};
