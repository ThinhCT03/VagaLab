"use client";

import { useCallback, useEffect, useReducer, useRef, type ReactNode } from "react";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { DEMO_TAP_URL } from "../hero-interaction";
import { DEMO_BANK, DEMO_BIO, DEMO_LINKS, DEMO_LOST, demoProfile, destinationById, featuresFor, type FeatureId } from "./demo-data";
import { FeatureControls, NOTICE_TEXT } from "./feature-controls";
import { FeatureNav } from "./feature-nav";
import { PhoneFrame, PhoneToast } from "./phone-frame";
import { initialPlaygroundState, initialsOf, NOTICE_MS, playgroundReducer, redirectStepMs } from "./playground-state";
import { LostScreen } from "./screens/lost-screen";
import { ProfileScreen } from "./screens/profile-screen";
import { RedirectScreen } from "./screens/redirect-screen";
import { VietQrScreen } from "./screens/vietqr-screen";

const CARD_HOST = DEMO_TAP_URL.slice(0, DEMO_TAP_URL.indexOf("/"));
const CARD_PATH = DEMO_TAP_URL.slice(DEMO_TAP_URL.indexOf("/"));
const LINK_CODES = { portfolio: "PF", linkedin: "IN", github: "GH", zalo: "ZL" } as const;

const PANEL_ID = "playground-panel";
const tabId = (id: FeatureId) => `playground-tab-${id}`;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Fixed-size layer inside the phone screen; inactive layers fade out and leave the a11y tree. */
function ScreenLayer({ name, active, children }: { name: string; active: boolean; children: ReactNode }) {
  return (
    <div className="phone-layer absolute inset-0" data-screen={name} data-active={active} aria-hidden={!active} inert={!active}>
      {children}
    </div>
  );
}

/**
 * Client island for the feature playground. Everything stays in React state: no storage,
 * no network, no clipboard, no navigation. Reloading the page restores the demo.
 */
export function Playground() {
  const t = useT();
  const locale = useLocale();
  const features = featuresFor(locale);
  const [state, dispatch] = useReducer(playgroundReducer, locale, (initial) => ({
    ...initialPlaygroundState,
    profile: demoProfile(initial),
  }));
  const phoneRef = useRef<HTMLElement>(null);
  const { phase, cycle } = state.redirect;

  useEffect(() => {
    const ms = redirectStepMs(phase);
    if (ms === null) return;
    const timer = window.setTimeout(() => dispatch({ type: "advance", cycle }), ms);
    return () => window.clearTimeout(timer);
  }, [phase, cycle]);

  const noticeCycle = state.notice?.cycle;
  useEffect(() => {
    if (noticeCycle === undefined) return;
    const timer = window.setTimeout(() => dispatch({ type: "clearNotice", cycle: noticeCycle }), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [noticeCycle]);

  const select = useCallback((feature: FeatureId) => {
    dispatch({ type: "select", feature });
    // Below 1024 px the phone sits under the sticky selector. If the visitor has scrolled past it,
    // bring it back so the change is visible without hunting for it.
    const phone = phoneRef.current;
    if (!phone || !window.matchMedia("(max-width: 1023.98px)").matches) return;
    if (phone.getBoundingClientRect().bottom < window.innerHeight * 0.35) {
      phone.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [dispatch]);

  const tap = useCallback(() => dispatch({ type: "tap", reducedMotion: prefersReducedMotion() }), [dispatch]);

  const feature = features.find((item) => item.id === state.feature) ?? features[0]!;
  const saved = destinationById(state.destination);
  const target = destinationById(state.redirect.target);

  const profile = (
    <ProfileScreen
      cardHost={CARD_HOST}
      cardPath={CARD_PATH}
      displayName={state.profile.displayName}
      role={state.profile.role}
      bio={DEMO_BIO[locale]}
      initials={initialsOf(state.profile.displayName)}
      links={DEMO_LINKS.map((link) => ({ label: link.label, hint: t(link.hint, link.hintEn), code: LINK_CODES[link.kind] }))}
    />
  );

  const toast = state.notice ? NOTICE_TEXT[locale][state.notice.kind].phone : null;

  return (
    <div
      data-playground
      className="mt-10 flex flex-col gap-8 md:mt-12 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-10 md:gap-y-10 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-0"
    >
      <div className="contents lg:col-span-6 lg:block">
        {/* Sticky below the navbar on small screens, so switching never needs scrolling back up. */}
        <div className="sticky top-[var(--nav-height)] z-20 order-1 -mx-5 bg-bg-primary px-5 py-2 md:col-span-2 md:-mx-8 md:px-8 lg:static lg:mx-0 lg:p-0">
          <FeatureNav features={features} active={state.feature} onSelect={select} tabId={tabId} panelId={PANEL_ID} />
        </div>
        <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(state.feature)} className="order-3 md:col-start-1 md:row-start-2 md:self-center lg:mt-12 lg:min-h-[560px] lg:self-auto">
          <FeatureControls feature={feature} state={state} dispatch={dispatch} onTap={tap} cardUrl={DEMO_TAP_URL} />
        </div>
      </div>

      <figure
        ref={phoneRef}
        className="order-2 scroll-mt-[calc(var(--nav-height)+88px)] md:col-start-2 md:row-start-2 lg:sticky lg:top-[calc(var(--nav-height)+32px)] lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:self-start"
        data-testid="playground-phone"
        aria-label={t(`Xem trước trên điện thoại: ${feature.label} (mô phỏng)`, `Phone preview: ${feature.label} (simulation)`)}
      >
        <div className="phone-fit">
          <PhoneFrame>
            <ScreenLayer name="profile" active={state.feature === "profile"}>
              {profile}
            </ScreenLayer>
            <ScreenLayer name="redirect" active={state.feature === "redirect"}>
              <RedirectScreen
                phase={state.redirect.phase}
                cycle={state.redirect.cycle}
                cardHost={CARD_HOST}
                cardPath={CARD_PATH}
                saved={saved}
                target={target}
              />
            </ScreenLayer>
            <ScreenLayer name="vietqr" active={state.feature === "vietqr"}>
              <VietQrScreen
                cardHost={CARD_HOST}
                cardPath={CARD_PATH}
                recipient={state.profile.displayName.trim() || t("Chủ thẻ", "Card owner")}
                bankName={DEMO_BANK.bankName[locale]}
                bankCode={DEMO_BANK.bankCode[locale]}
                accountHolder={DEMO_BANK.accountHolder}
                accountMasked={DEMO_BANK.accountMasked}
              />
            </ScreenLayer>
            <ScreenLayer name="lost-profile" active={state.feature === "lost" && !state.lost}>
              {profile}
            </ScreenLayer>
            <ScreenLayer name="lost" active={state.feature === "lost" && state.lost}>
              <LostScreen cardHost={CARD_HOST} cardPath={CARD_PATH} note={DEMO_LOST.note[locale]} phoneMasked={DEMO_LOST.phoneMasked} />
            </ScreenLayer>
            <PhoneToast text={toast} tone={state.notice?.kind === "call" ? "danger" : "neutral"} />
          </PhoneFrame>
        </div>
        <figcaption className="mono-label mt-5 text-center text-[10px] text-text-secondary">
          {t("Mô phỏng · dữ liệu hư cấu · không lưu lại", "Simulation · fictional data · nothing is saved")}
        </figcaption>
      </figure>
    </div>
  );
}
