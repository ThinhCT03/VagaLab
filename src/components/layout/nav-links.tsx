"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Desktop navigation list. Page routes get aria-current; section anchors are plain links. */
export function NavLinks({ items }: { items: readonly NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {items.map((item) => {
        const current = item.kind === "page" && pathname === item.href;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "relative inline-flex h-11 items-center rounded-md px-3 text-[14px] font-medium text-text-secondary transition-colors hover:text-text-primary",
                current &&
                  "text-text-primary after:absolute after:inset-x-3 after:bottom-2 after:h-px after:bg-accent-gold",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
