/**
 * Pure state machine for the hero's simulated NFC tap. No timers or DOM here, so it is unit-testable.
 * Phases: idle → press → field (LED + field rings) → notify (simulated system prompt) → settle → idle.
 */

export type SimPhase = "idle" | "press" | "field" | "notify" | "settle";

export type SimState = {
  phase: SimPhase;
  /** Increments on every trigger; stale timer callbacks carry an older cycle and are ignored. */
  cycle: number;
  reducedMotion: boolean;
};

export type SimEvent = { type: "trigger"; reducedMotion: boolean } | { type: "advance"; cycle: number };

type Step = { next: SimPhase; ms: number };

export const TIMELINE: Readonly<Record<Exclude<SimPhase, "idle">, Step>> = {
  press: { next: "field", ms: 120 },
  field: { next: "notify", ms: 900 },
  notify: { next: "settle", ms: 2600 },
  settle: { next: "idle", ms: 450 },
};

/** Reduced motion: show the result immediately, hold it long enough to read, then return without animation. */
export const REDUCED_NOTIFY_MS = 4000;

export const initialSimState: SimState = { phase: "idle", cycle: 0, reducedMotion: false };

export function simReducer(state: SimState, event: SimEvent): SimState {
  switch (event.type) {
    case "trigger":
      return {
        phase: event.reducedMotion ? "notify" : "press",
        cycle: state.cycle + 1,
        reducedMotion: event.reducedMotion,
      };
    case "advance": {
      if (event.cycle !== state.cycle || state.phase === "idle") return state;
      if (state.reducedMotion) return { ...state, phase: "idle" };
      return { ...state, phase: TIMELINE[state.phase].next };
    }
  }
}

/** How long the current phase lasts before an "advance" event, or null when idle. */
export function phaseDuration(state: SimState): number | null {
  if (state.phase === "idle") return null;
  if (state.reducedMotion) return state.phase === "notify" ? REDUCED_NOTIFY_MS : 0;
  return TIMELINE[state.phase].ms;
}

/** True while the simulated LED should read as lit (also used for accessible status text). */
export function isLedLit(phase: SimPhase): boolean {
  return phase === "field" || phase === "notify";
}
