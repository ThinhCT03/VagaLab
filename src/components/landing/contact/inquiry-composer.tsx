"use client";

import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { ComposerFrame } from "@/components/inquiry/composer-frame";
import { CopyMessage } from "@/components/inquiry/copy-message";
import { useCampaignCode } from "@/components/inquiry/use-campaign-code";
import { buildInquiryMessage, validateQuantity, type InquiryIntent } from "@/lib/inquiry";
import { localizedPath } from "@/lib/i18n";
import { INQUIRY_LIMITS, type InquiryProduct } from "@/lib/public-config";
import { cn } from "@/lib/utils";

type InquiryComposerProps = {
  products: readonly [InquiryProduct, ...InquiryProduct[]];
  intent: InquiryIntent;
};

/**
 * Builds the copyable inquiry message from fixed choices only and copies it with the real
 * Clipboard API. Nothing is stored, sent or submitted; the visitor sends the message themselves.
 */
export function InquiryComposer({ products, intent }: InquiryComposerProps) {
  const t = useT();
  const locale = useLocale();
  const ids = useId();
  const [sku, setSku] = useState(products[0].sku);
  const [quantityRaw, setQuantityRaw] = useState(String(INQUIRY_LIMITS.minQuantity));
  const [acrylic, setAcrylic] = useState(false);
  const code = useCampaignCode();

  const product = products.find((p) => p.sku === sku) ?? products[0];
  const quantity = validateQuantity(quantityRaw, locale);
  const message = quantity.ok ? buildInquiryMessage({ product, quantity: quantity.value, acrylic, intent, code, locale }) : null;

  function step(delta: 1 | -1) {
    const base = quantity.ok ? quantity.value : delta > 0 ? INQUIRY_LIMITS.minQuantity - 1 : INQUIRY_LIMITS.minQuantity + 1;
    const next = Math.min(INQUIRY_LIMITS.maxQuantity, Math.max(INQUIRY_LIMITS.minQuantity, base + delta));
    setQuantityRaw(String(next));
  }

  const quantityId = `${ids}-quantity`;
  const errorId = `${ids}-quantity-error`;
  const atMin = quantity.ok && quantity.value <= INQUIRY_LIMITS.minQuantity;
  const atMax = quantity.ok && quantity.value >= INQUIRY_LIMITS.maxQuantity;

  return (
    <ComposerFrame title={t("Soạn lời nhắn", "Write a message")} meta={product.sku}>
        {products.length > 1 ? (
          <fieldset>
            <legend className="text-[14px] font-medium text-text-primary">{t("Sản phẩm", "Product")}</legend>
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
                    onChange={() => setSku(option.sku)}
                    className="size-4 accent-accent-gold"
                  />
                  <span className="text-[15px] text-text-primary">{option.name}</span>
                  <span className="mono-label ml-auto text-text-secondary">{t(option.note, option.noteEn)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div>
            <p className="text-[14px] font-medium text-text-primary">{t("Sản phẩm", "Product")}</p>
            <p className="mt-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-accent-gold pl-3">
              <span className="text-[16px] font-semibold text-text-primary">{product.name}</span>
              <span className="mono-label text-text-secondary">{t(product.note, product.noteEn)}</span>
            </p>
          </div>
        )}

        <div>
          <label htmlFor={quantityId} className="text-[14px] font-medium text-text-primary">
            {t("Số lượng thẻ", "Number of cards")}
          </label>
          <div className="mt-2 flex items-stretch">
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={atMin}
              aria-label={t("Giảm số lượng", "Decrease quantity")}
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
              onChange={(event) => setQuantityRaw(event.target.value)}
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
              aria-label={t("Tăng số lượng", "Increase quantity")}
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
                  href={localizedPath("/b2b", locale)}
                  className="inline-flex min-h-11 items-center text-[14px] text-accent-gold underline underline-offset-4"
                >
                  {t("Xem trang Doanh nghiệp", "See the Business page")}
                </Link>
              ) : null}
            </>
          )}
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={acrylic}
            onChange={(event) => setAcrylic(event.target.checked)}
            className="size-5 shrink-0 accent-accent-gold"
          />
          <span className="text-[15px] text-text-primary">
            {t("Quan tâm bộ mica bảo vệ", "Interested in the acrylic protection set")}{" "}
            <span className="text-text-secondary">{t("(phụ kiện tùy chọn)", "(optional accessory)")}</span>
          </span>
        </label>

        <CopyMessage message={message} placeholder={t("Sửa số lượng để xem lời nhắn.", "Correct the quantity to see the message.")} />
    </ComposerFrame>
  );
}
