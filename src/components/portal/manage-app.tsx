"use client";

import { normalizeCardId } from "@shared/card-id";
import type { OwnerCardDto, SessionDto } from "@shared/dto";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { PcbBanner } from "@/components/ui/pcb-banner";
import { LoginForm } from "./login-form";
import { OwnerPanel } from "./owner-panel";
import { type ApiFailure, fetchOwnCard, fetchSession, logout } from "./portal-api";
import { useMessages } from "./use-messages";

type Notice = { tone: "info" | "error"; text: string };

type View =
  | { kind: "checking" }
  | { kind: "unavailable"; text: string }
  | { kind: "signed-out"; prefill: string }
  | { kind: "signed-in"; session: SessionDto; card: OwnerCardDto };

const subscribeNothing = () => () => {};

/** ?cardId= only pre-fills the ID field (docs/SPEC.md). Invalid values are ignored. */
function queryCardId(): string | null {
  return normalizeCardId(new URLSearchParams(window.location.search).get("cardId"));
}

/**
 * The /manage client. The static page restores its state from GET /api/auth/session on load and
 * whenever it becomes visible again (tab switch, back/forward cache), so a session that ended
 * elsewhere (logout, PIN change, expiry, suspension) clears the private UI. Card data is held in
 * memory only. A ?cardId= that differs from the signed-in card never switches cards: it offers
 * logout first.
 */
