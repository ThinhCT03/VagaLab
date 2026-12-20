"use client";

import { Nfc } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useReducer, type ReactNode } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { initialSimState, isLedLit, phaseDuration, simReducer, type SimState } from "./nfc-simulation";
import { ANCHORS, PRESENTATION_FORESHORTEN, PRESENTATION_ROTATION_DEG, project } from "./pcb-card/geometry";

/** Fictitious public ID from docs/API.md. The simulation never navigates or contacts a server. */
export const DEMO_TAP_URL = "vagalab.vn/t/8X92AZ";

type SimContextValue = { state: SimState; trigger: () => void };

const SimContext = createContext<SimContextValue | null>(null);

function useSim(): SimContextValue {
  const value = useContext(SimContext);
  if (!value) throw new Error("NFC simulation components must be inside NfcSimulationProvider");
  return value;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Owns the simulation state and exposes it to CSS through data-phase on a wrapping element. */
export function NfcSimulationProvider({ children, className }: { children: ReactNode; className?: string }) {
  const [state, dispatch] = useReducer(simReducer, initialSimState);

  useEffect(() => {
    const ms = phaseDuration(state);
    if (ms === null) return;
    const timer = window.setTimeout(() => dispatch({ type: "advance", cycle: state.cycle }), ms);
    return () => window.clearTimeout(timer);
  }, [state]);

  const trigger = useCallback(() => dispatch({ type: "trigger", reducedMotion: prefersReducedMotion() }), []);

  return (
    <SimContext.Provider value={{ state, trigger }}>
      <div data-nfc-sim data-phase={state.phase} className={className}>
        {children}
      </div>
    </SimContext.Provider>
  );
}

/** Primary hero action. Runs the simulation only: no Web NFC permission, no navigation. */
export function TapButton({ className }: { className?: string }) {
  const { trigger } = useSim();
  const t = useT();
  return (
    <Button size="lg" onClick={trigger} className={className} aria-describedby="nfc-sim-note" data-testid="tap-cta">
      <Nfc aria-hidden="true" />
      {t("Chạm thử NFC", "Try an NFC tap")}
    </Button>
  );
}

const LED = project(ANCHORS.led);
const FIELD = project(ANCHORS.nfc);

type ProductStageProps = {
  art: ReactNode;
  annotations?: ReactNode;
  className?: string;
};

/** The product as a pressable surface with simulation overlays layered above the static art. */
export function ProductStage({ art, annotations, className }: ProductStageProps) {
  const { state, trigger } = useSim();
  const t = useT();
  const showRings = state.phase === "field" && !state.reducedMotion;

  return (
    <div className={cn("sim-stage @container relative", className)} data-testid="product-stage">
      <div className="sim-board pointer-events-none absolute inset-0">{art}</div>

      {annotations}

      {/* LED illumination: warm cast on the board, bloom and lens hotspot. Compositor-only opacity. */}
      <span
        aria-hidden="true"
        data-testid="sim-led"
        data-lit={isLedLit(state.phase)}
        className="sim-led pointer-events-none absolute block"
        style={{ left: `${LED.left}%`, top: `${LED.top}%` }}
      >
        <span className="absolute top-0 left-0 block size-[34cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,170,70,0.22)_0%,rgba(255,130,40,0.08)_38%,transparent_70%)]" />
        <span className="absolute top-0 left-0 block size-[9cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,226,160,0.95)_0%,rgba(255,170,70,0.7)_24%,rgba(255,120,40,0.22)_54%,transparent_72%)] mix-blend-screen" />
        <span className="absolute top-0 left-0 block h-[0.9cqw] w-[1.4cqw] -translate-x-1/2 -translate-y-1/2 rounded-[1px] bg-[#fff3da]" />
      </span>

      {/* NFC field rings spreading from the touch zone, restarted on every tap via the cycle key. */}
      {showRings ? (
        <span
          key={state.cycle}
          aria-hidden="true"
          className="pointer-events-none absolute block"
          style={{
            left: `${FIELD.left}%`,
            top: `${FIELD.top}%`,
            transform: `rotate(${PRESENTATION_ROTATION_DEG}deg) scaleY(${PRESENTATION_FORESHORTEN})`,
          }}
        >
          {[0, 160, 320].map((delay) => (
            <span
              key={delay}
              className="sim-ring absolute top-0 left-0 block size-[36cqw] rounded-[22%] border border-accent-gold/60"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      ) : null}

      {/* Simulated phone system prompt. Not a link and not focusable. */}
      <div
        aria-hidden="true"
        data-testid="sim-notification"
        className="sim-notification theme-dark absolute top-[2%] left-1/2 z-10 w-[min(calc(100vw-40px),340px)] -translate-x-1/2"
      >
        <div className="flex items-start gap-3 rounded-[14px] border border-border-subtle bg-bg-surface-hover px-3.5 py-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)]">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[9px] bg-gold-fill text-on-gold">
            <Nfc className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="mono-label text-[10px] text-text-secondary">{t("Thẻ NFC · bây giờ", "NFC card · now")}</span>
              <span className="mono-label rounded-[3px] border border-accent-gold/50 px-1.5 py-px text-[9px] text-accent-gold">
                {t("Mô phỏng", "Simulation")}
              </span>
            </span>
            <span className="mt-1 block text-[14px] leading-snug font-semibold text-text-primary">
              {t("Mở", "Open")} “{DEMO_TAP_URL}”
            </span>
            <span className="block text-[13px] leading-snug text-text-secondary">{t("Chạm để mở trong trình duyệt", "Tap to open in the browser")}</span>
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={trigger}
        aria-label={t("Chạm vào thẻ để thử NFC (mô phỏng)", "Tap the card to try NFC (simulation)")}
        aria-describedby="nfc-sim-note"
        data-testid="product-trigger"
        className="sim-trigger absolute inset-[14%_8%_15%_8%] cursor-pointer rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-gold"
      />
    </div>
  );
}

/** Screen-reader status for the simulation result. */
export function SimulationStatus() {
  const { state } = useSim();
  const t = useT();
  return (
    <p className="sr-only" aria-live="polite" data-testid="sim-status">
      {state.phase === "notify"
        ? t(
            `Mô phỏng: điện thoại nhận thẻ NFC và đề xuất mở ${DEMO_TAP_URL}. Không có điều hướng thật.`,
            `Simulation: the phone detects the NFC card and offers to open ${DEMO_TAP_URL}. Nothing is really opened.`,
          )
        : ""}
    </p>
  );
}
