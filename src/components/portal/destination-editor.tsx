"use client";

import type { OwnerCardDto } from "@shared/dto";
import { CURRENT_CONSENT_VERSION, checkDestinationUrl } from "@shared/destination-url";
import { type FormEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { COPY, DESTINATION_PROBLEM, failureText } from "./messages";
import { type ApiFailure, saveRedirect } from "./portal-api";

type DestinationEditorProps = {
  card: OwnerCardDto;
  /** Re-reads the card after a save or on a deliberate reload; null if that read failed. */
  onRefresh: () => Promise<OwnerCardDto | null>;
  onSessionFailure: (failure: ApiFailure) => void;
};

type Base = { revision: number; targetUrl: string | null };

/**
 * Direct redirect setup and editing (slice 5). The draft lives in memory only and survives a
 * failed save. A save always uses the revision the draft was started from: if the card changed
 * elsewhere meanwhile, the Worker answers 409 and the owner reloads deliberately, so another
 * session's change is never overwritten. The preview uses the same URL policy as the Worker.
 */
export function DestinationEditor({ card, onRefresh, onSessionFailure }: DestinationEditorProps) {
  const ids = useId();
  const [base, setBase] = useState<Base>({ revision: card.revision, targetUrl: card.targetUrl });
  const [draft, setDraft] = useState(card.targetUrl ?? "");
  const [consent, setConsent] = useState(false);
  // Errors appear after the first save attempt, never on blur: an error inserted on blur shifts the
  // Save button away from a pointer that is pressing it, and the click is lost.
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [serverUrlError, setServerUrlError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);

  const ownHost = typeof window === "undefined" ? [] : [window.location.hostname];
  const check = checkDestinationUrl(draft.trim(), ownHost);
  const urlError = (touched || serverUrlError) && !check.ok ? DESTINATION_PROBLEM[check.problem] : serverUrlError ? DESTINATION_PROBLEM.MALFORMED : null;
  const unchanged = check.ok && check.url === base.targetUrl;
  const outdated = card.revision !== base.revision && !conflict;
  const first = card.status === "UNCLAIMED";
  const blocked = card.suspended;

  function adopt(next: OwnerCardDto) {
    setBase({ revision: next.revision, targetUrl: next.targetUrl });
    setDraft(next.targetUrl ?? "");
    setConsent(false);
    setTouched(false);
    setConflict(false);
    setServerUrlError(false);
  }

  async function reload() {
    setMessage(null);
    const next = await onRefresh();
    if (next) adopt(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || blocked) return;
    setTouched(true);
    setMessage(null);
    setServerUrlError(false);
    if (!check.ok) return inputRef.current?.focus();
    if (!consent) {
      setConsentError(true);
      return consentRef.current?.focus();
    }
    setConsentError(false);
    setPending(true);
    const result = await saveRedirect(card.cardId, {
      revision: base.revision,
      targetUrl: check.url,
      consentAccepted: true,
      consentVersion: CURRENT_CONSENT_VERSION,
    });
    if (result.ok) {
      // Read after success: show what the server stored, never the local draft.
      const next = await onRefresh();
      setPending(false);
      if (next) adopt(next);
      setMessage({ tone: "ok", text: COPY.saved });
      return;
    }
    setPending(false);
    const { failure } = result;
    if (failure.kind === "SESSION_REQUIRED" || failure.kind === "NOT_FOUND") return onSessionFailure(failure);
    if (failure.kind === "REVISION_CONFLICT" || failure.kind === "INVALID_STATE") {
      setConflict(true);
      return;
    }
    if (failure.kind === "INVALID_FIELD" && failure.field === "targetUrl") {
      setServerUrlError(true);
      return inputRef.current?.focus();
    }
    if (failure.kind === "CONSENT_REQUIRED") {
      setConsentError(true);
      return consentRef.current?.focus();
    }
    setMessage({
      tone: "error",
      text: failure.kind === "NETWORK" || failure.kind === "UNAVAILABLE" ? COPY.saveFailed : failureText(failure),
    });
  }

  return (
    <section aria-labelledby={`${ids}-title`} className="space-y-5" data-testid="destination-editor">
      <div>
        <h2 id={`${ids}-title`} className="text-[20px] font-bold text-text-primary">
          {first ? "Thiết lập lần đầu: chuyển hướng trực tiếp" : "Đường dẫn chuyển hướng"}
        </h2>
        <p className="mt-2 text-[15px]">
          {first
            ? "Chọn trang web mà thẻ sẽ mở. Thẻ chỉ được kích hoạt sau khi bạn đồng ý công khai và lưu thành công."
            : "Khi ai đó chạm thẻ hoặc quét mã QR, trình duyệt của họ sẽ mở địa chỉ này. Đổi địa chỉ không cần ghi lại thẻ."}
        </p>
      </div>

      {blocked ? (
        <p className="rounded-md border border-border-subtle bg-bg-primary px-3 py-2 text-[15px]">{COPY.suspendedSave}</p>
      ) : null}

      {conflict ? (
        <div role="alert" data-testid="save-conflict" className="space-y-3 rounded-md border border-accent-gold/60 bg-accent-gold-muted px-4 py-3">
          <p className="text-[15px] text-text-primary">{COPY.saveConflict}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            {COPY.reloadCard}
          </Button>
        </div>
      ) : outdated ? (
        <div className="space-y-3 rounded-md border border-border-subtle bg-bg-primary px-4 py-3" data-testid="card-outdated">
          <p className="text-[15px] text-text-primary">{COPY.outdated}</p>
          <Button variant="secondary" onClick={() => void reload()}>
            {COPY.reloadCard}
          </Button>
        </div>
      ) : null}

      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <label htmlFor={`${ids}-url`} className="block text-[15px] font-semibold text-text-primary">
            Địa chỉ đích
          </label>
          <p id={`${ids}-url-hint`} className="mt-1 text-[14px]">
            Địa chỉ đầy đủ bắt đầu bằng https://, ví dụ trang hồ sơ hoặc trang web của bạn.
          </p>
          <input
            ref={inputRef}
            id={`${ids}-url`}
            name="targetUrl"
            type="url"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://"
            value={draft}
            disabled={pending || blocked}
            aria-invalid={urlError ? true : undefined}
            aria-describedby={[`${ids}-url-hint`, urlError ? `${ids}-url-error` : null].filter(Boolean).join(" ")}
            onChange={(event) => {
              setDraft(event.target.value);
              setServerUrlError(false);
              setMessage(null);
            }}
            className={cn(
              "mt-2 h-12 w-full rounded-md border bg-bg-primary px-3 font-mono text-[15px] text-text-primary",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:opacity-60",
              urlError ? "border-led-red" : "border-border-subtle",
            )}
          />
          {urlError ? (
            <p id={`${ids}-url-error`} className="mt-2 text-[14px] text-led-red">
              {urlError}
            </p>
          ) : null}
        </div>

        <div className="rounded-md border border-border-subtle bg-bg-primary px-4 py-3" aria-live="polite" data-testid="destination-preview">
          <p className="mono-label text-text-secondary">Xem trước</p>
          {check.ok ? (
            <>
              <p className="mt-2 text-[15px]">
                Người mở thẻ sẽ được chuyển tới <span className="font-mono font-semibold text-text-primary" data-testid="preview-host">{check.host}</span>
              </p>
              <p className="mt-1 font-mono text-[13px] break-all text-text-mono" data-testid="preview-url">
                {check.url}
              </p>
              {unchanged ? <p className="mt-2 text-[14px]">Đây là địa chỉ đang dùng.</p> : null}
              <p className="mt-2 text-[13px]">
                Kiểm tra kỹ tên miền. VagaLab chỉ kiểm tra dạng địa chỉ, không bảo đảm trang đích an toàn.
              </p>
            </>
          ) : (
            <p className="mt-2 text-[15px]">Nhập địa chỉ để xem trước nơi thẻ sẽ mở.</p>
          )}
        </div>

        <div>
          <div className="flex items-start gap-3">
            <input
              ref={consentRef}
              id={`${ids}-consent`}
              type="checkbox"
              checked={consent}
              disabled={pending || blocked}
              aria-invalid={consentError ? true : undefined}
              aria-describedby={consentError ? `${ids}-consent-error` : undefined}
              onChange={(event) => {
                setConsent(event.target.checked);
                if (event.target.checked) setConsentError(false);
              }}
              className="mt-1 size-5 shrink-0 accent-[var(--accent-gold)]"
            />
            <label htmlFor={`${ids}-consent`} className="text-[15px] text-text-primary">
              Tôi đồng ý công khai địa chỉ này: bất kỳ ai chạm thẻ, quét mã QR hoặc có đường dẫn thẻ đều được chuyển tới đó.{" "}
              <a href="/privacy" className="underline underline-offset-2">
                Xem cách VagaLab xử lý dữ liệu
              </a>{" "}
              (bản nháp).
            </label>
          </div>
          {consentError ? (
            <p id={`${ids}-consent-error`} className="mt-2 text-[14px] text-led-red">
              {COPY.consentRequired}
            </p>
          ) : null}
        </div>

        {message ? (
          <p
            role={message.tone === "ok" ? "status" : "alert"}
            data-testid={message.tone === "ok" ? "save-ok" : "save-error"}
            className={cn(
              "rounded-md border px-3 py-2 text-[15px] text-text-primary",
              message.tone === "ok" ? "border-led-green/60 bg-led-green/10" : "border-led-red/60 bg-led-red/10",
            )}
          >
            {message.text}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending || blocked || conflict}>
          {pending ? COPY.saving : COPY.save}
        </Button>
      </form>
    </section>
  );
}
