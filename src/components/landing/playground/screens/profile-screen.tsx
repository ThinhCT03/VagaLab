import { ChevronRight, UserPlus } from "lucide-react";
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
 * Public Bio page as a visitor sees it after a tap: initials avatar, name, role, short bio,
 * labelled links and a vCard action. Presentational only, so a future Worker-rendered Bio page
 * can follow the same hierarchy. Links and the button are inert in the demo.
 */
export function ProfileScreen({ cardHost, cardPath, displayName, role, bio, initials, links }: ProfileScreenProps) {
  const hasName = displayName.trim().length > 0;
  return (
    <div className="flex h-full flex-col">
      <BrowserBar host={cardHost} path={cardPath} />
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-4">
        <div className="flex flex-col items-center text-center">
          <span className="grid size-[66px] place-items-center rounded-full border border-accent-gold/70 bg-[#15171b] shadow-[0_0_0_4px_#0c0d10,0_0_0_5px_rgba(212,175,55,0.22)]">
            <span className="font-mono text-[21px] font-semibold tracking-[0.04em] text-accent-gold" data-testid="profile-initials">
              {initials || "?"}
            </span>
          </span>
          <p
            className="mt-3.5 line-clamp-2 max-w-full text-[18px] leading-[1.25] font-bold break-words text-text-primary [word-spacing:0.08em]"
            data-testid="profile-name"
          >
            {hasName ? displayName : <span className="text-text-secondary">Tên của bạn</span>}
          </p>
          {role.trim() ? (
            <p className="mt-1 line-clamp-2 max-w-full text-[12.5px] leading-snug font-medium break-words text-accent-gold" data-testid="profile-role">
              {role}
            </p>
          ) : null}
          <p className="mt-2.5 line-clamp-3 text-[12px] leading-[1.5] text-text-secondary">{bio}</p>
        </div>

        <ul className="mt-4 border-t border-white/[0.06]">
          {links.map((link) => (
            <li key={link.label} className="flex h-[44px] items-center gap-3 border-b border-white/[0.06]">
              <span className="grid size-[26px] shrink-0 place-items-center rounded-[7px] border border-border-subtle font-mono text-[9.5px] font-semibold tracking-[0.04em] text-text-mono">
                {link.code}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[13px] font-semibold text-text-primary">{link.label}</span>
                <span className="block truncate text-[11px] text-text-secondary">{link.hint}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-secondary/70" />
            </li>
          ))}
        </ul>

        <span className="mt-4 flex h-[42px] items-center justify-center gap-2 rounded-[11px] bg-accent-gold text-[13.5px] font-semibold text-bg-primary">
          <UserPlus aria-hidden="true" className="size-4" />
          Lưu danh bạ
        </span>
        <p className="mono-label mt-auto pt-3 pb-7 text-center text-[9px] text-text-secondary/80">VagaLab · Mô phỏng</p>
      </div>
    </div>
  );
}
