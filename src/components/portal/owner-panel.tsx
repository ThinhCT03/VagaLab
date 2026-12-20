"use client";

import type { OwnerCardDto, SessionDto } from "@shared/dto";
import { ExternalLink, LogOut } from "lucide-react";
import { useId } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { PcbBanner } from "@/components/ui/pcb-banner";
import { cn } from "@/lib/utils";
import { ChangePinForm } from "./change-pin-form";
import { ContentEditor } from "./content-editor";
import { LostSection } from "./lost-section";
import type { ApiFailure } from "./portal-api";
import { useMessages } from "./use-messages";
import { WipeSection } from "./wipe-section";

type OwnerPanelProps = {
  session: SessionDto;
  card: OwnerCardDto;
  loggingOut: boolean;
  onLogout: () => void;
  onRefresh: () => Promise<OwnerCardDto | null>;
  onPinChanged: () => void;
  onWiped: () => void;
  onSessionFailure: (failure: ApiFailure) => void;
};

const STATUS_DOT = { UNCLAIMED: "bg-accent-gold", ACTIVE: "bg-led-green", LOST: "bg-led-red" } as const;

/**
 * The signed-in card: a header drawn like the card itself with its ID, status and link, a
 * best-effort open count, the redirect or Bio editor, then Lost mode, PIN change and a separate
 * wipe section. The Worker refuses content edits while LOST, so the editor is hidden then. VietQR
 * is only named as not available.
 */
export function OwnerPanel({ session, card, loggingOut, onLogout, onRefresh, onPinChanged, onWiped, onSessionFailure }: OwnerPanelProps) {
  const t = useT();
  const { COPY, STATUS_LABEL, expiryText, dateLocale } = useMessages();
  const ids = useId();
  const publicPath = `/t/${card.cardId}`;
  const publicUrl = typeof window === "undefined" ? publicPath : `${window.location.origin}${publicPath}`;
  return (
    <div className="space-y-5" data-testid="owner-panel">
      <section aria-labelledby={`${ids}-card`} className="overflow-hidden rounded-[10px] border border-border-subtle bg-bg-surface">
        <div className="theme-dark relative overflow-hidden bg-[#101114] px-5 py-6 md:px-7 md:py-8">
          <PcbBanner logo={false} cover className="absolute inset-y-0 right-0 hidden h-full w-[62%] [mask-image:linear-gradient(90deg,transparent,#000_55%)] md:block" />
          <div className="relative">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
              <span aria-hidden="true" className={cn("size-2 rounded-full", STATUS_DOT[card.status])} />
              <span className="sr-only">{t("Trạng thái", "Status")}: </span>
              <span data-testid="card-status">{STATUS_LABEL[card.status]}</span>
            </p>
            <h2 id={`${ids}-card`} className="mt-2 font-mono text-[34px] leading-tight font-semibold tracking-[0.14em] text-text-primary md:text-[42px]">
              <span className="sr-only">{t("ID thẻ", "Card ID")} </span>
              <span data-testid="signed-in-card-id">{card.cardId}</span>
            </h2>
            <p className="mt-1 font-mono text-[14px] break-all text-text-mono" data-testid="public-url">
              {publicUrl}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {card.status !== "UNCLAIMED" && !card.suspended ? (
                <a
                  href={publicPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                  data-testid="try-card-link"
                >
                  <ExternalLink aria-hidden="true" />
                  {t("Mở trang thẻ", "Open card page")}
                  <span className="sr-only"> {t("(thẻ mới)", "(new tab)")}</span>
                </a>
              ) : null}
              <Button variant="secondary" onClick={onLogout} disabled={loggingOut}>
                <LogOut aria-hidden="true" />
                {loggingOut ? COPY.loggingOut : COPY.logout}
              </Button>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 px-5 py-5 md:grid-cols-[auto_minmax(0,1fr)] md:px-7">
          <dl>
            <dt className="text-[14px]">{t("Lượt mở", "Opens")}</dt>
            <dd className="text-[28px] leading-tight font-bold text-text-primary tabular-nums" data-testid="tap-count">
              {card.tapCount.toLocaleString(dateLocale)}
            </dd>
          </dl>
          <div className="max-w-[80ch] space-y-1.5 text-[14px]">
            <p>
              {t(
                "Số lần đường dẫn thẻ được mở thành công, ước tính và không phân biệt NFC, mã QR hay đường dẫn được chia sẻ. Một người có thể mở nhiều lần; trình duyệt hoặc ứng dụng xem trước liên kết cũng có thể được tính.",
                "How often the card link opened successfully: an estimate that does not tell NFC, QR and shared links apart. One person may open it many times, and link previews in browsers or apps may count too.",
              )}
            </p>
            <p data-testid="planned-features">{COPY.plannedFeatures}</p>
            <p>{expiryText(session.expiresAt)}</p>
          </div>
        </div>
        {card.suspended ? (
          <p role="status" data-testid="suspended-notice" className="mx-5 mb-5 rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary md:mx-7">
            {COPY.suspended}
          </p>
        ) : null}
      </section>

      {card.status === "LOST" ? null : <ContentEditor card={card} onRefresh={onRefresh} onSessionFailure={onSessionFailure} />}

      {/* Wide screens: the PIN form in the right column, Lost mode and wipe stacked in the left one. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start">
        {card.status === "UNCLAIMED" ? null : <LostSection card={card} onRefresh={onRefresh} onSessionFailure={onSessionFailure} />}

        <ChangePinForm cardId={card.cardId} revision={card.revision} onChanged={onPinChanged} onSessionFailure={onSessionFailure} />

        <WipeSection cardId={card.cardId} revision={card.revision} onWiped={onWiped} onSessionFailure={onSessionFailure} />
      </div>
    </div>
  );
}
