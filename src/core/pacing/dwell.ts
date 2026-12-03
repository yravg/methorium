import type { PacingPlan, PlanMotion, PlanNarration, PlanText } from "./types";
import type { Thresholds } from "./thresholds";
import { readingSeconds, type Level } from "./text";
import type { CleanWindow } from "./windows";

export type DwellPart = "floor" | "reading" | "audio" | "motion";

export interface Dwell {
  floor: number;
  reading: number;
  audio: number;
  motion: number;
  required: number;
  binding: DwellPart;
}

export function settleFor(motion: PlanMotion, cfg: Thresholds, level: Level): number {
  const target = motion.outcome ? cfg.settleOutcomeSeconds : cfg.settleSeconds;
  return level === "floor" ? target * cfg.errorFraction : target;
}

export function tailFor(cfg: Thresholds, level: Level): number {
  return level === "floor" ? cfg.tailWarnSeconds * cfg.errorFraction : cfg.tailWarnSeconds;
}

export function leadInFor(cfg: Thresholds, level: Level): number {
  return level === "floor" ? cfg.narrationLeadInSeconds * cfg.errorFraction : cfg.narrationLeadInSeconds;
}

export function textsStartingIn(plan: PacingPlan, win: CleanWindow): PlanText[] {
  return plan.texts.filter((t) => t.role !== "hud" && t.start >= win.shot.start && t.start < win.shot.end);
}

/**
 * Minimum seconds a shot must stay on screen (clean window length), the largest of:
 *   floor    fixed minimum for any shot
 *   reading  sum of reading time of the texts that appear in the shot
 *   audio    narration lead-in + narration length + tail
 *   motion   time until the last motion ends + its settle hold + 0.25 s per extra moving subject
 */
export function requiredDwell(
  plan: PacingPlan,
  win: CleanWindow,
  motions: PlanMotion[],
  narration: PlanNarration[],
  cfg: Thresholds,
  level: Level,
): Dwell {
  const floor = cfg.minShotSeconds;
  const reading = textsStartingIn(plan, win).reduce((sum, t) => sum + readingSeconds(t, cfg, level), 0);
  const audio = narration.reduce((m, n) => Math.max(m, leadInFor(cfg, level) + n.durationSeconds + tailFor(cfg, level)), 0);
  let motion = 0;
  if (motions.length > 0) {
    const subjects = new Set(motions.map((m) => m.subject)).size;
    const complexity = level === "target" ? (subjects - 1) * cfg.complexitySecondsPerExtraSubject : 0;
    const lastEnd = motions.reduce((m, x) => Math.max(m, x.end + settleFor(x, cfg, level)), 0);
    motion = Math.max(0, lastEnd - win.start) + complexity;
  }
  const parts: [DwellPart, number][] = [
    ["floor", floor],
    ["reading", reading],
    ["audio", audio],
    ["motion", motion],
  ];
  let binding: DwellPart = "floor";
  let required = 0;
  for (const [name, value] of parts) {
    if (value > required) {
      required = value;
      binding = name;
    }
  }
  return { floor, reading, audio, motion, required, binding };
}
