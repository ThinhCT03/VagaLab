import { ArrowUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { InquiryChannel } from "@/lib/inquiry";
import { cn } from "@/lib/utils";

/**
 * Buttons for verified channels only (from resolveInquiry). Each opens the channel in a new tab;
 * the visitor pastes and sends the message personally. Renders nothing without channels.
 */
export function ChannelLinks({ channels, className }: { channels: readonly InquiryChannel[]; className?: string }) {
  if (channels.length === 0) return null;
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-3">
        {channels.map((channel, i) => (
          <a
            key={channel.id}
            href={channel.url}
            target="_blank"
            rel="noopener noreferrer"
            data-inquiry-channel={channel.id}
            className={cn(buttonVariants({ variant: i === 0 ? "primary" : "secondary", size: "lg" }), "max-sm:w-full")}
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
  );
}