export function ManageApp() {
  const t = useT();
  const { COPY, failureText } = useMessages();
  const [view, setView] = useState<View>({ kind: "checking" });
  const [notice, setNotice] = useState<Notice | null>(null);
  // The query string is read after hydration only; the static HTML is the same for every link.
  const search = useSyncExternalStore(subscribeNothing, () => window.location.search, () => "");
  const query = new URLSearchParams(search);
  const linkCardId = normalizeCardId(query.get("cardId"));
  const setupLink = query.get("setup") === "1";
  const [loggingOut, setLoggingOut] = useState(false);
  const focusRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // Moves focus to the new view, unless the owner has already moved into it (never steal focus).
  const focusView = () =>
    window.setTimeout(() => {
      const root = focusRef.current;
      const active = document.activeElement;
      if (root && (active === null || active === document.body || !root.contains(active))) root.focus();
    }, 0);

  const signOutLocally = useCallback((text: Notice | null, prefill?: string) => {
    const current = viewRef.current;
    const fallback = current.kind === "signed-in" ? current.card.cardId : (queryCardId() ?? "");
    setNotice(text);
    setView({ kind: "signed-out", prefill: prefill ?? fallback });
  }, []);

  /** Loads the session's card. Anything but success leaves no private data on screen. */
  const loadCard = useCallback(
    async (session: SessionDto, announce: Notice | null) => {
      const card = await fetchOwnCard(session.cardId);
      if (card.ok) {
        setNotice(announce);
        setView({ kind: "signed-in", session, card: card.value });
        return;
      }
      if (card.failure.kind === "SESSION_REQUIRED" || card.failure.kind === "NOT_FOUND") {
        signOutLocally({ tone: "info", text: COPY.expired }, session.cardId);
        return;
      }
      setView({ kind: "unavailable", text: failureText(card.failure) });
    },
    [signOutLocally, COPY, failureText],
  );

  /** Re-reads the session. `quiet` keeps the current screen while checking. */
  const restore = useCallback(
    async (quiet: boolean) => {
      const before = viewRef.current;
      if (!quiet) setView({ kind: "checking" });
      const session = await fetchSession();
      if (!session.ok) {
        if (session.failure.kind === "SESSION_REQUIRED") {
          if (before.kind === "signed-in") signOutLocally({ tone: "info", text: COPY.expired });
          else if (before.kind !== "signed-out" || !quiet) setView({ kind: "signed-out", prefill: before.kind === "signed-out" ? before.prefill : (queryCardId() ?? "") });
          return;
        }
        // A failed check (offline, 503) does not end the session, but a session past its end is over.
        if (quiet && before.kind === "signed-in") {
          if (Date.now() >= before.session.expiresAt * 1000) signOutLocally({ tone: "info", text: COPY.expired });
          return;
        }
        if (quiet && before.kind === "signed-out") return;
        setView({ kind: "unavailable", text: failureText(session.failure) });
        return;
      }
      if (before.kind === "signed-in" && before.card.cardId === session.value.cardId) {
        // Same card: refresh the card too, so status, suspension and revision stay current.
        await loadCard(session.value, null);
        return;
      }
      // Another tab signed in to a different card: say so rather than switching silently.
      const switched =
        before.kind === "signed-in"
          ? { tone: "info" as const, text: t(
                `Trình duyệt này vừa đăng nhập thẻ ${session.value.cardId} ở cửa sổ khác. Thẻ ${before.card.cardId} đã được đóng.`,
                `This browser just signed in to card ${session.value.cardId} in another window. Card ${before.card.cardId} has been closed.`,
              ) }
          : null;
      await loadCard(session.value, switched);
    },
    [loadCard, signOutLocally, t, COPY, failureText],
  );

  // First load. The initial view is already "checking", so the quiet path changes nothing until
  // the answer arrives. A cancelled timer keeps Strict Mode's mount/unmount/mount to one request.
  useEffect(() => {
    const timer = window.setTimeout(() => void restore(true), 0);
    return () => window.clearTimeout(timer);
  }, [restore]);

  // Recheck when the page comes back: tab switch or a back/forward cache restore.
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState === "visible" && viewRef.current.kind !== "checking") void restore(true);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void restore(false);
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [restore]);

  // The session has an absolute end. When it passes, ask the server and clear the private UI.
  const expiresAt = view.kind === "signed-in" ? view.session.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const delay = Math.max(0, expiresAt * 1000 - Date.now()) + 1000;
    const timer = window.setTimeout(() => void restore(true), Math.min(delay, 2 ** 31 - 1));
    return () => window.clearTimeout(timer);
  }, [expiresAt, restore]);

  async function onSignedIn(session: SessionDto) {
    await loadCard(session, null);
    focusView();
  }

  async function onLogout(prefill?: string) {
    setLoggingOut(true);
    const result = await logout();
    setLoggingOut(false);
    if (result.ok || result.failure.kind === "SESSION_REQUIRED") {
      signOutLocally({ tone: "info", text: COPY.signedOut }, prefill);
      focusView();
      return;
    }
    setNotice({ tone: "error", text: result.failure.kind === "NETWORK" ? COPY.logoutFailed : failureText(result.failure) });
  }

  /** Read after a save or a deliberate reload. Ends the private view if the session is gone. */
  async function refreshCard(): Promise<OwnerCardDto | null> {
    const current = viewRef.current;
    if (current.kind !== "signed-in") return null;
    const card = await fetchOwnCard(current.card.cardId);
    if (card.ok) {
      setView({ kind: "signed-in", session: current.session, card: card.value });
      return card.value;
    }
    if (card.failure.kind === "SESSION_REQUIRED" || card.failure.kind === "NOT_FOUND") {
      signOutLocally({ tone: "info", text: COPY.expired });
      focusView();
    }
    return null;
  }

  function onWiped() {
    signOutLocally({ tone: "info", text: COPY.wiped });
    focusView();
  }

  function onPinChanged() {
    signOutLocally({ tone: "info", text: COPY.pinChanged });
    focusView();
  }

  function onSessionFailure(failure: ApiFailure) {
    if (failure.kind === "REVISION_CONFLICT") {
      void restore(true);
      return;
    }
    signOutLocally({ tone: "info", text: COPY.expired });
    focusView();
  }

  const mismatch = view.kind === "signed-in" && linkCardId !== null && linkCardId !== view.card.cardId ? linkCardId : null;

  return (
    <div ref={focusRef} tabIndex={-1} className="outline-none" aria-busy={view.kind === "checking"} data-view={view.kind}>
      <div role="status" aria-live="polite" className="empty:hidden">
        {notice !== null ? (
          <p
            data-testid="portal-notice"
            className={
              notice.tone === "error"
                ? "mb-6 rounded-md border border-led-red/60 bg-led-red/10 px-3 py-2 text-[15px] text-text-primary"
                : "mb-6 rounded-md border border-border-subtle bg-bg-surface px-3 py-2 text-[15px] text-text-primary"
            }
          >
            {notice.text}
          </p>
        ) : null}
      </div>

      {view.kind === "checking" ? <p className="rounded-[10px] border border-border-subtle bg-bg-surface p-5 md:p-7 text-[15px]">{COPY.checking}</p> : null}

      {view.kind === "unavailable" ? (
        <div className="space-y-4 rounded-[10px] border border-border-subtle bg-bg-surface p-5 md:p-7">
          <p role="alert" className="text-[15px] text-text-primary">
            {view.text}
          </p>
          <Button variant="secondary" onClick={() => void restore(false)}>
            {COPY.retry}
          </Button>
        </div>
      ) : null}

      {view.kind === "signed-out" ? (
        <>
          {setupLink && notice === null && linkCardId !== null && view.prefill === linkCardId ? (
            <p className="mb-6 rounded-md border border-accent-gold/60 bg-accent-gold-muted px-3 py-2 text-[15px] text-text-primary" data-testid="setup-intro">
              {COPY.setupIntro}
            </p>
          ) : null}
          <div className="overflow-hidden rounded-[10px] border border-border-subtle bg-bg-surface">
            <PcbBanner logo={false} cover className="h-24 sm:h-28" />
            <div className="p-5 md:p-7">
              <LoginForm key={view.prefill} initialCardId={view.prefill} onSignedIn={(s) => void onSignedIn(s)} />
            </div>
          </div>
        </>
      ) : null}

      {view.kind === "signed-in" ? (
        <>
          {mismatch !== null ? (
            <div data-testid="card-mismatch" className="mb-8 space-y-3 rounded-md border border-accent-gold/60 bg-accent-gold-muted px-4 py-3">
              <p className="text-[15px] text-text-primary">
                {t("Liên kết này dành cho thẻ", "This link is for card")} <span className="font-mono">{mismatch}</span>
                {t(", nhưng trình duyệt đang đăng nhập thẻ", ", but this browser is signed in to card")}{" "}
                <span className="font-mono">{view.card.cardId}</span>.{" "}
                {t("Không có thay đổi nào được áp dụng cho thẻ", "Nothing has been changed on card")} {mismatch}.
              </p>
              <Button variant="secondary" onClick={() => void onLogout(mismatch)} disabled={loggingOut}>
                {t("Đăng xuất để mở thẻ", "Sign out to open card")} {mismatch}
              </Button>
            </div>
          ) : null}
          <OwnerPanel
            // A different card is a different form: no draft or base revision carries over.
            key={view.card.cardId}
            session={view.session}
            card={view.card}
            loggingOut={loggingOut}
            onLogout={() => void onLogout()}
            onRefresh={refreshCard}
            onPinChanged={onPinChanged}
            onWiped={onWiped}
            onSessionFailure={onSessionFailure}
          />
        </>
      ) : null}
    </div>
  );
}
