import type { Seconds } from "../units";
export type { Seconds };

import type { Severity } from "../timeline";

export type TransitionKind = "cut" | "dissolve" | "dip";

/**
 * Boundary transition into a shot. A transition of duration d at the boundary
 * between shot A and shot B is a symmetric crossfade: d/2 is taken from the end
 * of A and d/2 from the start of B. A hard cut has duration 0.
 */
export interface Transition {
  kind: TransitionKind;
  duration: Seconds;
}

export interface PlanShot {
  id: string;
  start: Seconds;
  end: Seconds;
  /** Transition at the start of this shot. Absent for the first shot. */
  transitionIn?: Transition;
}

export type TextRole = "caption" | "label" | "callout" | "hud";

export interface PlanText {
  id: string;
  role: TextRole;
  text: string;
  start: Seconds;
  end: Seconds;
  /** Label that introduces an object for the first time. Gets extra reading time. */
  firstAppearance?: boolean;
  /** Author-set extra reading time for unfamiliar terms or long figures. */
  extraReadSeconds?: Seconds;
  /** Caption repeats the narration of its shot. Enables the caption/narration sync check. */
  mirrorsNarration?: boolean;
}

export type MotionKind = "camera" | "actor";

export interface PlanMotion {
  id: string;
  shotId: string;
  kind: MotionKind;
  /** What moves: an actor id or "camera". Used to count how many things a viewer must follow. */
  subject: string;
  start: Seconds;
  end: Seconds;
  /** The end state of this motion is the point of the shot (set-down, attach). Needs a longer settle. */
  outcome?: boolean;
}

export interface PlanNarration {
  id: string;
  shotId: string;
  text: string;
  start: Seconds;
  durationSeconds: Seconds;
  durationSource: "measured" | "estimated";
}

export interface PacingPlan {
  id: string;
  fps: number;
  duration: Seconds;
  shots: PlanShot[];
  texts: PlanText[];
  motions: PlanMotion[];
  narration: PlanNarration[];
}

export type RuleId =
  | "plan-invalid"
  | "shots-not-contiguous"
  | "shot-dwell"
  | "text-reading-time"
  | "text-too-long"
  | "text-too-many-characters"
  | "caption-overlap"
  | "caption-gap-flicker"
  | "caption-straddles-cut"
  | "caption-narration-sync"
  | "narration-outside-shot"
  | "narration-tail"
  | "narration-lead-in"
  | "narration-duration-estimated"
  | "motion-outside-shot"
  | "motion-cut-off"
  | "motion-settle"
  | "motion-pre-roll"
  | "motion-too-short"
  | "motion-under-transition"
  | "verify-probe-failed"
  | "verify-duration-mismatch"
  | "verify-audio-missing"
  | "verify-narration-clipped"
  | "verify-audio-at-cut"
  | "verify-audio-abrupt-end"
  | "verify-cut-unplanned"
  | "verify-cut-missing"
  | "verify-motion-at-cut"
  | "verify-stall-during-motion";

export type SubjectKind = "plan" | "shot" | "text" | "motion" | "narration" | "cut";

export interface RuleResult {
  ruleId: RuleId;
  severity: Severity;
  subject: { kind: SubjectKind; id: string };
  shotId?: string;
  /** Time on the final timeline the result points at. */
  at?: Seconds;
  message: string;
  measured?: number;
  limit?: number;
  unit?: "s" | "cps" | "wpm" | "chars" | "frames" | "dB" | "score";
  suggestion?: string;
}
