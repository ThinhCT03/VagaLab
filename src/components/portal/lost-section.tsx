"use client";

import { checkText, LOST_NOTE_LIMITS } from "@shared/bio";
import type { OwnerCardDto } from "@shared/dto";
import { formatPhone, normalizePhone } from "@shared/phone";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConfirmBox } from "./confirm-box";
import { type ApiFailure, turnLostOff, turnLostOn } from "./portal-api";
import { TextField } from "./text-field";
import { useMessages } from "./use-messages";

type LostSectionProps = {
  card: OwnerCardDto;
  onRefresh: () => Promise<OwnerCardDto | null>;
  onSessionFailure: (failure: ApiFailure) => void;
};

/**
 * Lost mode for an activated card. Turning it on hides the content and publishes a phone number,
 * so the normalised number is shown and confirmed every time. Turning it off restores the content
 * and deletes the number and note.
 */
export function LostSection({ card, onRefresh, onSessionFailure }: LostSectionProps) {
  const t = useT();
  const { COPY, failureText, TEXT_PROBLEM } = useMessages();
  const ids = useId();
  const lost = card.status === "LOST";
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<"opener" | "title" | null>(null);

  useEffect(() => {
    if (open) {
      formRef.current?.querySelector<HTMLElement>("[data-field]")?.focus();
      return;
    }
    const target = restoreFocus.current;
    restoreFocus.current = null;
    if (target === "opener") openerRef.current?.focus();
    if (target === "title") titleRef.current?.focus();
  }, [open, lost]);

  const normalized = normalizePhone(phone);
  const noteCheck = note.trim() === "" ? null : checkText(note, LOST_NOTE_LIMITS);
  const noteError = noteCheck !== null && !noteCheck.ok ? TEXT_PROBLEM[noteCheck.problem] : undefined;

  function openForm() {
    setPhone(card.lostPhone === null ? "" : formatPhone(card.lostPhone));
    setNote(card.lostNote ?? "");
    setConfirmed(false);
    setAttempted(false);
    setMessage(null);
    setOpen(true);
  }

  /** Shows the server's state after a success; on a conflict the card is reloaded before a retry. */
  async function finish(result: Awaited<ReturnType<typeof turnLostOn>>, success: string) {
    const conflict = !result.ok && (result.failure.kind === "REVISION_CONFLICT" || result.failure.kind === "INVALID_STATE");
    if (result.ok || conflict) {
      restoreFocus.current = "title";
      setOpen(false);
      await onRefresh();
      setPending(false);
      setMessage(result.ok ? { tone: "ok", text: success } : { tone: "error", text: COPY.conflict });
      return;
    }
    setPending(false);
    const { failure } = result;
    if (failure.kind === "SESSION_REQUIRED" || failure.kind === "NOT_FOUND") return onSessionFailure(failure);
    const retryable = failure.kind === "NETWORK" || failure.kind === "UNAVAILABLE";
    setMessage({ tone: "error", text: retryable ? COPY.lostFailed : failureText(failure) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setAttempted(true);
    setMessage(null);
    if (normalized === null || noteError !== undefined || !confirmed) {
      window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setPending(true);
    const lostNote = noteCheck !== null && noteCheck.ok ? noteCheck.value : null;
    await finish(await turnLostOn(card.cardId, { revision: card.revision, lostPhone: normalized, lostNote }), COPY.lostOn);
  }

  async function turnOff() {
    if (pending) return;
    setMessage(null);
    setPending(true);
    await finish(await turnLostOff(card.cardId, card.revision), COPY.lostOff);
  }

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={cn("rounded-[10px] border bg-bg-surface p-5 md:p-7", lost ? "border-led-red/60" : "border-border-subtle")}
      data-testid="lost-section"
    >
      <h2 ref={titleRef} tabIndex={-1} id={`${ids}-title`} className="text-[20px] font-bold text-text-primary outline-none">
        {lost ? t("Thẻ đang được báo mất", "This card is reported lost") : t("Báo mất thẻ", "Report the card lost")}
      </h2>
      <p className="mt-2 text-[15px]">
        {lost
          ? t(
              "Nội dung thẻ đang được ẩn và vẫn được giữ nguyên. Người mở thẻ chỉ thấy thông tin dưới đây.",
              "The card's content is hidden and kept as it was. People who open the card see only the details below.",
            )
          : t(
              "Tạm ẩn nội dung thẻ. Người nhặt được chỉ thấy lời nhắn và nút gọi cho bạn; tắt đi là nội dung cũ hoạt động lại.",
              "Hides the card's content for now. A finder sees only your note and a button to call you; turn it off and the content is live again.",
            )}
      </p>

      {lost && !open ? (
        <dl className="mt-4 divide-y divide-border-subtle border-y border-border-subtle text-[15px]">
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
            <dt className="text-text-secondary">{t("Số điện thoại", "Phone number")}</dt>
            <dd className="font-mono text-text-primary" data-testid="lost-phone">
              {card.lostPhone === null ? "" : formatPhone(card.lostPhone)}
            </dd>
          </div>
          <div className="py-3">
            <dt className="text-text-secondary">{t("Lời nhắn", "Note")}</dt>
            <dd className="mt-1 [overflow-wrap:anywhere] text-text-primary" data-testid="lost-note">
              {card.lostNote ?? t("Không có", "None")}
            </dd>
          </div>
        </dl>
      ) : null}

      {message ? (
        <p
          role={message.tone === "ok" ? "status" : "alert"}
          data-testid={message.tone === "ok" ? "lost-ok" : "lost-error"}
          className={cn(
            "mt-4 rounded-md border px-3 py-2 text-[15px] text-text-primary",
            message.tone === "ok" ? "border-led-green/60 bg-led-green/10" : "border-led-red/60 bg-led-red/10",
          )}
        >
          {message.text}
        </p>
      ) : null}

      {card.suspended ? <p className="mt-4 text-[15px]">{COPY.suspendedSave}</p> : null}

      {!open ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {lost ? (
            <Button onClick={() => void turnOff()} disabled={pending || card.suspended}>
              {pending ? COPY.saving : t("Tắt báo mất", "Turn off lost mode")}
            </Button>
          ) : null}
          <Button ref={openerRef} variant="secondary" onClick={openForm} disabled={pending || card.suspended}>
            {lost ? t("Sửa thông tin liên hệ…", "Edit contact details…") : t("Bật báo mất…", "Turn on lost mode…")}
          </Button>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate className="mt-5 space-y-5">
          <TextField
            label={t("Số điện thoại để liên hệ", "Contact phone number")}
            name="lostPhone"
            type="tel"
            autoComplete="tel"
            hint={t("Ví dụ 0912 345 678 hoặc +84 912 345 678.", "For example 0912 345 678 or +84 912 345 678.")}
            value={phone}
            error={attempted && normalized === null ? COPY.invalidPhone : undefined}
            disabled={pending}
            onChange={setPhone}
          />
          <TextField
            label={t("Lời nhắn (không bắt buộc)", "Note (optional)")}
            name="lostNote"
            multiline
            max={LOST_NOTE_LIMITS.max}
            hint={t("Đừng ghi địa chỉ nhà hay thông tin nhạy cảm.", "Leave out your home address and anything sensitive.")}
            value={note}
            error={attempted ? noteError : undefined}
            disabled={pending}
            onChange={setNote}
          />
          <p
            className="rounded-md border border-border-subtle bg-bg-primary px-4 py-3 text-[15px]"
            aria-live="polite"
            data-testid="lost-preview"
          >
            {normalized === null
              ? t("Nhập số điện thoại để xem số sẽ được công khai.", "Enter a phone number to see what will be published.")
              : `${t("Số sẽ được công khai", "Number to be published")}: ${formatPhone(normalized)}`}
          </p>
          <ConfirmBox
            name="publishPhone"
            checked={confirmed}
            onChange={setConfirmed}
            disabled={pending}
            error={attempted && !confirmed ? COPY.lostConfirm : null}
          >
            {t(
              "Tôi đồng ý công khai số điện thoại và lời nhắn này cho bất kỳ ai mở đường dẫn thẻ trong lúc báo mất.",
              "I agree to show this phone number and note to anyone who opens the card link while it is reported lost.",
            )}
          </ConfirmBox>
          {lost ? null : (
            <p className="text-[14px]">
              {t(
                "Bản nháp nội dung thẻ chưa lưu ở phần trên sẽ bị bỏ khi bật báo mất.",
                "Any unsaved draft of the card's content above is discarded when lost mode is turned on.",
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" className="bg-[#b91c1c] text-white hover:bg-[#991b1b]" disabled={pending}>
              {pending ? COPY.saving : lost ? t("Cập nhật thông tin", "Update details") : t("Bật báo mất", "Turn on lost mode")}
            </Button>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                restoreFocus.current = "opener";
                setMessage(null);
                setOpen(false);
              }}
            >
              {t("Hủy", "Cancel")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
