"use client";

import { normalizeCardId } from "@shared/card-id";
import type { SessionDto } from "@shared/dto";
import { isValidPinFormat } from "@shared/pin";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PinField } from "./pin-field";
import { verifyPin } from "./portal-api";
import { useCooldown } from "./use-cooldown";
import { useMessages } from "./use-messages";

type LoginFormProps = {
  /** Read once on mount; the portal remounts the form (key) to pre-fill another ID. */
  initialCardId: string;
  onSignedIn: (session: SessionDto) => void;
};

/** Trims, uppercases ASCII and drops spaces, so a pasted "8x92 az" reads as "8X92AZ". */
function tidyCardId(raw: string): string {
  return raw.replace(/\s+/g, "").replace(/[a-z]/g, (c) => c.toUpperCase()).slice(0, 6);
}

/**
 * Card ID + PIN sign-in. Validates both fields before sending, shows one generic message for
 * any wrong ID/PIN pair, and holds the submit button through a rate-limit window. The PIN is
 * cleared after every attempt.
 */
export function LoginForm({ initialCardId, onSignedIn }: LoginFormProps) {
  const { COPY, failureText, rateLimitText } = useMessages();
  const ids = useId();
  const [cardId, setCardId] = useState(initialCardId);
  const [pin, setPin] = useState("");
  const [errors, setErrors] = useState<{ cardId?: string; pin?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [limited, setLimited] = useState(false);
  // The rate-limit message goes away when its window ends, so it never claims a wait that is over.
  const cooldown = useCooldown(() => {
    setLimited(false);
    setFormError(null);
  });
  const cardRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (formError !== null) errorRef.current?.focus();
  }, [formError]);


  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || cooldown.active) return;
    const normalized = normalizeCardId(cardId);
    const next: { cardId?: string; pin?: string } = {};
    if (normalized === null) next.cardId = COPY.invalidCardId;
    if (!isValidPinFormat(pin)) next.pin = COPY.invalidPin;
    setErrors(next);
    setFormError(null);
    if (next.cardId) return cardRef.current?.focus();
    if (next.pin) return pinRef.current?.focus();
    setPending(true);
    const result = await verifyPin(normalized as string, pin);
    setPin("");
    setPending(false);
    if (result.ok) {
      onSignedIn(result.value);
      return;
    }
    const { failure } = result;
    if (failure.kind === "INVALID_FIELD") {
      setErrors(failure.field === "cardId" ? { cardId: COPY.invalidCardId } : { pin: COPY.invalidPin });
      return;
    }
    if (failure.kind === "RATE_LIMITED") {
      cooldown.start(failure.retryAfter);
      setLimited(true);
    }
    setFormError(failureText(failure));
  }

  const blocked = pending || cooldown.active;
  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${ids}-title`} className="space-y-6">
      <div>
        <h2 id={`${ids}-title`} className="text-[22px] font-bold text-text-primary">
          {COPY.signInTitle}
        </h2>
        <p className="mt-2 text-[15px]">{COPY.signInLead}</p>
      </div>

      {formError !== null ? (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          data-testid="login-error"
          className="rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary"
        >
          {limited && cooldown.active ? rateLimitText(cooldown.remaining) : formError}
        </p>
      ) : null}

      <div>
        <label htmlFor={`${ids}-card`} className="block text-[15px] font-semibold text-text-primary">
          {COPY.cardIdLabel}
        </label>
        <p id={`${ids}-card-hint`} className="mt-1 text-[14px] text-text-secondary">
          {COPY.cardIdHint}
        </p>
        <input
          ref={cardRef}
          id={`${ids}-card`}
          name="cardId"
          type="text"
          inputMode="text"
          autoComplete="username"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={12}
          value={cardId}
          disabled={pending}
          aria-invalid={errors.cardId ? true : undefined}
          aria-describedby={[`${ids}-card-hint`, errors.cardId ? `${ids}-card-error` : null].filter(Boolean).join(" ")}
          onChange={(event) => setCardId(tidyCardId(event.target.value))}
          className={cn(
            "mt-2 h-12 w-full rounded-md border bg-bg-primary px-3 font-mono text-[18px] tracking-[0.2em] text-text-primary uppercase",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:opacity-60",
            errors.cardId ? "border-led-red" : "border-border-subtle",
          )}
        />
        {errors.cardId ? (
          <p id={`${ids}-card-error`} className="mt-2 text-[14px] text-text-danger">
            {errors.cardId}
          </p>
        ) : null}
      </div>

      <PinField
        label={COPY.pinLabel}
        hint={COPY.pinHint}
        name="pin"
        autoComplete="current-password"
        value={pin}
        onChange={setPin}
        error={errors.pin}
        disabled={pending}
        inputRef={pinRef}
      />

      <Button type="submit" size="lg" className="w-full" disabled={blocked} aria-disabled={blocked}>
        {pending ? COPY.submitting : COPY.submit}
      </Button>
    </form>
  );
}
