"use client";

import { useId, useState } from "react";
import { ComposerFrame } from "@/components/inquiry/composer-frame";
import { CopyMessage } from "@/components/inquiry/copy-message";
import { useCampaignCode } from "@/components/inquiry/use-campaign-code";
import {
  B2B_BRANDING,
  B2B_FORMATS,
  B2B_TIMEFRAMES,
  B2B_USE_CASES,
  buildB2bInquiryMessage,
  validateB2bQuantity,
  type B2bBrandingId,
  type B2bFormatId,
  type B2bTimeframeId,
  type B2bUseCaseId,
} from "@/lib/b2b-inquiry";
import { INQUIRY_PRODUCTS } from "@/lib/public-config";
import { cn } from "@/lib/utils";

const fieldLabel = "text-[14px] font-medium text-text-primary";
const control =
  "h-11 w-full border border-border-subtle bg-bg-primary px-3 text-[16px] text-text-primary outline-accent-gold focus-visible:outline-2 focus-visible:-outline-offset-2";

/**
 * Business inquiry composer. Fixed choices plus an estimated quantity; the brand name typed in the
 * card preview is deliberately not part of the message. Nothing is stored, sent or submitted.
 */
export function B2bComposer() {
  const ids = useId();
  const code = useCampaignCode();
  const [useCase, setUseCase] = useState<B2bUseCaseId | "">("");
  const [quantityRaw, setQuantityRaw] = useState("50");
  const [format, setFormat] = useState<B2bFormatId>("branded");
  const [branding, setBranding] = useState<readonly B2bBrandingId[]>(["logo"]);
  const [timeframe, setTimeframe] = useState<B2bTimeframeId>("unsure");
  const [acrylic, setAcrylic] = useState(false);

  const quantity = validateB2bQuantity(quantityRaw);
  const message = quantity.ok
    ? buildB2bInquiryMessage({ useCase: useCase || null, quantity: quantity.value, format, branding, timeframe, acrylic, code })
    : null;

  const toggleBranding = (id: B2bBrandingId, on: boolean) =>
    setBranding((current) => (on ? [...current, id] : current.filter((b) => b !== id)));

  const quantityId = `${ids}-quantity`;
  const errorId = `${ids}-quantity-error`;

  return (
    <ComposerFrame title="Soạn yêu cầu báo giá" meta={`${INQUIRY_PRODUCTS[0].sku} · B2B`}>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-use`} className={fieldLabel}>
            Mục đích <span className="font-normal text-text-secondary">(tùy chọn)</span>
          </label>
          <select
            id={`${ids}-use`}
            value={useCase}
            onChange={(event) => setUseCase(event.target.value as B2bUseCaseId | "")}
            className={cn(control, "mt-2")}
          >
            <option value="">Chưa chọn</option>
            {B2B_USE_CASES.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={quantityId} className={fieldLabel}>
            Số lượng dự kiến
          </label>
          <div className="mt-2 flex items-stretch">
            <input
              id={quantityId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              value={quantityRaw}
              onChange={(event) => setQuantityRaw(event.target.value)}
              aria-invalid={!quantity.ok}
              aria-describedby={quantity.ok ? `${ids}-quantity-hint` : errorId}
              className={cn(control, "min-w-0 flex-1 font-mono", !quantity.ok && "border-led-red/70")}
            />
            <span className="grid place-items-center border-y border-r border-border-subtle px-3 text-[14px] text-text-secondary">
              thẻ
            </span>
          </div>
          {quantity.ok ? (
            <p id={`${ids}-quantity-hint`} className="mt-2 text-[13px] text-text-secondary">
              Con số ước tính để trao đổi, không phải số lượng tối thiểu.
            </p>
          ) : (
            <p id={errorId} data-quantity-error className="mt-2 text-[14px] text-led-red">
              {quantity.error}
            </p>
          )}
        </div>
      </div>

      <fieldset>
        <legend className={fieldLabel}>Định dạng</legend>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          {B2B_FORMATS.map((o) => (
            <label
              key={o.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 border border-border-subtle px-3 py-2 text-[15px] text-text-primary transition-colors has-checked:border-accent-gold has-checked:bg-accent-gold-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-gold"
            >
              <input
                type="radio"
                name={`${ids}-format`}
                value={o.id}
                checked={format === o.id}
                onChange={() => setFormat(o.id)}
                className="size-4 shrink-0 accent-accent-gold"
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={fieldLabel}>Nhận diện mong muốn</legend>
        <div className="mt-2 grid gap-x-6 sm:grid-cols-2">
          {B2B_BRANDING.map((o) => (
            <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-text-primary">
              <input
                type="checkbox"
                checked={branding.includes(o.id)}
                onChange={(event) => toggleBranding(o.id, event.target.checked)}
                className="size-5 shrink-0 accent-accent-gold"
              />
              {o.label}
            </label>
          ))}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-text-primary">
            <input
              type="checkbox"
              checked={acrylic}
              onChange={(event) => setAcrylic(event.target.checked)}
              className="size-5 shrink-0 accent-accent-gold"
            />
            Quan tâm bộ mica bảo vệ
          </label>
        </div>
      </fieldset>

      <div>
        <label htmlFor={`${ids}-time`} className={fieldLabel}>
          Thời gian mong muốn
        </label>
        <select
          id={`${ids}-time`}
          value={timeframe}
          onChange={(event) => setTimeframe(event.target.value as B2bTimeframeId)}
          className={cn(control, "mt-2 sm:max-w-xs")}
        >
          {B2B_TIMEFRAMES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="mt-2 text-[13px] text-text-secondary">Đây là mong muốn của bên bạn; VagaLab chưa cam kết thời gian sản xuất.</p>
      </div>

      <CopyMessage message={message} placeholder="Sửa số lượng để xem lời nhắn." rows={8} />
    </ComposerFrame>
  );
}
