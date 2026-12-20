"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { buttonVariants } from "@/components/ui/button";
import { localizedPath } from "@/lib/i18n";
import type { NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";

type MobileNavProps = {
  items: readonly NavItem[];
  portal: NavItem;
};

/**
 * Full-screen menu below 1024 px built on the native modal <dialog>: the browser provides
 * the top layer, inert background and Escape handling. Focus returns to the trigger on close.
 */
export function MobileNav({ items, portal }: MobileNavProps) {
  const t = useT();
  const home = localizedPath("/", useLocale());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);

  const unlockScroll = useCallback(() => {
    document.documentElement.style.removeProperty("overflow");
  }, []);

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    document.documentElement.style.overflow = "hidden";
    dialog.showModal();
    setExpanded(true);
  }, []);

  const close = useCallback(() => {
    unlockScroll();
    dialogRef.current?.close();
  }, [unlockScroll]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      unlockScroll();
      setExpanded(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    dialog.addEventListener("close", onClose);
    return () => {
      dialog.removeEventListener("close", onClose);
      unlockScroll();
    };
  }, [unlockScroll]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={open}
        aria-expanded={expanded}
        aria-controls="mobile-menu"
        aria-label={t("Mở menu", "Open menu")}
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "-mr-2 text-text-primary [&_svg]:size-5")}
      >
        <Menu aria-hidden="true" />
      </button>

      <dialog
        ref={dialogRef}
        id="mobile-menu"
        aria-label={t("Menu chính", "Main menu")}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-bg-primary p-0 text-text-primary backdrop:bg-black/70 open:flex open:flex-col"
      >
        <div className="flex h-[var(--nav-height)] shrink-0 items-center justify-between border-b border-border-subtle px-5">
          <Link href={home} onClick={close} aria-label={t("VagaLab, về trang chủ", "VagaLab, home page")} className="inline-flex h-11 items-center">
            <BrandMark />
          </Link>
          <button
            type="button"
            onClick={close}
            aria-label={t("Đóng menu", "Close menu")}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "-mr-2 text-text-primary [&_svg]:size-5")}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <nav aria-label={t("Điều hướng chính", "Main navigation")} className="flex-1 overflow-y-auto px-5 pt-4">
          <ol>
            {items.map((item, index) => (
              <li key={item.href} className="border-b border-border-subtle">
                <Link
                  href={item.href}
                  onClick={close}
                  className="flex min-h-14 items-center gap-4 py-2 text-[22px] font-semibold tracking-[-0.01em] text-text-primary transition-colors hover:text-accent-gold"
                >
                  <span aria-hidden="true" className="mono-label w-6 text-text-secondary">{String(index + 1).padStart(2, "0")}</span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <div className="shrink-0 border-t border-border-subtle px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Link href={portal.href} onClick={close} className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "w-full")}>
            {portal.label}
          </Link>
          <p className="mono-label mt-4 text-center text-text-secondary">{t("Mẫu thử · chưa mở bán", "Prototype · not on sale yet")}</p>
        </div>
      </dialog>
    </>
  );
}
