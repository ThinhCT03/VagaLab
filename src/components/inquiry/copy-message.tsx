"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";

type CopyStatus = "idle" | "copied" | "manual";

type CopyMessageProps = {
  /** The composed message, or null while the visitor's choices are invalid. */
  message: string | null;
  /** Shown in the preview while `message` is null. */
  placeholder: string;
  rows?: number;
};

const COPIED_RESET_MS = 4000;

/**
 * Read-only message preview plus “Sao chép lời nhắn”. Uses the real Clipboard API only when the
 * visitor presses the button; when the browser refuses or lacks it, the text is selected for a
 * manual copy instead. Nothing is sent, stored or submitted.
 */
export function CopyMessage({ message, placeholder, rows = 5 }: CopyMessageProps) {
  const t = useT();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  // The status belongs to the exact text it was produced for; any change to the message resets it.
  const [result, setResult] = useState<{ status: CopyStatus; for: string | null }>({ status: "idle", for: null });
  const status = result.for === message ? result.status : "idle";

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setResult({ status: "idle", for: null }), COPIED_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    if (!message) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(message);
      setResult({ status: "copied", for: message });
    } catch {
      // Permission denied, insecure context or an in-app browser: select the text for manual copy.
      setResult({ status: "manual", for: message });
      ref.current?.focus();
      ref.current?.select();
    }
  }

  return (
    <>
      <div>
        <label htmlFor={id} className="text-[14px] font-medium text-text-primary">
          {t("Lời nhắn", "Message")}
        </label>
        <textarea
          id={id}
          ref={ref}
          readOnly
          data-inquiry-message
          rows={rows}
          value={message ?? placeholder}
          className="mt-2 block w-full resize-none border border-border-subtle bg-bg-primary px-4 py-3 text-[15px] leading-[1.6] text-text-primary outline-accent-gold focus-visible:outline-2 focus-visible:-outline-offset-2 lg:px-3.5 lg:text-[14px] xl:px-4 xl:text-[15px]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button onClick={copy} disabled={!message} size="lg" className="max-sm:w-full">
          {status === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {status === "copied" ? t("Đã sao chép", "Copied") : t("Sao chép lời nhắn", "Copy message")}
        </Button>
        <p role="status" aria-live="polite" data-copy-status={status} className="min-h-5 text-[14px]">
          {status === "copied" ? (
            <span className="text-led-green">{t("Đã sao chép vào bộ nhớ tạm.", "Copied to the clipboard.")}</span>
          ) : status === "manual" ? (
            <span className="text-text-primary">
              {t(
                "Trình duyệt chặn sao chép tự động. Lời nhắn đã được chọn sẵn: nhấn giữ hoặc Ctrl+C để sao chép.",
                "The browser blocked automatic copying. The message is selected for you: press and hold, or use Ctrl+C, to copy it.",
              )}
            </span>
          ) : null}
        </p>
      </div>
    </>
  );
}
