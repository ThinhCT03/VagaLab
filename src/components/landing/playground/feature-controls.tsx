"use client";

import { Copy, Nfc, Phone, RotateCcw, UserPlus } from "lucide-react";
import { useId, type Dispatch } from "react";
import { BIO_LIMITS, codePointLength } from "../../../../shared/bio-limits";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { demoProfile, DESTINATIONS, destinationById, type FeatureInfo } from "./demo-data";
import { profileErrors, type NoticeKind, type PlaygroundEvent, type PlaygroundState } from "./playground-state";

export const NOTICE_TEXT: Record<Locale, Record<NoticeKind, { panel: string; phone: string }>> = {
  vi: {
    vcard: { panel: "Đã tạo vCard · mô phỏng, không có tệp nào được tải xuống.", phone: "Đã tạo vCard" },
    copy: { panel: "Đã sao chép · mô phỏng, bộ nhớ tạm của bạn không thay đổi.", phone: "Đã sao chép số tài khoản" },
    call: { panel: "Mô phỏng · không thực hiện cuộc gọi nào.", phone: "Mô phỏng · không gọi thật" },
  },
  en: {
    vcard: { panel: "vCard created · simulation, no file was downloaded.", phone: "vCard created" },
    copy: { panel: "Copied · simulation, your clipboard has not changed.", phone: "Account number copied" },
    call: { panel: "Simulation · no call was made.", phone: "Simulation · no real call" },
  },
};

type FeatureControlsProps = {
  feature: FeatureInfo;
  state: PlaygroundState;
  dispatch: Dispatch<PlaygroundEvent>;
  onTap: () => void;
  cardUrl: string;
};

/** Description and contextual controls for the selected feature. Renders inside the tabpanel. */
export function FeatureControls({ feature, state, dispatch, onTap, cardUrl }: FeatureControlsProps) {
  const locale = useLocale();
  return (
    <div data-testid={`controls-${feature.id}`}>
      <p className="mono-label text-accent-gold">
        {feature.index} · {feature.label}
      </p>
      <h3 className="mt-3 text-[22px] leading-[1.3] font-bold text-balance text-text-primary [word-spacing:0.1em] md:text-[24px]">
        {feature.title}
      </h3>
      <p className="mt-3 max-w-[60ch] text-[15.5px] leading-[1.6]">{feature.description}</p>

      <div className="mt-6">
        {feature.id === "profile" ? <ProfileControls state={state} dispatch={dispatch} /> : null}
        {feature.id === "redirect" ? <RedirectControls state={state} dispatch={dispatch} onTap={onTap} cardUrl={cardUrl} /> : null}
        {feature.id === "vietqr" ? <VietQrControls dispatch={dispatch} /> : null}
        {feature.id === "lost" ? <LostControls state={state} dispatch={dispatch} /> : null}
      </div>

      <p role="status" aria-live="polite" className="mono-label mt-4 min-h-[1.4em] text-[10.5px] tracking-[0.08em] normal-case text-accent-gold" data-testid="playground-notice">
        {state.notice ? NOTICE_TEXT[locale][state.notice.kind].panel : ""}
      </p>
    </div>
  );
}

/* ---------- 01 · Danh thiếp số ---------- */

