import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui-style button recipe. Apply `buttonVariants()` to a <Link> or <a> for navigation,
 * or use <Button> for actions. Every size keeps a 44 px minimum touch target.
 */
export const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md",
    "font-sans text-[15px] font-semibold tracking-[-0.005em]",
    "transition-[background-color,border-color,color,transform] duration-150 ease-out",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold",
    "active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: "bg-accent-gold text-bg-primary hover:bg-accent-gold-hover",
        secondary:
          "border border-border-subtle bg-transparent text-text-primary hover:border-text-secondary/60 hover:bg-bg-surface",
        ghost: "text-text-secondary hover:bg-bg-surface hover:text-text-primary",
      },
      size: {
        md: "h-11 px-4",
        lg: "h-12 px-5 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { ref?: Ref<HTMLButtonElement> };

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
