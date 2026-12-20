import { type ReactNode, useId } from "react";

type ConfirmBoxProps = {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
  disabled?: boolean;
  children: ReactNode;
};

/** A required confirmation: checkbox, its full sentence as the label, and an inline error. */
export function ConfirmBox({ name, checked, onChange, error, disabled = false, children }: ConfirmBoxProps) {
  const id = useId();
  return (
    <div>
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-1 size-5 shrink-0 accent-[var(--accent-gold)]"
        />
        <label htmlFor={id} className="text-[15px] text-text-primary">
          {children}
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-2 text-[14px] text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
