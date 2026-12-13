import { ArrowUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { InquiryView } from "@/lib/inquiry";
import { INQUIRY_PRODUCTS } from "@/lib/public-config";
import { cn } from "@/lib/utils";
import { InquiryComposer } from "./inquiry-composer";

/**
 * Renders the inquiry experience for the resolved state. Channel buttons exist only for
 * verified channels; the closed state has no button, form field or signup of any kind.
 */
export function InquiryPanel({ view }: { view: InquiryView }) {
  const open = view.state !== "closed";
  const steps = [
    "Chọn sản phẩm và số lượng",
    "Sao chép lời nhắn",
    open
      ? `Mở ${view.channels.map((c) => c.label).join(" hoặc ")} và tự gửi`
      : "Gửi ở nơi bạn biết đến VagaLab",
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

        {open ? (
          <div className="mt-8">
            <div className="flex flex-wrap gap-3">
              {view.channels.map((channel, i) => (
                <a
                  key={channel.id}
                  href={channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-inquiry-channel={channel.id}
                  className={cn(
                    buttonVariants({ variant: i === 0 ? "primary" : "secondary", size: "lg" }),
                    "max-sm:w-full",
                  )}
                >
                  Mở {channel.label} để gửi lời nhắn
                  <ArrowUpRight aria-hidden="true" />
                </a>
              ))}
            </div>
            <p className="mt-4 max-w-md text-[14px] text-text-secondary">
              Bạn tự gửi tin nhắn; VagaLab không tự đăng ký hay gửi gì thay bạn.
            </p>
          </div>
        ) : null}
      </div>

      <InquiryComposer products={INQUIRY_PRODUCTS} intent={view.intent} />
    </div>
  );
}
