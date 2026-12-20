"use client";

import { ArrowLeftRight, IdCard, QrCode, ShieldAlert, type LucideIcon } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import type { FeatureId, FeatureInfo } from "./demo-data";

const ICONS: Record<FeatureId, LucideIcon> = {
  profile: IdCard,
  redirect: ArrowLeftRight,
  vietqr: QrCode,
  lost: ShieldAlert,
};

type FeatureNavProps = {
  features: readonly FeatureInfo[];
  active: FeatureId;
  onSelect: (id: FeatureId) => void;
  tabId: (id: FeatureId) => string;
  panelId: string;
};

/**
 * One WAI-ARIA tablist with automatic activation and roving focus. Below 1024 px it is a compact
 * four-column segmented control (icon + short label); from 1024 px a hairline list with index and purpose.
 */
export function FeatureNav({ features, active, onSelect, tabId, panelId }: FeatureNavProps) {
  const t = useT();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = features.findIndex((f) => f.id === active);
    const last = features.length - 1;
    const next: Record<string, number> = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowDown: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      ArrowUp: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    const index = next[event.key];
    const target = index === undefined ? undefined : features[index];
    if (index === undefined || !target) return;
    event.preventDefault();
    onSelect(target.id);
    refs.current[index]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={t("Tính năng của thẻ", "Card features")}
      onKeyDown={onKeyDown}
      className="grid grid-cols-4 gap-1 rounded-[10px] border border-border-subtle bg-bg-primary p-1 lg:flex lg:flex-col lg:gap-0 lg:rounded-none lg:border-x-0 lg:border-b-0 lg:bg-transparent lg:p-0"
    >
      {features.map((feature, i) => {
        const selected = feature.id === active;
        const Icon = ICONS[feature.id];
        return (
          <button
            key={feature.id}
            ref={(node) => {
              refs.current[i] = node;
            }}
            type="button"
            role="tab"
            id={tabId(feature.id)}
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(feature.id)}
            data-testid={`feature-tab-${feature.id}`}
            className={cn(
              "group relative flex min-h-[62px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[7px] px-1 text-center transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-gold",
              "lg:min-h-[76px] lg:flex-row lg:items-center lg:justify-start lg:gap-5 lg:rounded-none lg:border-b lg:border-border-subtle lg:pr-2 lg:pl-5 lg:text-left",
              selected
                ? "bg-bg-surface-hover text-text-primary lg:bg-transparent"
                : "text-text-secondary hover:bg-bg-surface hover:text-text-primary lg:hover:bg-bg-surface/60",
            )}
          >
            {/* Desktop active rule: a 2 px gold trace on the left edge. */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-y-3 left-0 hidden w-[2px] bg-accent-gold transition-opacity duration-200 lg:block",
                selected ? "opacity-100" : "opacity-0",
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 left-full hidden h-px w-[clamp(24px,6vw,88px)] bg-accent-gold/45 transition-opacity duration-200 lg:block",
                selected ? "opacity-100" : "opacity-0",
              )}
            >
              <span className="absolute top-1/2 right-0 size-[7px] translate-x-1/2 -translate-y-1/2 rounded-full border border-accent-gold bg-bg-primary" />
            </span>
            <Icon aria-hidden="true" className={cn("size-[18px] lg:hidden", selected ? "text-accent-gold" : "text-current")} />
            <span className={cn("mono-label hidden w-6 lg:block", selected ? "text-accent-gold" : "text-text-secondary")}>
              {feature.index}
            </span>
            <span className="text-[11.5px] max-sm:w-min leading-[1.2] font-semibold [word-spacing:normal] min-[400px]:text-[12px] lg:hidden">
              {feature.short}
            </span>
            <span className="hidden min-w-0 flex-1 lg:block">
              <span className="block text-[17px] leading-snug font-semibold">{feature.label}</span>
              <span className="block text-[14px] leading-snug text-text-secondary">{feature.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
