"use client";

import { isValidPinFormat } from "@shared/pin";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { PinField } from "./pin-field";
import { type ApiFailure, wipeCard } from "./portal-api";
import { useCooldown } from "./use-cooldown";
import { useMessages } from "./use-messages";

type WipeSectionProps = {
  cardId: string;
  revision: number;
  /** 204: content gone, every session ended, cookie cleared. */
  onWiped: () => void;
  onSessionFailure: (failure: ApiFailure) => void;
};

/**
 * Destructive wipe in its own section (docs/DESIGN_SYSTEM.md "Portal and checks"): closed by
 * default, opened deliberately, with focus moved into the confirmation and back to the opener on
 * cancel. Needs the current PIN and an explicit checkbox. Says plainly what goes and what stays.
 */
export function WipeSection({ cardId, revision, onWiped, onSessionFailure }: WipeSectionProps) {
  const t = useT();
  const { COPY, failureText, rateLimitText } = useMessages();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<{ pin?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [limited, setLimited] = useState(false);
  const cooldown = useCooldown(() => {
    setLimited(false);
    setFormError(null);
  });
  const openerRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (open) headingRef.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      openerRef.current?.focus();
    }
  }, [open]);

  function close() {
    setOpen(false);
    setPin("");
    setConfirmed(false);
    setErrors({});
    setFormError(null);
    restoreFocus.current = true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || cooldown.active) return;
    const next: { pin?: string; confirm?: string } = {};
    if (!isValidPinFormat(pin)) next.pin = COPY.invalidPin;
    if (!confirmed) next.confirm = t("Hãy đánh dấu xác nhận trước khi xóa.", "Tick the confirmation before erasing.");
    setErrors(next);
    setFormError(null);
    if (next.pin) return pinRef.current?.focus();
    if (next.confirm) return confirmRef.current?.focus();
    setPending(true);
    const result = await wipeCard(cardId, { revision, currentPin: pin });
    setPending(false);
    setPin("");
    if (result.ok) {
      onWiped();
      return;
    }
    const { failure } = result;
    if (failure.kind === "INVALID_CREDENTIALS") {
      setErrors({ pin: COPY.wrongCurrentPin });
      pinRef.current?.focus();
      return;
    }
    if (failure.kind === "SESSION_REQUIRED" || failure.kind === "NOT_FOUND" || failure.kind === "REVISION_CONFLICT") {
      onSessionFailure(failure);
      if (failure.kind === "REVISION_CONFLICT") setFormError(COPY.conflict);
      return;
    }
    if (failure.kind === "RATE_LIMITED") {
      cooldown.start(failure.retryAfter);
      setLimited(true);
    }
    setFormError(failureText(failure));
  }

  return (
    <section aria-labelledby={`${ids}-title`} className="rounded-[10px] border border-led-red/40 bg-bg-surface p-5 md:p-7" data-testid="wipe-section">
      <h2 id={`${ids}-title`} className="text-[20px] font-bold text-text-primary">
        {t("Xóa dữ liệu thẻ", "Erase card data")}
      </h2>
      <p className="mt-2 text-[15px]">
        {t(
          "Dùng khi trao thẻ cho người khác hoặc muốn bắt đầu lại. Thao tác này không hoàn tác được.",
          "For handing the card to someone else or starting again. This cannot be undone.",
        )}
      </p>
      {!open ? (
        <Button ref={openerRef} variant="secondary" className="mt-4 border-led-red/60 text-text-primary" onClick={() => setOpen(true)}>
          {t("Bắt đầu xóa dữ liệu…", "Start erasing data…")}
        </Button>
      ) : (
        <div className="mt-5 space-y-5">
          <h3 ref={headingRef} tabIndex={-1} className="text-[17px] font-semibold text-text-primary outline-none">
            {t("Xác nhận xóa dữ liệu thẻ", "Confirm erasing the data of card")} {cardId}
          </h3>
          <div className="grid gap-4 text-[15px] md:grid-cols-2">
            <div>
              <p className="font-semibold text-text-primary">{t("Sẽ bị xóa", "Erased")}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>{t("Địa chỉ chuyển hướng hoặc trang Bio của thẻ", "The card's redirect address or Bio page")}</li>
                <li>{t("Số điện thoại và lời nhắn báo mất, nếu có", "The lost-mode phone number and note, if any")}</li>
                <li>{t("Các lần đồng ý công khai đã ghi nhận", "The recorded consents to publish")}</li>
                <li>{t("Bộ đếm lượt mở", "The open counter")}</li>
                <li>{t("Mọi phiên đăng nhập, kể cả phiên này", "Every session, including this one")}</li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-text-primary">{t("Vẫn giữ nguyên", "Kept")}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>{t("ID thẻ và đường dẫn thẻ (sẽ mở trang thiết lập)", "The card ID and link (it will open the setup page)")}</li>
                <li>{t("PIN hiện tại", "The current PIN")}</li>
                <li>{t("Trạng thái tạm khóa, nếu thẻ đang bị khóa", "A suspension, if the card is suspended")}</li>
              </ul>
            </div>
          </div>
          <p className="text-[14px]">
            {t(
              "VagaLab không thể thu hồi những gì người khác đã mở, lưu, chụp màn hình hoặc sao chép trước khi xóa, cũng như dữ liệu trong các bản sao lưu.",
              "VagaLab cannot take back what others opened, saved, captured or copied before the erasure, or data held in backups.",
            )}
          </p>
          <form onSubmit={submit} noValidate className="space-y-5">
            {formError !== null ? (
              <p role="alert" data-testid="wipe-error" className="rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary">
                {limited && cooldown.active ? rateLimitText(cooldown.remaining) : formError}
              </p>
            ) : null}
            <PinField
              label={t("PIN hiện tại để xác nhận", "Current PIN to confirm")}
              name="wipePin"
              autoComplete="current-password"
              value={pin}
              onChange={setPin}
              error={errors.pin}
              disabled={pending}
              inputRef={pinRef}
            />
            <div>
              <div className="flex items-start gap-3">
                <input
                  ref={confirmRef}
                  id={`${ids}-confirm`}
                  type="checkbox"
                  checked={confirmed}
                  disabled={pending}
                  aria-invalid={errors.confirm ? true : undefined}
                  aria-describedby={errors.confirm ? `${ids}-confirm-error` : undefined}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  className="mt-1 size-5 shrink-0 accent-[var(--led-red)]"
                />
                <label htmlFor={`${ids}-confirm`} className="text-[15px] text-text-primary">
                  {t(
                    "Tôi hiểu dữ liệu trên sẽ bị xóa vĩnh viễn và thẻ trở về trạng thái chưa kích hoạt.",
                    "I understand that the data above is erased for good and the card returns to its unactivated state.",
                  )}
                </label>
              </div>
              {errors.confirm ? (
                <p id={`${ids}-confirm-error`} className="mt-2 text-[14px] text-text-danger">
                  {errors.confirm}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" className="bg-[#b91c1c] text-white hover:bg-[#991b1b]" disabled={pending || cooldown.active}>
                {pending ? t("Đang xóa…", "Erasing…") : t("Xóa dữ liệu thẻ", "Erase card data")}
              </Button>
              <Button variant="ghost" onClick={close} disabled={pending}>
                {t("Hủy", "Cancel")}
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
