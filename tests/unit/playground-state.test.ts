import { describe, expect, it } from "vitest";
import { codePointLength } from "../../shared/bio-limits";
import { DEMO_PROFILE, FEATURES, destinationById, featureById } from "../../src/components/landing/playground/demo-data";
import {
  REDIRECT_TIMELINE,
  initialPlaygroundState,
  initialsOf,
  playgroundReducer,
  profileErrors,
  redirectStepMs,
  type PlaygroundEvent,
  type PlaygroundState,
} from "../../src/components/landing/playground/playground-state";

function run(events: PlaygroundEvent[], from: PlaygroundState = initialPlaygroundState): PlaygroundState {
  return events.reduce(playgroundReducer, from);
}

describe("playground demo data", () => {
  it("offers the four Basic features in order with their Vietnamese labels", () => {
    expect(FEATURES.map((f) => [f.index, f.label])).toEqual([
      ["01", "Danh thiếp số"],
      ["02", "Chuyển hướng"],
      ["03", "Chuyển khoản"],
      ["04", "Báo mất"],
    ]);
    expect(featureById("lost").label).toBe("Báo mất");
  });

  it("uses only reserved .example domains for fictional destinations", () => {
    for (const id of ["portfolio", "website", "social"] as const) {
      expect(destinationById(id).host).toMatch(/\.example$/);
    }
  });
});

describe("playground reducer", () => {
  it("starts on the profile with the demo values", () => {
    expect(initialPlaygroundState.feature).toBe("profile");
    expect(initialPlaygroundState.profile).toEqual(DEMO_PROFILE);
    expect(initialPlaygroundState.lost).toBe(false);
  });

  it("switches features and clears any transient notice", () => {
    const state = run([{ type: "notify", kind: "vcard" }, { type: "select", feature: "vietqr" }]);
    expect(state.feature).toBe("vietqr");
    expect(state.notice).toBeNull();
  });

  it("updates name and role and clamps them to the API limits in code points", () => {
    const state = run([
      { type: "setName", value: "Đ".repeat(75) },
      { type: "setRole", value: "ư".repeat(90) },
    ]);
    expect(codePointLength(state.profile.displayName)).toBe(60);
    expect(codePointLength(state.profile.role)).toBe(80);
  });

  it("resets to the demo profile", () => {
    const state = run([{ type: "setName", value: "Lê Thu" }, { type: "setRole", value: "" }, { type: "resetProfile" }]);
    expect(state.profile).toEqual(DEMO_PROFILE);
  });

  it("flags an empty display name, allows an empty role", () => {
    expect(profileErrors({ displayName: "   ", role: "" }).displayName).toBeDefined();
    expect(profileErrors({ displayName: "An", role: "" })).toEqual({});
  });

  it("runs the redirect sequence detect → loading → shown with the destination captured at tap", () => {
    let state = run([{ type: "chooseDestination", destination: "website" }, { type: "tap", reducedMotion: false }]);
    expect(state.redirect.phase).toBe("detect");
    expect(state.redirect.target).toBe("website");
    expect(redirectStepMs(state.redirect.phase)).toBe(REDIRECT_TIMELINE.detect.ms);

    state = run([{ type: "advance", cycle: state.redirect.cycle }], state);
    expect(state.redirect.phase).toBe("loading");
    state = run([{ type: "advance", cycle: state.redirect.cycle }], state);
    expect(state.redirect.phase).toBe("shown");
    expect(redirectStepMs(state.redirect.phase)).toBeNull();

    // Further advances do nothing once the page is shown.
    expect(run([{ type: "advance", cycle: state.redirect.cycle }], state)).toBe(state);
  });

  it("restarts on a repeated tap and ignores stale timer events", () => {
    const first = run([{ type: "tap", reducedMotion: false }, { type: "advance", cycle: 1 }]);
    expect(first.redirect.phase).toBe("loading");
    const again = run([{ type: "tap", reducedMotion: false }], first);
    expect(again.redirect.phase).toBe("detect");
    expect(run([{ type: "advance", cycle: first.redirect.cycle }], again)).toBe(again);
  });

  it("jumps straight to the destination with reduced motion", () => {
    const state = run([{ type: "tap", reducedMotion: true }]);
    expect(state.redirect.phase).toBe("shown");
    expect(redirectStepMs(state.redirect.phase)).toBeNull();
  });

  it("returns to the lock screen when a new destination is chosen, keeping the card URL", () => {
    const shown = run([{ type: "tap", reducedMotion: true }]);
    const changed = run([{ type: "chooseDestination", destination: "social" }], shown);
    expect(changed.redirect.phase).toBe("idle");
    expect(changed.destination).toBe("social");
    // A pending timer from the old sequence can no longer advance it.
    expect(run([{ type: "advance", cycle: shown.redirect.cycle }], changed)).toBe(changed);
  });

  it("toggles Lost mode and restores the previous profile untouched", () => {
    const edited = run([{ type: "setName", value: "Lê Thu" }, { type: "select", feature: "lost" }]);
    const lost = run([{ type: "setLost", on: true }], edited);
    expect(lost.lost).toBe(true);
    const restored = run([{ type: "setLost", on: false }], lost);
    expect(restored.lost).toBe(false);
    expect(restored.profile.displayName).toBe("Lê Thu");
  });

  it("only offers the simulated call while Lost is on", () => {
    expect(run([{ type: "notify", kind: "call" }]).notice).toBeNull();
    expect(run([{ type: "setLost", on: true }, { type: "notify", kind: "call" }]).notice?.kind).toBe("call");
  });

  it("clears a notice only for the matching cycle", () => {
    const one = run([{ type: "notify", kind: "copy" }]);
    const two = run([{ type: "notify", kind: "copy" }], one);
    expect(run([{ type: "clearNotice", cycle: one.notice?.cycle ?? -1 }], two).notice).not.toBeNull();
    expect(run([{ type: "clearNotice", cycle: two.notice?.cycle ?? -1 }], two).notice).toBeNull();
  });
});

describe("initialsOf", () => {
  it("uses the last two words, Vietnamese given-name order", () => {
    expect(initialsOf("Trần Minh An")).toBe("MA");
    expect(initialsOf("  lê   thu ")).toBe("LT");
    expect(initialsOf("Đạt")).toBe("Đ");
    expect(initialsOf("   ")).toBe("");
  });
});
