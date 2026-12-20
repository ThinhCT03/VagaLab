"use client";

import type { CardMode } from "@shared/card-state";
import { CURRENT_CONSENT_VERSION, checkDestinationUrl } from "@shared/destination-url";
import type { OwnerCardDto } from "@shared/dto";
import { type FormEvent, useId, useRef, useState } from "react";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { localizedPath } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { type BioDraft, bioDraftFrom, readBioDraft } from "./bio-draft";
import { BioFields, BioPreview } from "./bio-fields";
import { ConfirmBox } from "./confirm-box";
import { type ApiFailure, type SaveContent, saveContent } from "./portal-api";
import { RedirectFields, RedirectPreview } from "./redirect-fields";
import { useMessages } from "./use-messages";

type ContentEditorProps = {
  card: OwnerCardDto;
  /** Re-reads the card after a save or on a deliberate reload; null if that read failed. */
  onRefresh: () => Promise<OwnerCardDto | null>;
  onSessionFailure: (failure: ApiFailure) => void;
};

/**
 * What the card opens: one redirect or one Bio page. Both drafts live in memory only, so trying
 * the other mode loses nothing until a save replaces the stored content. A save always uses the
 * revision the drafts were started from: if the card changed elsewhere meanwhile, the Worker
 * answers 409 and the owner reloads deliberately. Validation and previews use the Worker's rules.
 */
