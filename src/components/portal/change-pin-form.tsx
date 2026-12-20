"use client";

import { isValidPinFormat } from "@shared/pin";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PinField } from "./pin-field";
import { type ApiFailure, changePin } from "./portal-api";
import { useCooldown } from "./use-cooldown";
import { useMessages } from "./use-messages";

type Fields = { currentPin: string; newPin: string; confirmPin: string };
type FieldErrors = Partial<Record<keyof Fields, string>>;

type ChangePinFormProps = {
  cardId: string;
  revision: number;
  /** 204: every session of the card has ended and the cookie is cleared. */
  onChanged: () => void;
  /** Failures the portal handles itself: expired session, a changed card. */
  onSessionFailure: (failure: ApiFailure) => void;
};

const EMPTY: Fields = { currentPin: "", newPin: "", confirmPin: "" };

/** Current PIN plus the new PIN twice. Checks shape and equality before sending; the Worker decides. */
export function ChangePinForm({ cardId, revision, onChanged, onSessionFailure }: ChangePinFormProps) {
  const { COPY, failureText, rateLimitText } = useMessages();
  const ids = useId();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [limited, setLimited] = useState(false);
  // The rate-limit message goes away when its window ends.
  const cooldown = useCooldown(() => {
    setLimited(false);
    setFormError(null);
  });
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const focusField = (key: keyof Fields) => ({ currentPin: currentRef, newPin: newRef, confirmPin: confirmRef })[key].current?.focus();
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (formError !== null) errorRef.current?.focus();
  }, [formError]);

  const set = (key: keyof Fields) => (value: string) => setFields((current) => ({ ...current, [key]: value }));

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!isValidPinFormat(fields.currentPin)) next.currentPin = COPY.invalidPin;
    if (!isValidPinFormat(fields.newPin)) next.newPin = COPY.invalidPin;
    else if (fields.newPin === fields.currentPin) next.newPin = COPY.samePin;
    if (!next.newPin && fields.confirmPin !== fields.newPin) next.confirmPin = COPY.confirmMismatch;
    return next;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || cooldown.active) return;
    const next = validate();
    setErrors(next);
    setFormError(null);
    const first = (["currentPin", "newPin", "confirmPin"] as const).find((key) => next[key]);
    if (first) return focusField(first);
    setPending(true);
    const result = await changePin(cardId, { revision, currentPin: fields.currentPin, newPin: fields.newPin });
    setPending(false);
    if (result.ok) {
      setFields(EMPTY);
      onChanged();
      return;
    }
    const { failure } = result;
    if (failure.kind === "INVALID_CREDENTIALS") {
      setFields((current) => ({ ...current, currentPin: "" }));
      setErrors({ currentPin: COPY.wrongCurrentPin });
      focusField("currentPin");
      return;
    }
    if (failure.kind === "INVALID_FIELD") {
      const key = failure.field === "currentPin" || failure.field === "newPin" ? failure.field : "newPin";
      setErrors({ [key]: failure.field === "newPin" && fields.newPin === fields.currentPin ? COPY.samePin : COPY.invalidPin });
      return;
    }
    if (failure.kind === "SESSION_REQUIRED" || failure.kind === "NOT_FOUND" || failure.kind === "REVISION_CONFLICT") {
      setFields(EMPTY);
      onSessionFailure(failure);
      if (failure.kind === "REVISION_CONFLICT") setFormError(COPY.conflict);
      return;
    }
    if (failure.kind === "RATE_LIMITED") {
      cooldown.start(failure.retryAfter);
      setLimited(true);
    }
    setFields((current) => ({ ...current, currentPin: "" }));
    setFormError(failureText(failure));
  }

  return (
    <section aria-labelledby={`${ids}-title`} className="rounded-[10px] border border-border-subtle bg-bg-surface p-5 md:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <h2 id={`${ids}-title`} className="text-[20px] font-bold text-text-primary">
        {COPY.changePinTitle}
      </h2>
      <p className="mt-2 text-[15px]">{COPY.changePinLead}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        {formError !== null ? (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            data-testid="change-pin-error"
            className="rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary"
          >
            {limited && cooldown.active ? rateLimitText(cooldown.remaining) : formError}
          </p>
        ) : null}
        <PinField
          label={COPY.currentPinLabel}
          name="currentPin"
          autoComplete="current-password"
          value={fields.currentPin}
          onChange={set("currentPin")}
          error={errors.currentPin}
          disabled={pending}
          inputRef={currentRef}
        />
        <PinField
          label={COPY.newPinLabel}
          hint={COPY.pinHint}
          name="newPin"
          autoComplete="new-password"
          value={fields.newPin}
          onChange={set("newPin")}
          error={errors.newPin}
          disabled={pending}
          inputRef={newRef}
        />
        <PinField
          label={COPY.confirmPinLabel}
          name="confirmPin"
          autoComplete="new-password"
          value={fields.confirmPin}
          onChange={set("confirmPin")}
          error={errors.confirmPin}
          disabled={pending}
          inputRef={confirmRef}
        />
        <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={pending || cooldown.active}>
          {pending ? COPY.changingPin : COPY.changePinSubmit}
        </Button>
      </form>
    </section>
  );
}
