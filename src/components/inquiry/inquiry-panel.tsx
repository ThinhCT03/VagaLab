import type { ReactNode } from "react";
import { type Locale, translator } from "@/lib/i18n";
import type { InquiryView } from "@/lib/inquiry";
import { cn } from "@/lib/utils";
import { ChannelLinks } from "./channel-links";

type InquiryPanelProps = {
  view: InquiryView;
  /** The page's composer (retail or B2B), rendered beside the steps. */
  composer: ReactNode;
  /** What the visitor chooses first, e.g. “Chọn sản phẩm và số lượng”. */
  firstStep: string;
  locale: Locale;
};

/**
 * Renders the inquiry experience for the resolved state. Channel buttons exist only for
 * verified channels; the closed state has no button, form field or signup of any kind.
 */
export function InquiryPanel({ view, composer, firstStep, locale }: InquiryPanelProps) {
  const t = translator(locale);
  const open = view.state !== "closed";
  const steps = [
    firstStep,
    t("Sao chép lời nhắn", "Copy the message"),
    open
      ? t(
          `Mở ${view.channels.map((c) => c.label).join(" hoặc ")} và tự gửi`,
          `Open ${view.channels.map((c) => c.label).join(" or ")} and send it yourself`,
        )
      : t("Gửi ở nơi bạn biết đến VagaLab", "Send it where you found VagaLab"),
  ];

  return (
    <div data-inquiry-state={view.state} className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 xl:gap-16">
      <div>
        <p className="mono-label flex items-center gap-2.5 text-text-primary" data-testid="inquiry-status">
          <span
            aria-hidden="true"
            className={cn("size-2 rounded-full", open ? "bg-accent-gold" : "border border-text-secondary")}
          />
          {view.status}
        </p>
        <p className="mt-4 max-w-md text-[16px] leading-[1.65] text-text-secondary">{view.lead}</p>

        <ol className="mt-8 border-t border-border-subtle">
          {steps.map((label, i) => (
            <li key={label} className="flex items-baseline gap-4 border-b border-border-subtle py-3.5">
              <span className="mono-label w-6 text-accent-gold">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-[15px] text-text-primary">{label}</span>
            </li>
          ))}
        </ol>

        <ChannelLinks channels={view.channels} locale={locale} className="mt-8" />
      </div>

      {composer}
    </div>
  );
}