export function ContentEditor({ card, onRefresh, onSessionFailure }: ContentEditorProps) {
  const t = useT();
  const locale = useLocale();
  const messages = useMessages();
  const { COPY, DESTINATION_PROBLEM, failureText } = messages;
  const modes: readonly { mode: CardMode; label: string; hint: string }[] = [
    { mode: "REDIRECT", label: t("Chuyển hướng", "Redirect"), hint: t("Mở thẳng một trang web", "Opens one web page directly") },
    { mode: "BIO", label: t("Trang Bio", "Bio page"), hint: t("Hồ sơ, liên kết, lưu danh bạ", "Profile, links, save contact") },
  ];
  const ids = useId();
  const [base, setBase] = useState(card);
  const [mode, setMode] = useState<CardMode>(card.mode ?? "REDIRECT");
  const [targetUrl, setTargetUrl] = useState(card.targetUrl ?? "");
  const [bioDraft, setBioDraft] = useState<BioDraft>(() => bioDraftFrom(card.bio));
  const [consent, setConsent] = useState(false);
  const [replace, setReplace] = useState(false);
  // Errors appear after the first save attempt, never on blur: an error inserted on blur shifts the
  // Save button away from a pointer that is pressing it, and the click is lost.
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const ownHost = typeof window === "undefined" ? [] : [window.location.hostname];
  const destination = checkDestinationUrl(targetUrl.trim(), ownHost);
  const profile = readBioDraft(bioDraft, ownHost, messages);
  const replaces = base.mode !== null && base.mode !== mode ? base.mode : null;
  const outdated = card.revision !== base.revision && !conflict;
  const first = card.status === "UNCLAIMED";
  const blocked = card.suspended;
  const locked = pending || blocked;

  function adopt(next: OwnerCardDto) {
    setBase(next);
    setMode(next.mode ?? "REDIRECT");
    setTargetUrl(next.targetUrl ?? "");
    setBioDraft(bioDraftFrom(next.bio));
    setConsent(false);
    setReplace(false);
    setAttempted(false);
    setConflict(false);
  }

  async function reload() {
    setMessage(null);
    const next = await onRefresh();
    if (next) adopt(next);
  }

  /** Consent and the replacement warning belong to what is on screen, so a new mode asks again. */
  function chooseMode(next: CardMode) {
    setMode(next);
    setConsent(false);
    setReplace(false);
    setAttempted(false);
    setMessage(null);
  }

  function focusFirstError() {
    window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    setAttempted(true);
    setMessage(null);
    let content: SaveContent | null = null;
    if (mode === "BIO") {
      if (Object.keys(profile.errors).length === 0) content = { mode, bio: profile.bio };
    } else if (destination.ok) content = { mode, targetUrl: destination.url };
    if (content === null || (replaces !== null && !replace) || !consent) return focusFirstError();

    setPending(true);
    const result = await saveContent(card.cardId, base.revision, content, CURRENT_CONSENT_VERSION);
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
    if (failure.kind === "REVISION_CONFLICT" || failure.kind === "INVALID_STATE") return setConflict(true);
    const retryable = failure.kind === "NETWORK" || failure.kind === "UNAVAILABLE";
    setMessage({ tone: "error", text: retryable ? COPY.saveFailed : failureText(failure) });
  }

  return (
    <section aria-labelledby={`${ids}-title`} className="space-y-6 rounded-[10px] border border-border-subtle bg-bg-surface p-5 md:p-7" data-testid="destination-editor">
      <div>
        <h2 id={`${ids}-title`} className="text-[20px] font-bold text-text-primary">
          {first
            ? t("Thiết lập lần đầu: thẻ sẽ mở gì?", "First setup: what should the card open?")
            : t("Nội dung thẻ sẽ mở", "What the card opens")}
        </h2>
        <p className="mt-2 max-w-[65ch] text-[15px]">
          {first
            ? t(
                "Chọn nội dung thẻ sẽ mở. Thẻ chỉ được kích hoạt sau khi bạn đồng ý công khai và lưu thành công.",
                "Choose what the card opens. It is activated only after you agree to publish and the save succeeds.",
              )
            : t(
                "Người chạm thẻ hoặc quét mã QR sẽ thấy nội dung này. Thay đổi không cần ghi lại thẻ.",
                "People who tap the card or scan its QR code see this. Changes need no rewriting of the card.",
              )}
        </p>
      </div>

      {blocked ? (
        <p className="rounded-md border border-border-subtle bg-bg-primary px-3 py-2 text-[15px]">{COPY.suspendedSave}</p>
      ) : null}

      {conflict ? (
        <div
          role="alert"
          data-testid="save-conflict"
          className="space-y-3 rounded-md border border-accent-gold/60 bg-accent-gold-muted px-4 py-3"
        >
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

      <form
        ref={formRef}
        onSubmit={submit}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:grid-rows-[auto_1fr] lg:gap-x-10"
      >
        <div className="min-w-0 space-y-6">
        <fieldset disabled={locked}>
          <legend className="text-[15px] font-semibold text-text-primary">{t("Kiểu nội dung", "Content type")}</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {modes.map((option) => (
              <label
                key={option.mode}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-3 text-[15px]",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-gold",
                  mode === option.mode ? "border-accent-gold bg-accent-gold-muted" : "border-border-subtle",
                )}
              >
                <input
                  type="radio"
                  name="mode"
                  value={option.mode}
                  checked={mode === option.mode}
                  onChange={() => chooseMode(option.mode)}
                  className="mt-1 size-4 shrink-0 accent-[var(--accent-gold)] outline-none"
                />
                <span>
                  <span className="block font-semibold text-text-primary">{option.label}</span>
                  <span className="block text-[14px]">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {mode === "REDIRECT" ? (
          <RedirectFields
            draft={targetUrl}
            error={attempted && !destination.ok ? DESTINATION_PROBLEM[destination.problem] : undefined}
            disabled={locked}
            onChange={(value) => {
              setTargetUrl(value);
              setMessage(null);
            }}
          />
        ) : (
            <BioFields
              draft={bioDraft}
              errors={attempted ? profile.errors : {}}
              disabled={locked}
              onChange={(value) => {
                setBioDraft(value);
                setMessage(null);
              }}
            />
        )}
        </div>

        {/* After the fields on phones; beside them, in view while typing, on wide screens. */}
        <div className="min-w-0 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          {mode === "REDIRECT" ? <RedirectPreview check={destination} stored={base.targetUrl} /> : <BioPreview bio={profile.bio} />}
        </div>

        <div className="min-w-0 space-y-5">

        {replaces !== null ? (
          <div className="rounded-md border border-accent-gold/60 bg-accent-gold-muted px-4 py-3" data-testid="replace-warning">
            <ConfirmBox
              name="replace"
              checked={replace}
              onChange={setReplace}
              disabled={locked}
              error={attempted && !replace ? COPY.replaceRequired : null}
            >
              {replaces === "BIO"
                ? t(
                    "Tôi hiểu khi lưu, trang Bio hiện tại sẽ bị thay thế và không khôi phục được.",
                    "I understand that saving replaces the current Bio page and that it cannot be restored.",
                  )
                : t(
                    "Tôi hiểu khi lưu, địa chỉ chuyển hướng hiện tại sẽ bị thay thế và không khôi phục được.",
                    "I understand that saving replaces the current redirect address and that it cannot be restored.",
                  )}
            </ConfirmBox>
          </div>
        ) : null}

        <ConfirmBox
          name="consent"
          checked={consent}
          onChange={setConsent}
          disabled={locked}
          error={attempted && !consent ? COPY.consentRequired : null}
        >
          {mode === "REDIRECT"
            ? t(
                "Tôi đồng ý công khai địa chỉ này: bất kỳ ai chạm thẻ, quét mã QR hoặc có đường dẫn thẻ đều được chuyển tới đó.",
                "I agree to publish this address: anyone who taps the card, scans its QR code or has its link is sent there.",
              )
            : t(
                "Tôi đồng ý công khai hồ sơ này: bất kỳ ai chạm thẻ, quét mã QR hoặc có đường dẫn thẻ đều xem và lưu lại được.",
                "I agree to publish this profile: anyone who taps the card, scans its QR code or has its link can view and save it.",
              )}{" "}
          <a href={localizedPath("/privacy", locale)} className="underline underline-offset-2">
            {t("Xem cách VagaLab xử lý dữ liệu", "See how VagaLab handles data")}
          </a>{" "}
          {t("(bản nháp).", "(draft).")}
        </ConfirmBox>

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

        <Button type="submit" size="lg" className="w-full" disabled={locked || conflict}>
          {pending ? COPY.saving : COPY.save}
        </Button>
        </div>
      </form>
    </section>
  );
}
