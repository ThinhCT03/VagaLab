"use client";

import { Check, Copy, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { buildInquiryMessage, readCampaignCode, validateQuantity, type InquiryIntent } from "@/lib/inquiry";
import { INQUIRY_LIMITS, type InquiryProduct } from "@/lib/public-config";
import { cn } from "@/lib/utils";

type CopyStatus = "idle" | "copied" | "manual";

type InquiryComposerProps = {
  products: readonly [InquiryProduct, ...InquiryProduct[]];
  intent: InquiryIntent;
};

const COPIED_RESET_MS = 4000;

/* The page URL never changes while the composer is mounted, so there is nothing to subscribe to. */
const noSubscription = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => "";

/**
 * Builds the copyable inquiry message from fixed choices only and copies it with the real
 * Clipboard API. Nothing is stored, sent or submitted; the visitor sends the message themselves.
 */
export function InquiryComposer({ products, intent }: InquiryComposerProps) {
  const ids = useId();
  const [sku, setSku] = useState(products[0].sku);
  const [quantityRaw, setQuantityRaw] = useState(String(INQUIRY_LIMITS.minQuantity));
  const [acrylic, setAcrylic] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const code = readCampaignCode(useSyncExternalStore(noSubscription, readSearch, serverSearch));

  const product = products.find((p) => p.sku === sku) ?? products[0];
  const quantity = validateQuantity(quantityRaw);
  const message = quantity.ok ? buildInquiryMessage({ product, quantity: quantity.value, acrylic, intent, code }) : null;

  useEffect(() => {
    if (copyStatus !== "copied") return;
    const timer = window.setTimeout(() => setCopyStatus("idle"), COPIED_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  function changeQuantity(next: string) {
    setQuantityRaw(next);
    setCopyStatus("idle");
  }

  function step(delta: 1 | -1) {
    const base = quantity.ok ? quantity.value : delta > 0 ? INQUIRY_LIMITS.minQuantity - 1 : INQUIRY_LIMITS.minQuantity + 1;
    const next = Math.min(INQUIRY_LIMITS.maxQuantity, Math.max(INQUIRY_LIMITS.minQuantity, base + delta));
    changeQuantity(String(next));
  }

  async function copyMessage() {
    if (!message) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(message);
      setCopyStatus("copied");
    } catch {
      // Permission denied, insecure context or an in-app browser: select the text for manual copy.
      setCopyStatus("manual");
      messageRef.current?.focus();
      messageRef.current?.select();
    }
  }

  const quantityId = `${ids}-quantity`;
  const errorId = `${ids}-quantity-error`;
  const atMin = quantity.ok && quantity.value <= INQUIRY_LIMITS.minQuantity;
  const atMax = quantity.ok && quantity.value >= INQUIRY_LIMITS.maxQuantity;

  return (
    <div data-inquiry-composer className="border border-border-subtle bg-bg-surface">
      <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
        <p className="mono-label text-text-secondary">Soạn lời nhắn</p>
        <p className="mono-label text-text-secondary">{product.sku}</p>
      </div>

      <div className="space-y-6 p-5 md:p-6">
        {products.length > 1 ? (
          <fieldset>
            <legend className="text-[14px] font-medium text-text-primary">Sản phẩm</legend>
            <div className="mt-2 grid gap-2">
              {products.map((option) => (
                <label
                  key={option.sku}
                  className="flex min-h-11 cursor-pointer items-center gap-3 border border-border-subtle px-3 has-checked:border-accent-gold"
                >
                  <input
                    type="radio"
                    name={`${ids}-product`}
                    value={option.sku}
                    checked={option.sku === sku}
                    onChange={() => {
                      setSku(option.sku);
                      setCopyStatus("idle");
                    }}
                    className="size-4 accent-accent-gold"
                  />
                  <span className="text-[15px] text-text-primary">{option.name}</span>
                  <span className="mono-label ml-auto text-text-secondary">{option.note}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div>
            <p className="text-[14px] font-medium text-text-primary">Sản phẩm</p>
            <p className="mt-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-accent-gold pl-3">
              <span className="text-[16px] font-semibold text-text-primary">{product.name}</span>
              <span className="mono-label text-text-secondary">{product.note}</span>
            </p>
          </div>
        )}

        <div>
          <label htmlFor={quantityId} className="text-[14px] font-medium text-text-primary">
            Số lượng thẻ
          </label>
          <div className="mt-2 flex items-stretch">
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={atMin}
              aria-label="Giảm số lượng"
              aria-controls={quantityId}
              className="grid size-11 place-items-center border border-border-subtle text-text-primary transition-colors outline-accent-gold hover:bg-bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 disabled:text-text-secondary/50 disabled:hover:bg-transparent"
            >
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <input
              id={quantityId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              value={quantityRaw}
              onChange={(event) => changeQuantity(event.target.value)}
              aria-invalid={!quantity.ok}
              aria-describedby={quantity.ok ? undefined : errorId}
              className={cn(
                "h-11 w-16 border-y border-border-subtle bg-bg-primary text-center font-mono text-[16px] text-text-primary outline-accent-gold focus-visible:outline-2 focus-visible:-outline-offset-2",
                !quantity.ok && "border-led-red/70",
              )}
            />
            <button
              type="button"
              onClick={() => step(1)}
              disabled={atMax}
              aria-label="Tăng số lượng"
              aria-controls={quantityId}
              className="grid size-11 place-items-center border border-border-subtle text-text-primary transition-colors outline-accent-gold hover:bg-bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 disabled:text-text-secondary/50 disabled:hover:bg-transparent"
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
            <span className="mono-label ml-3 self-center text-text-secondary">
              {INQUIRY_LIMITS.minQuantity}–{INQUIRY_LIMITS.maxQuantity}
            </span>
          </div>
          {quantity.ok ? null : (
            <>
              <p id={errorId} data-quantity-error className="mt-2 text-[14px] text-led-red">
                {quantity.error}
              </p>
              {quantity.bulk ? (
                <Link
                  href="/b2b"
                  className="inline-flex min-h-11 items-center text-[14px] text-accent-gold underline underline-offset-4"
                >
                  Xem trang Doanh nghiệp
                </Link>
              ) : null}
            </>
          )}
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={acrylic}
            onChange={(event) => {
              setAcrylic(event.target.checked);
              setCopyStatus("idle");
            }}
            className="size-5 shrink-0 accent-accent-gold"
          />
          <span className="text-[15px] text-text-primary">
            Quan tâm bộ mica bảo vệ <span className="text-text-secondary">(phụ kiện tùy chọn)</span>
          </span>
        </label>

        <div>
          <label htmlFor={`${ids}-message`} className="text-[14px] font-medium text-text-primary">
            Lời nhắn
          </label>
          <textarea
            id={`${ids}-message`}
            ref={messageRef}
            readOnly
            data-inquiry-message
            rows={5}
            value={message ?? "Sửa số lượng để xem lời nhắn."}
            className="mt-2 block w-full resize-none border border-border-subtle bg-bg-primary px-4 py-3 text-[15px] lg:px-3.5 lg:text-[14px] xl:px-4 xl:text-[15px] leading-[1.6] text-text-primary outline-accent-gold focus-visible:outline-2 focus-visible:-outline-offset-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button onClick={copyMessage} disabled={!message} size="lg" className="max-sm:w-full">
            {copyStatus === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copyStatus === "copied" ? "Đã sao chép" : "Sao chép lời nhắn"}
          </Button>
          <p role="status" aria-live="polite" data-copy-status={copyStatus} className="min-h-5 text-[14px]">
            {copyStatus === "copied" ? (
              <span className="text-led-green">Đã sao chép vào bộ nhớ tạm.</span>
            ) : copyStatus === "manual" ? (
              <span className="text-text-primary">
                Trình duyệt chặn sao chép tự động. Lời nhắn đã được chọn sẵn: nhấn giữ hoặc Ctrl+C để sao chép.
              </span>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}
