/**
 * Pure state machine for the feature playground. No timers, storage or DOM here: the client island
 * schedules "advance" and "clearNotice" events, and nothing typed by a visitor leaves memory.
 */
import { BIO_LIMITS, clampCodePoints, normalizeBioText } from "../../../../shared/bio-limits";
import { DEMO_PROFILE, type DemoProfile, type DestinationId, type FeatureId } from "./demo-data";

/** Redirect demo: lock screen → NFC prompt → browser loading the card URL → destination page. */
export type RedirectPhase = "idle" | "detect" | "loading" | "shown";

export type NoticeKind = "vcard" | "copy" | "call";

export type PlaygroundState = {
  feature: FeatureId;
  profile: DemoProfile;
  /** Destination chosen in the controls. */
  destination: DestinationId;
  redirect: {
    phase: RedirectPhase;
    /** Destination captured at tap time, so changing the choice mid-sequence cannot mix pages. */
    target: DestinationId;
    cycle: number;
    reducedMotion: boolean;
  };
  lost: boolean;
  notice: { kind: NoticeKind; cycle: number } | null;
};

export type PlaygroundEvent =
  | { type: "select"; feature: FeatureId }
  | { type: "setName"; value: string }
  | { type: "setRole"; value: string }
  | { type: "resetProfile" }
  | { type: "chooseDestination"; destination: DestinationId }
  | { type: "tap"; reducedMotion: boolean }
  | { type: "advance"; cycle: number }
  | { type: "setLost"; on: boolean }
  | { type: "notify"; kind: NoticeKind }
  | { type: "clearNotice"; cycle: number };

export const REDIRECT_TIMELINE = {
  detect: { next: "loading", ms: 900 },
  loading: { next: "shown", ms: 750 },
} as const satisfies Record<"detect" | "loading", { next: RedirectPhase; ms: number }>;

export const NOTICE_MS = 2600;

export const initialPlaygroundState: PlaygroundState = {
  feature: "profile",
  profile: DEMO_PROFILE,
  destination: "portfolio",
  redirect: { phase: "idle", target: "portfolio", cycle: 0, reducedMotion: false },
  lost: false,
  notice: null,
};

export function playgroundReducer(state: PlaygroundState, event: PlaygroundEvent): PlaygroundState {
  switch (event.type) {
    case "select":
      return event.feature === state.feature ? state : { ...state, feature: event.feature, notice: null };
    case "setName":
      return { ...state, profile: { ...state.profile, displayName: clampCodePoints(event.value, BIO_LIMITS.displayName.max) } };
    case "setRole":
      return { ...state, profile: { ...state.profile, role: clampCodePoints(event.value, BIO_LIMITS.role.max) } };
    case "resetProfile":
      return { ...state, profile: DEMO_PROFILE };
    case "chooseDestination":
      // A new choice is "saved online"; the next tap shows it. The card URL never changes.
      return {
        ...state,
        destination: event.destination,
        redirect: { ...state.redirect, phase: "idle", cycle: state.redirect.cycle + 1 },
      };
    case "tap":
      return {
        ...state,
        redirect: {
          phase: event.reducedMotion ? "shown" : "detect",
          target: state.destination,
          cycle: state.redirect.cycle + 1,
          reducedMotion: event.reducedMotion,
        },
      };
    case "advance": {
      const { phase, cycle } = state.redirect;
      if (event.cycle !== cycle || (phase !== "detect" && phase !== "loading")) return state;
      return { ...state, redirect: { ...state.redirect, phase: REDIRECT_TIMELINE[phase].next } };
    }
    case "setLost":
      return event.on === state.lost ? state : { ...state, lost: event.on, notice: null };
    case "notify": {
      // Calling is only offered on the recovery screen.
      if (event.kind === "call" && !state.lost) return state;
      return { ...state, notice: { kind: event.kind, cycle: (state.notice?.cycle ?? 0) + 1 } };
    }
    case "clearNotice":
      return state.notice?.cycle === event.cycle ? { ...state, notice: null } : state;
  }
}

/** Milliseconds until the redirect sequence advances, or null when it is waiting for the visitor. */
export function redirectStepMs(phase: RedirectPhase): number | null {
  return phase === "detect" || phase === "loading" ? REDIRECT_TIMELINE[phase].ms : null;
}

/** Inline validation the production editor would also apply. Empty optional role is fine. */
export function profileErrors(profile: DemoProfile): { displayName?: string } {
  return normalizeBioText(profile.displayName).length < BIO_LIMITS.displayName.min
    ? { displayName: "Tên hiển thị cần ít nhất 1 ký tự." }
    : {};
}

/**
 * Avatar initials, Vietnamese style: the given name is the last word, so “Trần Minh An” → “MA”.
 * A single word gives one letter. Returns an empty string for blank input.
 */
export function initialsOf(displayName: string): string {
  const words = normalizeBioText(displayName).split(/\s+/u).filter(Boolean);
  const picked = words.length > 1 ? words.slice(-2) : words;
  return picked
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase("vi");
}
