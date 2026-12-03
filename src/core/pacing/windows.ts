import type { PacingPlan, PlanShot, Seconds } from "./types";

export const EPS = 1e-6;

export interface CleanWindow {
  shot: PlanShot;
  /** First instant where only this shot is on screen. */
  start: Seconds;
  /** Last instant where only this shot is on screen. */
  end: Seconds;
}

/** Transition time is not dwell: each side of a crossfade loses half of its duration. */
export function cleanWindows(plan: PacingPlan): CleanWindow[] {
  return plan.shots.map((shot, i) => {
    const inHalf = (shot.transitionIn?.duration ?? 0) / 2;
    const outHalf = (plan.shots[i + 1]?.transitionIn?.duration ?? 0) / 2;
    return { shot, start: shot.start + inHalf, end: shot.end - outHalf };
  });
}
