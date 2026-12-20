import { codePointLength, normalizeBioText } from "@shared/bio-limits";
import { useId } from "react";
import { cn } from "@/lib/utils";

type TextFieldProps = {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  hint?: string;
  /** Shows a counter in code points, as the API counts. */
  max?: number;
  multiline?: boolean;
  type?: "text" | "url" | "tel";
  autoComplete?: string;
  disabled?: boolean;
};

/** Labelled input with hint, counter and inline error. `data-field` lets a form focus a field. */
export function TextField({
  label,
  name,
  value,
  onChange,
  error,
  hint,
  max,
  multiline = false,
  type = "text",
  autoComplete = "off",
  disabled = false,
}: TextFieldProps) {
  const id = useId();
  const length = codePointLength(normalizeBioText(value));
  const shared = {
    id,
    name,
    value,
    disabled,
    autoComplete,
    "data-field": name,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined,
    className: cn(
      "mt-2 w-full rounded-md border bg-bg-primary px-3 text-[15px] text-text-primary",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:opacity-60",
      multiline ? "min-h-24 py-2.5" : "h-12",
      type === "text" ? null : "font-mono",
      error ? "border-led-red" : "border-border-subtle",
    ),
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-semibold text-text-primary">
          {label}
        </label>
        {max === undefined ? null : (
          <span aria-hidden="true" className={cn("font-mono text-[13px]", length > max ? "text-text-danger" : "text-text-secondary")}>
            {length}/{max}
          </span>
        )}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[14px]">
          {hint}
        </p>
      ) : null}
      {multiline ? (
        // One paragraph: the API refuses line breaks, so Enter and pasted breaks become spaces.
        <textarea {...shared} rows={3} onChange={(event) => onChange(event.target.value.replace(/[\r\n]+/g, " "))} />
      ) : (
        <input
          {...shared}
          type={type}
          spellCheck={type === "text"}
          autoCapitalize={type === "text" ? undefined : "off"}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-[14px] text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
