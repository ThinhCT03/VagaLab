"use client";

import { isValidPinFormat } from "@shared/pin";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { COPY, failureText, rateLimitText } from "./messages";
import { PinField } from "./pin-field";
import { type ApiFailure, wipeCard } from "./portal-api";
import { useCooldown } from "./use-cooldown";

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
    if (!confirmed) next.confirm = "Hãy đánh dấu xác nhận trước khi xóa.";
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
    <section aria-labelledby={`${ids}-title`} className="rounded-md border border-led-red/40 p-4 md:p-5" data-testid="wipe-section">
      <h2 id={`${ids}-title`} className="text-[20px] font-bold text-text-primary">
        Xóa dữ liệu thẻ
      </h2>
      <p className="mt-2 text-[15px]">Dùng khi trao thẻ cho người khác hoặc muốn bắt đầu lại. Thao tác này không hoàn tác được.</p>
      {!open ? (
        <Button ref={openerRef} variant="secondary" className="mt-4 border-led-red/60 text-text-primary" onClick={() => setOpen(true)}>
          Bắt đầu xóa dữ liệu…
        </Button>
      ) : (
        <div className="mt-5 space-y-5">
          <h3 ref={headingRef} tabIndex={-1} className="text-[17px] font-semibold text-text-primary outline-none">
            Xác nhận xóa dữ liệu thẻ {cardId}
          </h3>
          <div className="grid gap-4 text-[15px] md:grid-cols-2">
            <div>
              <p className="font-semibold text-text-primary">Sẽ bị xóa</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>Địa chỉ chuyển hướng và mọi nội dung công khai của thẻ</li>
                <li>Thông tin báo mất, nếu có</li>
                <li>Các lần đồng ý công khai đã ghi nhận</li>
                <li>Bộ đếm lượt mở</li>
                <li>Mọi phiên đăng nhập, kể cả phiên này</li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-text-primary">Vẫn giữ nguyên</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>ID thẻ và đường dẫn thẻ (sẽ mở trang thiết lập)</li>
                <li>PIN hiện tại</li>
                <li>Trạng thái tạm khóa, nếu thẻ đang bị khóa</li>
              </ul>
            </div>
          </div>
          <p className="text-[14px]">
            VagaLab không thể thu hồi những gì người khác đã mở, lưu, chụp màn hình hoặc sao chép trước khi xóa, cũng như dữ liệu trong
            các bản sao lưu.
          </p>
          <form onSubmit={submit} noValidate className="space-y-5">
            {formError !== null ? (
              <p role="alert" data-testid="wipe-error" className="rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary">
                {limited && cooldown.active ? rateLimitText(cooldown.remaining) : formError}
              </p>
            ) : null}
            <PinField
              label="PIN hiện tại để xác nhận"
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
                  Tôi hiểu dữ liệu trên sẽ bị xóa vĩnh viễn và thẻ trở về trạng thái chưa kích hoạt.
                </label>
              </div>
              {errors.confirm ? (
                <p id={`${ids}-confirm-error`} className="mt-2 text-[14px] text-led-red">
                  {errors.confirm}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" className="bg-[#b91c1c] text-white hover:bg-[#991b1b]" disabled={pending || cooldown.active}>
                {pending ? "Đang xóa…" : "Xóa dữ liệu thẻ"}
              </Button>
              <Button variant="ghost" onClick={close} disabled={pending}>
                Hủy
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
