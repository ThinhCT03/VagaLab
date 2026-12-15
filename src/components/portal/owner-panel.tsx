"use client";

import type { OwnerCardDto, SessionDto } from "@shared/dto";
import { ExternalLink, LogOut } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { ChangePinForm } from "./change-pin-form";
import { DestinationEditor } from "./destination-editor";
import { COPY, STATUS_LABEL, expiryText } from "./messages";
import type { ApiFailure } from "./portal-api";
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

/**
 * The signed-in card (slice 5): status, public link, best-effort open count, direct redirect
 * setup and editing, PIN change, logout and a separate wipe section. Bio, VietQR and Lost mode
 * are named as planned only.
 */
export function OwnerPanel({ session, card, loggingOut, onLogout, onRefresh, onPinChanged, onWiped, onSessionFailure }: OwnerPanelProps) {
  const ids = useId();
  const publicPath = `/t/${card.cardId}`;
  const publicUrl = typeof window === "undefined" ? publicPath : `${window.location.origin}${publicPath}`;
  return (
    <div className="space-y-10" data-testid="owner-panel">
      <section aria-labelledby={`${ids}-card`} className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mono-label text-text-secondary">{COPY.signedInLabel}</p>
            <h2 id={`${ids}-card`} className="mt-2 font-mono text-[28px] font-semibold tracking-[0.18em] text-text-primary">
              <span className="sr-only">ID thẻ </span>
              <span data-testid="signed-in-card-id">{card.cardId}</span>
            </h2>
          </div>
          <Button variant="secondary" onClick={onLogout} disabled={loggingOut}>
            <LogOut aria-hidden="true" />
            {loggingOut ? COPY.loggingOut : COPY.logout}
          </Button>
        </div>
        <dl className="divide-y divide-border-subtle border-y border-border-subtle text-[15px]">
          <div className="flex justify-between gap-4 py-3">
            <dt className="mono-label self-center text-text-secondary">Trạng thái</dt>
            <dd className="text-right text-text-primary" data-testid="card-status">
              {STATUS_LABEL[card.status]}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
            <dt className="mono-label self-center text-text-secondary">Đường dẫn thẻ</dt>
            <dd className="min-w-0 text-right font-mono text-[14px] break-all text-text-primary" data-testid="public-url">
              {publicUrl}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="mono-label self-center text-text-secondary">Lượt mở</dt>
            <dd className="text-right text-text-primary">
              <span data-testid="tap-count">{card.tapCount.toLocaleString("vi-VN")}</span>
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="mono-label self-center text-text-secondary">Phiên</dt>
            <dd className="text-right text-text-primary">{expiryText(session.expiresAt)}</dd>
          </div>
        </dl>
        <p className="text-[14px]">
          Lượt mở là số lần đường dẫn thẻ được mở thành công, ước tính và không phân biệt NFC, mã QR hay đường dẫn được chia sẻ. Một người
          có thể mở nhiều lần; trình duyệt hoặc ứng dụng xem trước liên kết cũng có thể được tính.
        </p>
        {card.status === "ACTIVE" && !card.suspended ? (
          <a
            href={publicPath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 text-[15px] font-semibold text-accent-gold underline-offset-4 hover:underline"
            data-testid="try-card-link"
          >
            <ExternalLink aria-hidden="true" className="size-4" />
            Mở thử đường dẫn thẻ (thẻ mới)
          </a>
        ) : null}
        {card.suspended ? (
          <p role="status" data-testid="suspended-notice" className="rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary">
            {COPY.suspended}
          </p>
        ) : null}
        <p className="text-[14px]" data-testid="planned-features">
          {COPY.plannedFeatures}
        </p>
      </section>

      {card.mode === "BIO" || card.status === "LOST" ? (
        <p className="text-[15px]">Thẻ đang dùng chế độ chưa được hỗ trợ trên trang này. Liên hệ VagaLab trước khi thay đổi.</p>
      ) : (
        <DestinationEditor card={card} onRefresh={onRefresh} onSessionFailure={onSessionFailure} />
      )}

      <ChangePinForm cardId={card.cardId} revision={card.revision} onChanged={onPinChanged} onSessionFailure={onSessionFailure} />

      <WipeSection cardId={card.cardId} revision={card.revision} onWiped={onWiped} onSessionFailure={onSessionFailure} />
    </div>
  );
}
