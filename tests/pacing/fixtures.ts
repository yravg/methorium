import type { PacingPlan, RuleResult, RuleId } from "../../src/core/pacing/types";

/** Three 6 s shots at 25 fps, hard cuts, every rule satisfied. */
export function goodPlan(): PacingPlan {
  return {
    id: "good",
    fps: 25,
    duration: 18,
    shots: [
      { id: "a", start: 0, end: 6 },
      { id: "b", start: 6, end: 12, transitionIn: { kind: "cut", duration: 0 } },
      { id: "c", start: 12, end: 18, transitionIn: { kind: "cut", duration: 0 } },
    ],
    texts: [
      { id: "ca", role: "caption", text: "Lift the jacket clear of the barge", start: 0, end: 6 },
      { id: "cb", role: "caption", text: "Slew to the installation side", start: 6, end: 12 },
      { id: "cc", role: "caption", text: "Lower to the seabed", start: 12, end: 18 },
    ],
    motions: [
      { id: "ma", shotId: "a", kind: "actor", subject: "jacket", start: 0.6, end: 3.5 },
      { id: "mb", shotId: "b", kind: "actor", subject: "crane", start: 6.6, end: 10 },
      { id: "mc", shotId: "c", kind: "actor", subject: "jacket", start: 12.6, end: 16, outcome: true },
    ],
    narration: [{ id: "na", shotId: "a", text: "The crane lifts the jacket clear.", start: 0.4, durationSeconds: 4, durationSource: "measured" }],
  };
}

export function clone<T>(v: T): T {
  return structuredClone(v);
}

export function ids(results: RuleResult[]): string[] {
  return results.map((r) => `${r.ruleId}:${r.severity}`);
}

export function find(results: RuleResult[], ruleId: RuleId): RuleResult | undefined {
  return results.find((r) => r.ruleId === ruleId);
}