function TextField({
  label,
  value,
  max,
  optional,
  error,
  onChange,
  testId,
}: {
  label: string;
  value: string;
  max: number;
  optional?: boolean;
  error?: string;
  onChange: (value: string) => void;
  testId: string;
}) {
  const t = useT();
  const id = useId();
  const count = codePointLength(value.normalize("NFC"));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[14px] font-semibold text-text-primary">
          {label}
          {optional ? <span className="ml-1.5 font-normal text-text-secondary">{t("(không bắt buộc)", "(optional)")}</span> : null}
        </label>
        <span id={`${id}-count`} className="font-mono text-[11px] text-text-secondary" aria-label={t(`${count} trên ${max} ký tự`, `${count} of ${max} characters`)}>
          {count}/{max}
        </span>
      </div>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-count${error ? ` ${id}-error` : ""}`}
        data-testid={testId}
        className={cn(
          "mt-2 h-12 w-full rounded-md border bg-bg-surface px-3.5 text-[16px] text-text-primary transition-colors",
          "placeholder:text-text-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent-gold",
          error ? "border-led-red/70" : "border-border-subtle hover:border-text-secondary/50",
        )}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-[13px] text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ProfileControls({ state, dispatch }: { state: PlaygroundState; dispatch: Dispatch<PlaygroundEvent> }) {
  const t = useT();
  const locale = useLocale();
  const errors = profileErrors(state.profile, locale);
  return (
    <div className="space-y-5">
      <TextField
        label={t("Tên hiển thị", "Display name")}
        value={state.profile.displayName}
        max={BIO_LIMITS.displayName.max}
        error={errors.displayName}
        onChange={(value) => dispatch({ type: "setName", value })}
        testId="input-name"
      />
      <TextField
        label={t("Chức danh", "Role")}
        optional
        value={state.profile.role}
        max={BIO_LIMITS.role.max}
        onChange={(value) => dispatch({ type: "setRole", value })}
        testId="input-role"
      />
      <div className="flex flex-wrap gap-3 pt-1">
        <Button variant="secondary" onClick={() => dispatch({ type: "resetProfile", profile: demoProfile(locale) })} data-testid="reset-profile">
          <RotateCcw aria-hidden="true" />
          {t("Khôi phục mẫu", "Restore example")}
        </Button>
        <Button variant="ghost" onClick={() => dispatch({ type: "notify", kind: "vcard" })} data-testid="try-vcard">
          <UserPlus aria-hidden="true" />
          {t("Thử lưu danh bạ", "Try saving the contact")}
        </Button>
      </div>
      <p className="text-[13px] leading-relaxed text-text-secondary">
        {t(
          "Nội dung bạn nhập chỉ nằm trong trang này: không lưu lại, không gửi đi và mất khi tải lại trang.",
          "What you type stays on this page: it is not saved or sent, and disappears when you reload.",
        )}
      </p>
    </div>
  );
}

/* ---------- 02 · Chuyển hướng ---------- */

function RedirectControls({
  state,
  dispatch,
  onTap,
  cardUrl,
}: {
  state: PlaygroundState;
  dispatch: Dispatch<PlaygroundEvent>;
  onTap: () => void;
  cardUrl: string;
}) {
  const t = useT();
  const name = useId();
  const saved = destinationById(state.destination);
  const target = destinationById(state.redirect.target);
  const opened = `${target.host}${target.path}`;
  const status = {
    idle: "",
    detect: t("Điện thoại đã nhận thẻ…", "The phone has detected the card…"),
    loading: t("Đang chuyển hướng…", "Redirecting…"),
    shown: t(`Đã mở ${opened} · mô phỏng`, `Opened ${opened} · simulation`),
  }[state.redirect.phase];

  return (
    <div>
      <fieldset>
        <legend className="mono-label mb-2 text-text-secondary">{t("Đích đến đang lưu", "Saved destination")}</legend>
        <div className="border-t border-border-subtle">
          {DESTINATIONS.map((destination) => {
            const checked = destination.id === state.destination;
            return (
              <label
                key={destination.id}
                className={cn(
                  "flex min-h-[56px] cursor-pointer items-center gap-3.5 border-b border-border-subtle px-1 transition-colors",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-accent-gold",
                  checked ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={destination.id}
                  checked={checked}
                  onChange={() => dispatch({ type: "chooseDestination", destination: destination.id })}
                  className="peer sr-only"
                  data-testid={`destination-${destination.id}`}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors",
                    checked ? "border-accent-gold" : "border-text-secondary/60",
                  )}
                >
                  <span className={cn("size-2 rounded-full bg-accent-gold transition-opacity", checked ? "opacity-100" : "opacity-0")} />
                </span>
                <span className="min-w-0 flex-1 py-2 leading-snug">
                  <span className="block text-[15px] font-semibold">{t(destination.label, destination.labelEn)}</span>
                  <span className="block truncate font-mono text-[12px] text-text-secondary">
                    {destination.host}
                    {destination.path}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" onClick={onTap} data-testid="redirect-tap">
          <Nfc aria-hidden="true" />
          {t("Chạm thử thẻ", "Try a tap")}
        </Button>
        <span role="status" aria-live="polite" className="text-[13.5px] text-text-secondary" data-testid="redirect-status">
          {status}
        </span>
      </div>

      <dl className="mt-6 border-t border-border-subtle text-[14px]">
        <div className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-4 border-b border-border-subtle py-2.5">
          <dt className="mono-label self-center text-text-secondary">{t("URL trong chip", "URL in the chip")}</dt>
          <dd className="min-w-0 break-words text-text-primary">
            <span className="font-mono text-[13px]">{cardUrl}</span> · {t("không đổi", "unchanged")}
          </dd>
        </div>
        <div className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-4 border-b border-border-subtle py-2.5">
          <dt className="mono-label self-center text-text-secondary">{t("Chuyển tới", "Leads to")}</dt>
          <dd className="min-w-0 font-mono text-[13px] break-words text-accent-gold">
            {saved.host}
            {saved.path}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/* ---------- 03 · Chuyển khoản ---------- */

function VietQrControls({ dispatch }: { dispatch: Dispatch<PlaygroundEvent> }) {
  const t = useT();
  return (
    <div>
      <Button variant="secondary" onClick={() => dispatch({ type: "notify", kind: "copy" })} data-testid="copy-account">
        <Copy aria-hidden="true" />
        {t("Sao chép số tài khoản", "Copy account number")}
      </Button>
      <ul className="mt-6 border-t border-border-subtle text-[14.5px]">
        {[
          t(
            "Tùy chọn: chỉ hiển thị khi bạn bật và xác nhận đúng ngân hàng, số tài khoản.",
            "Optional: only shown once you turn it on and confirm the bank and account number.",
          ),
          t(
            "Không thu thập số tiền, thông tin đăng nhập ngân hàng hay lịch sử giao dịch.",
            "No amounts, banking logins or transaction history are collected.",
          ),
          t(
            "Ngân hàng, tài khoản và mã QR trong hình đều là mẫu, không thể thanh toán.",
            "The bank, account and QR code shown are samples and cannot receive payments.",
          ),
        ].map((line) => (
          <li key={line} className="flex gap-3 border-b border-border-subtle py-2.5 leading-snug">
            <span aria-hidden="true" className="mt-[0.55em] size-1 shrink-0 rounded-full bg-accent-gold" />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- 04 · Báo mất ---------- */

function LostControls({ state, dispatch }: { state: PlaygroundState; dispatch: Dispatch<PlaygroundEvent> }) {
  const t = useT();
  const labelId = useId();
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={state.lost}
        aria-labelledby={labelId}
        onClick={() => dispatch({ type: "setLost", on: !state.lost })}
        data-testid="lost-switch"
        className="flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-4 border-y border-border-subtle text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-gold"
      >
        <span className="min-w-0">
          <span id={labelId} className="block text-[15px] font-semibold text-text-primary">
            {t("Chế độ báo mất", "Lost mode")}
          </span>
          <span className={cn("block text-[13.5px]", state.lost ? "text-text-danger" : "text-text-secondary")}>
            {state.lost
              ? t("Đang bật · hồ sơ đang được ẩn", "On · the profile is hidden")
              : t("Đang tắt · hồ sơ hiển thị bình thường", "Off · the profile is shown as usual")}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200",
            state.lost ? "border-led-red/60 bg-led-red/25" : "border-border-subtle bg-bg-surface",
          )}
        >
          <span
            className={cn(
              "absolute top-1/2 left-[3px] size-5 -translate-y-1/2 rounded-full transition-transform duration-200",
              state.lost ? "translate-x-5 bg-led-red" : "translate-x-0 bg-text-secondary",
            )}
          />
        </span>
      </button>

      {state.lost ? (
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => dispatch({ type: "notify", kind: "call" })} data-testid="try-call">
            <Phone aria-hidden="true" />
            {t("Thử gọi cho chủ thẻ", "Try calling the owner")}
          </Button>
          <Button onClick={() => dispatch({ type: "setLost", on: false })} data-testid="restore-profile">
            <RotateCcw aria-hidden="true" />
            {t("Khôi phục hồ sơ", "Restore the profile")}
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-[13.5px] leading-relaxed text-text-secondary">
          {t(
            "Bật công tắc để xem trang mà người nhặt được thẻ sẽ thấy. Số điện thoại trong bản xem thử là số giả, đã che bớt.",
            "Turn the switch on to see what a finder would see. The phone number in this preview is fake and partly hidden.",
          )}
        </p>
      )}
    </div>
  );
}
