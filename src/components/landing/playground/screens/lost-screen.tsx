import { Phone } from "lucide-react";
import { useT } from "@/components/i18n/locale-provider";
import { BrowserBar } from "../phone-frame";

type LostScreenProps = {
  cardHost: string;
  cardPath: string;
  note: string;
  phoneMasked: string;
};

/**
 * Recovery-only page shown while a card is LOST (docs/SPEC.md): note and a call action, nothing from
 * the hidden profile, no QR, no location. Red marks the state; the text says it too.
 */
export function LostScreen({ cardHost, cardPath, note, phoneMasked }: LostScreenProps) {
  const t = useT();
  return (
    <div className="flex h-full flex-col" data-testid="lost-screen">
      <BrowserBar host={cardHost} path={cardPath} />
      <div className="h-px bg-led-red/70" aria-hidden="true" />
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-6">
        <p className="mono-label flex items-center gap-2 text-[10px] text-[#f87171]">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-led-red" />
          {t("Thẻ đang được báo mất", "Card reported lost")}
        </p>
        <p className="mt-3 text-[20px] leading-[1.25] font-bold text-text-primary">{t("Cảm ơn bạn đã nhặt được thẻ này.", "Thank you for finding this card.")}</p>
        <p className="mt-3 text-[12.5px] leading-[1.55] text-text-secondary">{note}</p>

        <div className="mt-6 border-y border-white/[0.06] py-3">
          <p className="mono-label text-[9.5px] text-text-secondary">{t("Số điện thoại chủ thẻ", "Owner's phone number")}</p>
          <p className="mt-1 font-mono text-[16px] tracking-[0.04em] text-text-primary">{phoneMasked}</p>
        </div>

        <span className="mt-5 flex h-[44px] items-center justify-center gap-2 rounded-[11px] bg-[#c42b2b] text-[14px] font-semibold text-white">
          <Phone aria-hidden="true" className="size-4" />
          {t("Gọi cho chủ thẻ", "Call the owner")}
        </span>
        <p className="mt-3 text-center text-[10.5px] leading-snug text-text-secondary">
          {t("Hồ sơ đang được ẩn. Trang này không hiển thị vị trí hay thông tin khác.", "The profile is hidden. This page shows no location or other details.")}
        </p>
      </div>
    </div>
  );
}
