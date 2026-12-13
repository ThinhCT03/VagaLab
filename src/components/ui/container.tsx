import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Horizontal page rhythm: 20 px gutters on phones, 32 px from md, 1200 px content width. */
export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-[1200px] px-5 md:px-8", className)} {...props} />;
}
