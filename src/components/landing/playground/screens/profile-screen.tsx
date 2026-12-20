import { ArrowUpRight, UserPlus } from "lucide-react";
import { useT } from "@/components/i18n/locale-provider";
import { PcbBanner } from "@/components/ui/pcb-banner";
import { BrowserBar } from "../phone-frame";

export type ProfileLink = { label: string; hint: string; code: string };

type ProfileScreenProps = {
  cardHost: string;
  cardPath: string;
  displayName: string;
  role: string;
  bio: string;
  initials: string;
  links: readonly ProfileLink[];
};

/**
 * Public Bio page as a visitor sees it after a tap, at phone-mock size. Same banner, order and
 * hierarchy as the real page in worker/templates/card-pages.ts. Links and the button are inert.
 */
export function ProfileScreen({ cardHost, cardPath, displayName, role, bio, initials, links }: ProfileScreenProps) {
  const t = useT();
  const hasName = displayName.trim().length > 0;
  return (
    <div className="flex h-full flex-col">
      <BrowserBar host={cardHost} path={cardPath} />
      <PcbBanner className="shrink-0" />
      <div className="flex min-h-0 flex-1 flex-col px-4">
        <div>
          <span className="relative -mt-8 grid size-[62px] place-items-center rounded-[13px] border-[3px] border-[#0c0d10] bg-gold-fill">
            <span className="text-[21px] font-bold text-[#14120c]" data-testid="profile-initials">
              {initials || "?"}
            </span>
          </span>
          <p
            className="mt-2 line-clamp-2 max-w-full text-[18px] leading-[1.25] font-bold break-words text-text-primary [word-spacing:0.08em]"
            data-testid="profile-name"
          >
            {hasName ? displayName : <span className="text-text-secondary">{t("Tên của bạn", "Your name")}</span>}
          </p>
          {role.trim() ? (
            <p className="mt-0.5 line-clamp-2 max-w-full text-[12.5px] leading-snug font-medium break-words text-accent-gold" data-testid="profile-role">
              {role}
            </p>
          ) : null}
          <p className="mt-1.5 line-clamp-3 text-[12px] leading-[1.5] text-text-secondary">{bio}</p>
        </div>

        <span className="mt-3 flex h-[40px] shrink-0 items-center justify-center gap-2 rounded-[7px] bg-gold-fill text-[13.5px] font-semibold text-on-gold">
          <UserPlus aria-hidden="true" className="size-4" />
          {t("Lưu danh bạ", "Save contact")}
        </span>

        <ul className="mt-3 space-y-1.5">
          {links.map((link) => (
            <li key={link.label} className="flex h-[44px] items-center gap-2.5 rounded-[8px] border border-white/[0.09] bg-white/[0.02] pr-2.5 pl-1.5">
              <span className="grid size-[30px] shrink-0 place-items-center rounded-[6px] border border-border-subtle font-mono text-[10px] font-semibold tracking-[0.04em] text-accent-gold">
                {link.code}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[13px] font-semibold text-text-primary">{link.label}</span>
                <span className="block truncate text-[11px] text-text-secondary">{link.hint}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-text-secondary/70" />
            </li>
          ))}
        </ul>

        <p className="mt-auto pt-2 pb-7 text-center text-[10px] text-text-secondary/80">{t("VagaLab · Mô phỏng", "VagaLab · Demo")}</p>
      </div>
    </div>
  );
}
