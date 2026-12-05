import type { Timeline } from "../timeline";
import type { Seconds } from "../units";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./thresholds";
import { readingSeconds } from "./text";
import type { PacingPlan, PlanMotion, PlanText } from "./types";

/** Frame rate the pacing checks assume for gap tolerances. Capture will set its own later. */
export const PACING_FPS = 30;

export interface StepTimingInput {
  /** Caption text shown for the step. */
  caption: string;
  /** Screen seconds of motion (procedure minutes times pace). */
  motionSeconds: Seconds;
  /** Screen seconds the author asked to hold after the motion (hoist `hold`). */
  holdSeconds: Seconds;
  /** The end state of the motion is the point of the step (attach, set-down, release). */
  outcome: boolean;
  /** Measured speech of the Step's voice-over clip, first word to end. Absent when the Step is silent. */
  narrationSeconds?: Seconds;
  /** Time from the cut to the first word (at least the clip's own lead-in). */
  narrationStart?: Seconds;
}

export interface StepTiming {
  /** Still time after the shot starts and before the motion starts. */
  leadIn: Seconds;
  motionSeconds: Seconds;
  /** Still time after the motion ends and before the next shot. Hold and settle share this time. */
  tail: Seconds;
  /** Screen length of the shot. */
  length: Seconds;
}

/**
 * Shot planner for one Step. It adds screen time and never shortens a motion:
 * lead-in before the motion, settle (or the author's hold, if longer) after it,
 * and enough total length to read the caption and to hear the whole voice-over with
 * its tail. Pace is not touched.
 */
export function planStepTiming(input: StepTimingInput, cfg: Thresholds = DEFAULT_THRESHOLDS): StepTiming {
  const leadIn = cfg.preRollSeconds;
  const settle = input.outcome ? cfg.settleOutcomeSeconds : cfg.settleSeconds;
  const tail = Math.max(input.holdSeconds, settle);
  const caption: PlanText = { id: "c", role: "caption", text: input.caption, start: 0, end: 0 };
  const reading = readingSeconds(caption, cfg, "target");
  const audio =
    input.narrationSeconds === undefined
      ? 0
      : (input.narrationStart ?? cfg.narrationLeadInSeconds) + input.narrationSeconds + cfg.voiceOverTailSeconds;
  const length = Math.max(leadIn + input.motionSeconds + tail, reading, audio, cfg.minShotSeconds);
  return { leadIn, motionSeconds: input.motionSeconds, tail: length - leadIn - input.motionSeconds, length };
}

/**
 * How long a caption stays up in a shot of the given span. Text left on screen past
 * `maxTextSeconds` gets re-read, so a long shot's caption is taken down early, leaving at
 * least the pause gap before the next caption so it does not read as a flicker.
 */
export function captionWindow(start: Seconds, end: Seconds, cfg: Thresholds = DEFAULT_THRESHOLDS): { start: Seconds; end: Seconds } {
  if (end - start <= cfg.maxTextSeconds) return { start, end };
  const capped = start + cfg.maxTextSeconds;
  return { start, end: end - capped < cfg.pauseGapSeconds ? end - cfg.pauseGapSeconds : capped };
}

/**
 * The pacing view of a Timeline: one Shot per Step (the camera is fixed in the current
 * Styles, so the caption change is the cut), one Motion per Step, captions as texts.
 * Actor labels and the HUD are persistent identification, not timed text, and are left out.
 */
export function buildPacingPlan(tl: Timeline): PacingPlan {
  const motions: PlanMotion[] = tl.steps.map((s) => ({
    id: `m-${s.id}`,
    shotId: s.id,
    kind: "actor",
    subject: s.actor,
    start: s.motionStart,
    end: s.motionEnd,
    ...(s.outcome ? { outcome: true } : {}),
  }));
  return {
    id: tl.procedureId,
    fps: PACING_FPS,
    duration: tl.duration,
    shots: tl.steps.map((s, i) => ({
      id: s.id,
      start: s.start,
      end: s.end,
      ...(i > 0 ? { transitionIn: { kind: "cut" as const, duration: 0 } } : {}),
    })),
    texts: tl.captions.map((c) => ({ id: `cap-${c.stepId}`, role: "caption" as const, text: c.text, start: c.start, end: c.end })),
    motions,
    narration: tl.narration.map((n) => ({
      id: `n-${n.stepId}`,
      shotId: n.stepId,
      text: n.spoken,
      start: n.speechStart,
      durationSeconds: n.speechSeconds,
      durationSource: "measured" as const,
    })),
  };
}
