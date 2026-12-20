"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { ART, PRESENTATION, toSvgMatrix } from "@/components/landing/pcb-card/geometry";
import { SILKSCREEN } from "@/components/landing/pcb-card/pcb-card-common";
import { BRAND_PREVIEW, brandDisplay, brandLength, clampBrandInput, type BrandDisplay } from "@/lib/brand-preview";

const MATRIX = toSvgMatrix(PRESENTATION);

/**
 * Live brand preview on the Signature card. `art` is the static card rendered on the server with
 * its branding slot empty; this island draws the visitor's text in the same coordinates. The name
 * stays in React state only: nothing is stored, sent or added to the inquiry message.
 */
export function BrandPreview({ art }: { art: ReactNode }) {
  const t = useT();
  const inputId = useId();
  const hintId = useId();
  const [raw, setRaw] = useState<string>(BRAND_PREVIEW.example);
  const display = brandDisplay(raw);
  const length = brandLength(raw);

  return (
    <div>
      <div data-testid="brand-stage" className="relative mx-auto aspect-[1000/780] w-full max-w-[640px] max-md:-my-[7%]">
        <div className="pointer-events-none absolute inset-0">{art}</div>
        <BrandOverlay display={display} />
        <p className="mono-label absolute top-[14%] right-[4%] border border-border-subtle bg-bg-primary/80 px-2 py-1 text-[10px] text-text-secondary">
          {t("Minh họa", "Illustration")}
        </p>
      </div>

      <div className="mx-auto mt-2 max-w-[640px] border-t border-border-subtle pt-5">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor={inputId} className="text-[14px] font-medium text-text-primary">
            {t("Tên thương hiệu", "Brand name")}
          </label>
          <span className="mono-label text-text-secondary" aria-hidden="true">
            {length}/{BRAND_PREVIEW.maxGraphemes}
          </span>
        </div>
        <div className="mt-2 flex gap-2">
          <input
            id={inputId}
            type="text"
            value={raw}
            onChange={(event) => setRaw(clampBrandInput(event.target.value))}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-describedby={hintId}
            data-testid="brand-input"
            className="h-11 min-w-0 flex-1 border border-border-subtle bg-bg-primary px-3 text-[16px] text-text-primary outline-accent-gold placeholder:text-text-secondary/70 focus-visible:outline-2 focus-visible:-outline-offset-2"
            placeholder={BRAND_PREVIEW.example}
          />
          <Button
            variant="secondary"
            onClick={() => setRaw(BRAND_PREVIEW.example)}
            disabled={raw === BRAND_PREVIEW.example}
            data-testid="brand-reset"
            aria-label={t("Đặt lại tên ví dụ", "Reset to the example name")}
          >
            <RotateCcw aria-hidden="true" />
            <span className="max-sm:hidden">{t("Đặt lại", "Reset")}</span>
          </Button>
        </div>
        <p id={hintId} className="mt-3 text-[13px] leading-[1.55] text-text-secondary">
          {t(
            `Tối đa ${BRAND_PREVIEW.maxGraphemes} ký tự, chỉ hiển thị trên trang này và không được gửi đi. Hình là minh họa ý tưởng; thiết kế sản xuất cần được duyệt kỹ thuật trước khi làm mẫu.`,
            `Up to ${BRAND_PREVIEW.maxGraphemes} characters, shown on this page only and never sent. The picture illustrates the idea; a production design needs engineering approval before samples are made.`,
          )}
          {display.isExample && raw.trim() === "" ? t(" Đang hiện tên ví dụ.", " Showing the example name.") : ""}
        </p>
      </div>
    </div>
  );
}

/** Monogram plate, wordmark and credit line, drawn with the card's own perspective matrix. */
function BrandOverlay({ display }: { display: BrandDisplay }) {
  const twoLines = display.lines.length > 1;
  const size = display.fontSize;
  const firstBaseline = twoLines ? 58 + size : 113;
  const baselines = twoLines ? [firstBaseline, firstBaseline + Math.round(size * 1.08)] : [113];
  const creditY = twoLines ? 182 : 152;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${ART.w} ${ART.h}`}
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      data-testid="brand-overlay"
    >
      <g transform={MATRIX}>
        <rect x={160} y={58} width={70} height={70} rx={14} fill="url(#vlc-enig-logo)" stroke="#060607" strokeWidth={1.5} />
        <text
          x={195}
          y={109}
          textAnchor="middle"
          fontSize={display.monogram.length > 1 ? 30 : 42}
          fontWeight={800}
          fill="#14120c"
          className="font-sans"
          data-testid="brand-monogram"
        >
          {display.monogram}
        </text>
        {display.lines.map((line, i) => (
          <FittedText key={`${i}-${line}`} x={254} y={baselines[i] ?? 113} size={size} width={display.widths[i] ?? 232}>
            {line}
          </FittedText>
        ))}
        <text x={257} y={creditY} fontSize={14} fontWeight={600} letterSpacing={1.4} fill={SILKSCREEN} opacity={0.9} className="font-sans">
          SIGNATURE · VAGALAB
        </text>
      </g>
    </svg>
  );
}

/**
 * A silkscreen line that never crosses its width: after layout, if the real glyphs are wider than
 * the estimate allowed, the line is compressed in place with SVG textLength.
 */
function FittedText({ x, y, size, width, children }: { x: number; y: number; size: number; width: number; children: string }) {
  const ref = useRef<SVGTextElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.removeAttribute("textLength");
    el.removeAttribute("lengthAdjust");
    const fit = () => {
      if (el.getComputedTextLength() > width) {
        el.setAttribute("textLength", String(width));
        el.setAttribute("lengthAdjust", "spacingAndGlyphs");
      }
    };
    fit();
    // Web fonts may finish loading after the first measurement.
    void document.fonts?.ready.then(fit);
  }, [children, size, width]);

  return (
    <text ref={ref} x={x} y={y} fontSize={size} fontWeight={700} letterSpacing={-0.4} fill={SILKSCREEN} className="font-sans" data-brand-line>
      {children}
    </text>
  );
}
