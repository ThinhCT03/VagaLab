import { describe, expect, it } from "vitest";
import {
  REDUCED_NOTIFY_MS,
  TIMELINE,
  initialSimState,
  isLedLit,
  phaseDuration,
  simReducer,
  type SimState,
} from "../../src/components/landing/nfc-simulation";

function runToIdle(start: SimState): string[] {
  const phases: string[] = [start.phase];
  let state = start;
  for (let i = 0; i < 10 && state.phase !== "idle"; i++) {
    state = simReducer(state, { type: "advance", cycle: state.cycle });
    phases.push(state.phase);
  }
  return phases;
}

describe("NFC simulation state machine", () => {
  it("runs press → field → notify → settle → idle", () => {
    const started = simReducer(initialSimState, { type: "trigger", reducedMotion: false });
    expect(started).toEqual({ phase: "press", cycle: 1, reducedMotion: false });
    expect(runToIdle(started)).toEqual(["press", "field", "notify", "settle", "idle"]);
  });

  it("keeps the whole interaction short", () => {
    const total = Object.values(TIMELINE).reduce((sum, step) => sum + step.ms, 0);
    expect(total).toBeGreaterThan(2000);
    expect(total).toBeLessThan(5000);
  });

  it("restarts on a repeated trigger and ignores stale timers", () => {
    let state = simReducer(initialSimState, { type: "trigger", reducedMotion: false });
    state = simReducer(state, { type: "advance", cycle: 1 });
    state = simReducer(state, { type: "advance", cycle: 1 });
    expect(state.phase).toBe("notify");

    state = simReducer(state, { type: "trigger", reducedMotion: false });
    expect(state).toMatchObject({ phase: "press", cycle: 2 });
    // A timer scheduled during cycle 1 must not advance cycle 2.
    expect(simReducer(state, { type: "advance", cycle: 1 })).toBe(state);
  });

  it("jumps straight to the result with reduced motion and returns to idle", () => {
    const started = simReducer(initialSimState, { type: "trigger", reducedMotion: true });
    expect(started.phase).toBe("notify");
    expect(phaseDuration(started)).toBe(REDUCED_NOTIFY_MS);
    expect(runToIdle(started)).toEqual(["notify", "idle"]);
  });

  it("is inert while idle", () => {
    expect(phaseDuration(initialSimState)).toBeNull();
    expect(simReducer(initialSimState, { type: "advance", cycle: 0 })).toBe(initialSimState);
  });

  it("lights the LED only during field and notify", () => {
    expect(["idle", "press", "field", "notify", "settle"].filter((p) => isLedLit(p as SimState["phase"]))).toEqual([
      "field",
      "notify",
    ]);
  });
});
