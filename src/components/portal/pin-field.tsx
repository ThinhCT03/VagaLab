"use client";

import { Eye, EyeOff } from "lucide-react";
import { type Ref, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { useMessages } from "./use-messages";

type PinFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  name: string;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
};

/** Keeps digits only, at most six, so a pasted "123 456" becomes "123456". Leading zeroes stay. */
export function sanitizePin(raw: string): string {
  return raw.replace(/[^0-9]/g, "").slice(0, 6);
}

/**
 * A masked six-digit PIN input with a visible label, numeric keypad, paste support and a
 * show/hide toggle. The toggle's name says what it will do and names its field ("Hiện PIN: PIN
 * mới"), so several toggles on one form stay distinguishable. The value lives only in React state
 * of the form using it.
 */
export function PinField({ label, value, onChange, error, hint, autoComplete, name, disabled, inputRef }: PinFieldProps) {
  const { COPY } = useMessages();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] font-semibold text-text-primary">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[14px] text-text-secondary">
          {hint}
        </p>
      ) : null}
      <div className="mt-2 flex items-stretch gap-2">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete={autoComplete}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(sanitizePin(event.target.value))}
          className={cn(
            "h-12 min-w-0 flex-1 rounded-md border bg-bg-primary px-3 font-mono text-[18px] tracking-[0.3em] text-text-primary",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:opacity-60",
            error ? "border-led-red" : "border-border-subtle",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={`${visible ? COPY.hidePin : COPY.showPin}: ${label}`}
          aria-controls={id}
          disabled={disabled}
          className={cn(
            "inline-flex h-12 shrink-0 items-center gap-2 rounded-md border border-border-subtle px-3 text-[14px] font-semibold text-text-secondary",
            "hover:bg-bg-surface-hover hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:opacity-60",
          )}
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          <span aria-hidden="true">{visible ? COPY.hidePin : COPY.showPin}</span>
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-[14px] text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
