import { describe, expect, it } from "vitest";
import {
  DEFAULT_THRESHOLDS,
  buildPacingPlan,
  captionWindow,
  checkPacing,
  compile,
  decideGate,
  evaluate,
  planStepTiming,
  readingSeconds,
  procedureMinutesAt,
  type RuleResult,
} from "../../src/core";
import { parsed, rawSample } from "../helpers";

const errors = (r: RuleResult[]) => r.filter((x) => x.severity === "error");

describe("sample passes pacing", () => {
  const { timeline, pacing } = compile(parsed());

  it("has no pacing errors and no warnings", () => {
    expect(pacing).toEqual([]);
    expect(decideGate(pacing).status).toBe("pass");
  });

  it("tiles the timeline with one shot per step", () => {
    const plan = buildPacingPlan(timeline);
    expect(plan.shots).toHaveLength(timeline.steps.length);
    expect(plan.shots[0]!.start).toBe(0);
    expect(plan.shots.at(-1)!.end).toBe(timeline.duration);
  });

  it("would fail if the planner only laid steps end to end with no settle", () => {
    const plan = buildPacingPlan(timeline);
    for (const m of plan.motions) m.end = plan.shots.find((s) => s.id === m.shotId)!.end;
    const r = checkPacing(plan);
    expect(errors(r).length).toBeGreaterThanOrEqual(9);
    expect(r.every((x) => x.ruleId !== "plan-invalid")).toBe(true);
  });

  it("gives outcome steps (attach, set-down, release) the longer settle", () => {
    for (const s of timeline.steps) {
      const settle = s.end - s.motionEnd;
      const need = s.outcome ? DEFAULT_THRESHOLDS.settleOutcomeSeconds : DEFAULT_THRESHOLDS.settleSeconds;
      expect(settle).toBeGreaterThanOrEqual(need - 1e-9);
      expect(s.motionStart - s.start).toBeGreaterThanOrEqual(DEFAULT_THRESHOLDS.preRollSeconds - 1e-9);
    }
    expect(timeline.steps.filter((s) => s.outcome).map((s) => s.action).sort()).toEqual(["attach", "release", "set-down"]);
  });
});

describe("planStepTiming", () => {
  const base = { caption: "1 · Slew", motionSeconds: 3, holdSeconds: 0, outcome: false };

  it("adds lead-in and settle around the motion and never shortens it", () => {
    const t = planStepTiming(base);
    expect(t.leadIn).toBe(0.5);
    expect(t.motionSeconds).toBe(3);
    expect(t.length).toBeCloseTo(0.5 + 3 + 0.5, 9);
  });

  it("uses the author's hold when it is longer than the settle", () => {
    expect(planStepTiming({ ...base, holdSeconds: 1.8 }).length).toBeCloseTo(0.5 + 3 + 1.8, 9);
  });

  it("holds an outcome for a full second", () => {
    expect(planStepTiming({ ...base, outcome: true }).length).toBeCloseTo(0.5 + 3 + 1, 9);
  });

  it("stretches a short motion to the minimum shot length", () => {
    expect(planStepTiming({ ...base, motionSeconds: 0.3 }).length).toBe(DEFAULT_THRESHOLDS.minShotSeconds);
  });

  it("stretches a shot to give a long caption its reading time", () => {
    const caption = "7 · " + "Lower the jacket slowly through the splash zone and check the sling angles at every mark ".repeat(2);
    const t = planStepTiming({ ...base, caption });
    expect(t.length).toBeGreaterThan(0.5 + 3 + 0.5);
    const reading = readingSeconds({ id: "c", role: "caption", text: caption, start: 0, end: 1 }, DEFAULT_THRESHOLDS, "target");
    expect(t.length).toBeCloseTo(reading, 9);
  });
});

describe("captionWindow", () => {
  it("keeps the caption for the whole short shot", () => {
    expect(captionWindow(10, 15)).toEqual({ start: 10, end: 15 });
  });

  it("takes a caption down after 7 s in a long shot", () => {
    expect(captionWindow(0, 12)).toEqual({ start: 0, end: 7 });
  });

  it("does not leave a flicker-sized gap before the next caption", () => {
    const w = captionWindow(0, 7.2);
    expect(7.2 - w.end).toBeGreaterThanOrEqual(DEFAULT_THRESHOLDS.pauseGapSeconds - 1e-9);
  });
});

describe("pacing through compile", () => {
  it("long captions are removed from the evaluated scene after 7 s", () => {
    const { timeline } = compile(parsed());
    const s2 = timeline.steps.find((s) => s.id === "s2")!;
    expect(evaluate(timeline, s2.start + 1).caption?.text).toMatch(/^2 ·/);
    expect(evaluate(timeline, s2.start + 7.5).caption).toBeUndefined();
    expect(evaluate(timeline, timeline.duration).caption?.text).toMatch(/^10 ·/);
  });

  it("a very fast step pace is a warning, not an error", () => {
    const raw = rawSample();
    raw.steps[4].pace = 0.005;
    const { pacing } = compile(parsed(raw));
    expect(errors(pacing)).toEqual([]);
    expect(pacing.some((r) => r.ruleId === "motion-too-short")).toBe(true);
  });

  it("stays error-free across a range of paces", () => {
    for (const pace of [0.05, 0.1, 0.18, 0.4, 1]) {
      const raw = rawSample();
      raw.pace = pace;
      expect(errors(compile(parsed(raw)).pacing)).toEqual([]);
    }
  });

  it("is deterministic", () => {
    expect(JSON.stringify(compile(parsed()))).toBe(JSON.stringify(compile(parsed())));
  });
});

describe("procedure clock", () => {
  const { timeline } = compile(parsed());
  const N = 4000;

  it("never runs backwards and ends at the procedure duration", () => {
    let prev = -1;
    for (let i = 0; i <= N; i++) {
      const m = procedureMinutesAt(timeline, (timeline.duration * i) / N);
      expect(m).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = m;
    }
    expect(prev).toBeCloseTo(timeline.procedureDuration, 9);
  });

  it("stands still during lead-in and settle", () => {
    const s = timeline.steps[1]!;
    expect(procedureMinutesAt(timeline, s.start + 0.1)).toBe(s.procStart);
    expect(procedureMinutesAt(timeline, s.end - 0.1)).toBe(s.procEnd);
  });

  it("runs through a hoist hold", () => {
    const s = timeline.steps.find((x) => x.id === "s3")!;
    const mid = procedureMinutesAt(timeline, (s.motionEnd + s.holdEnd) / 2);
    expect(mid).toBeGreaterThan(s.procMotionEnd);
    expect(mid).toBeLessThan(s.procEnd);
  });
});
