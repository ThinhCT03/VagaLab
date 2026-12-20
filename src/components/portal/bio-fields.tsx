"use client";

import { initialsOf } from "@shared/bio";
import { BIO_LIMITS } from "@shared/bio-limits";
import type { BioProfile } from "@shared/dto";
import { ArrowUpRight, Plus, Trash2, UserPlus } from "lucide-react";
import { useRef } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { PcbBanner } from "@/components/ui/pcb-banner";
import type { BioDraft, BioErrors, LinkDraft } from "./bio-draft";
import { TextField } from "./text-field";

type BioFieldsProps = {
  draft: BioDraft;
  errors: BioErrors;
  disabled: boolean;
  onChange: (draft: BioDraft) => void;
};

export function BioFields({ draft, errors, disabled, onChange }: BioFieldsProps) {
  const t = useT();
  const addRef = useRef<HTMLButtonElement>(null);
  const setLink = (id: number, change: Partial<LinkDraft>) =>
    onChange({ ...draft, links: draft.links.map((link) => (link.id === id ? { ...link, ...change } : link)) });
  const full = draft.links.length >= BIO_LIMITS.links.max;
  return (
    <div className="space-y-5">
      <TextField
        label={t("Tên hiển thị", "Display name")}
        name="displayName"
        max={BIO_LIMITS.displayName.max}
        value={draft.displayName}
        error={errors.displayName}
        disabled={disabled}
        onChange={(displayName) => onChange({ ...draft, displayName })}
      />
      <TextField
        label={t("Chức danh (không bắt buộc)", "Role (optional)")}
        name="role"
        max={BIO_LIMITS.role.max}
        value={draft.role}
        error={errors.role}
        disabled={disabled}
        onChange={(role) => onChange({ ...draft, role })}
      />
      <TextField
        label={t("Giới thiệu ngắn (không bắt buộc)", "Short bio (optional)")}
        name="bio"
        max={BIO_LIMITS.bio.max}
        multiline
        value={draft.bio}
        error={errors.bio}
        disabled={disabled}
        onChange={(bio) => onChange({ ...draft, bio })}
      />
      <fieldset className="space-y-4">
        <legend className="text-[15px] font-semibold text-text-primary">
          {t("Liên kết (tối đa", "Links (up to")} {BIO_LIMITS.links.max})
        </legend>
        {draft.links.map((link, index) => (
          <div
            key={link.id}
            role="group"
            aria-label={`${t("Liên kết", "Link")} ${index + 1}`}
            className="space-y-4 rounded-md border border-border-subtle p-4"
          >
            <TextField
              label={`${t("Tên liên kết", "Link name")} ${index + 1}`}
              name={`links.${link.id}.label`}
              max={BIO_LIMITS.linkLabel.max}
              value={link.label}
              error={errors[`links.${link.id}.label`]}
              disabled={disabled}
              onChange={(label) => setLink(link.id, { label })}
            />
            <TextField
              label={`${t("Địa chỉ liên kết", "Link address")} ${index + 1}`}
              name={`links.${link.id}.url`}
              type="url"
              hint={t("Bắt đầu bằng https://", "Starts with https://")}
              value={link.url}
              error={errors[`links.${link.id}.url`]}
              disabled={disabled}
              onChange={(url) => setLink(link.id, { url })}
            />
            <Button
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                onChange({ ...draft, links: draft.links.filter((row) => row.id !== link.id) });
                // The pressed button disappears; keep keyboard users in the list.
                window.setTimeout(() => addRef.current?.focus(), 0);
              }}
            >
              <Trash2 aria-hidden="true" />
              {t("Bỏ liên kết", "Remove link")} {index + 1}
            </Button>
          </div>
        ))}
        {/* aria-disabled keeps the button focusable at the limit. */}
        <Button
          ref={addRef}
          variant="secondary"
          disabled={disabled}
          aria-disabled={full || undefined}
          className={full ? "opacity-50" : undefined}
          onClick={() => {
            if (full) return;
            const id = Math.max(0, ...draft.links.map((link) => link.id)) + 1;
            onChange({ ...draft, links: [...draft.links, { id, label: "", url: "" }] });
          }}
        >
          <Plus aria-hidden="true" />
          {full
            ? t(`Đã đủ ${BIO_LIMITS.links.max} liên kết`, `All ${BIO_LIMITS.links.max} links used`)
            : t("Thêm liên kết", "Add a link")}
        </Button>
      </fieldset>
    </div>
  );
}

/** The host to show under a link, or the raw draft while it is not a valid address yet. */
function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname : url;
}

/**
 * The public page as it will look, from the same normalised profile that is sent. Same banner and
 * order as worker/templates/card-pages.ts. Inert: nothing is clickable.
 */
export function BioPreview({ bio }: { bio: BioProfile }) {
  const t = useT();
  return (
    <div data-testid="bio-preview">
      <p className="text-[14px] font-semibold">{t("Xem trước", "Preview")}</p>
      <div className="mt-2 overflow-hidden rounded-[12px] border border-border-subtle bg-bg-primary [overflow-wrap:anywhere]">
        <PcbBanner />
        <div className="px-5 pb-5">
          <p
            aria-hidden="true"
            className="relative -mt-9 grid size-[72px] place-items-center rounded-[14px] border-[3px] border-bg-primary bg-gold-fill text-[24px] font-bold text-[#14120c]"
          >
            {initialsOf(bio.displayName) || "?"}
          </p>
          <p className="mt-3 text-[22px] leading-tight font-bold text-text-primary">{bio.displayName || t("Tên của bạn", "Your name")}</p>
          {bio.role ? <p className="mt-1 text-[15px] font-semibold text-accent-gold">{bio.role}</p> : null}
          {bio.bio ? <p className="mt-2 text-[15px]">{bio.bio}</p> : null}
          <p className="mt-4 flex h-11 items-center justify-center gap-2 rounded-md bg-gold-fill text-[15px] font-bold text-on-gold">
            <UserPlus aria-hidden="true" className="size-4" />
            {t("Lưu danh bạ", "Save contact")}
          </p>
          {bio.links.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {bio.links.map((link, index) => (
                <li key={index} className="flex items-center gap-3 rounded-[8px] border border-border-subtle bg-bg-surface p-2 pr-3">
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-md border border-border-subtle font-mono text-[14px] font-semibold text-accent-gold"
                  >
                    {Array.from(link.label)[0]?.toLocaleUpperCase("vi") ?? "?"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug font-semibold text-text-primary">
                      {link.label || t("Chưa đặt tên", "No name yet")}
                    </span>
                    <span className="block font-mono text-[12.5px]">{hostOf(link.url) || t("Chưa có địa chỉ", "No address yet")}</span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <p className="mt-3 text-[13px]">
        {t(
          "Ai có đường dẫn thẻ cũng xem được trang này. Nút “Lưu danh bạ” gồm tên, chức danh và các liên kết. Nền sáng hay tối theo điện thoại của người xem.",
          "Anyone with the card link can see this page. “Save contact” includes the name, role and links. Light or dark follows the visitor's phone.",
        )}
      </p>
    </div>
  );
}
