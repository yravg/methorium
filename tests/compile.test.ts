import { describe, expect, it } from "vitest";
import { compile, type Finding } from "../src/core";
import { parsed, rawSample } from "./helpers";

const codes = (f: Finding[]) => f.map((x) => x.code);
const errors = (f: Finding[]) => f.filter((x) => x.severity === "error");

describe("compile", () => {
  it("compiles the sample with no errors and a passing set-down", () => {
    const { findings } = compile(parsed());
    expect(errors(findings)).toEqual([]);
    expect(codes(findings)).toContain("set-down-in-tolerance");
  });

  it("is deterministic and does not mutate its input", () => {
    const p = parsed();
    const before = JSON.stringify(p);
    const a = JSON.stringify(compile(p));
    const b = JSON.stringify(compile(p));
    expect(a).toBe(b);
    expect(JSON.stringify(p)).toBe(before);
  });

  it("lays steps end to end; timeline end is the last step end", () => {
    const { timeline } = compile(parsed());
    timeline.steps.forEach((s, i) => {
      expect(s.end).toBeGreaterThan(s.start);
      if (i > 0) expect(s.start).toBe(timeline.steps[i - 1]!.end);
    });
    expect(timeline.duration).toBe(timeline.steps.at(-1)!.end);
  });

  it("keeps procedure minutes and motion time at pace; the planner only adds still time", () => {
    const { timeline } = compile(parsed());
    expect(timeline.procedureDuration).toBe(350);
    const raw = rawSample();
    for (const s of timeline.steps) {
      const step = raw.steps.find((x: { id: string }) => x.id === s.id);
      expect(s.motionEnd - s.motionStart).toBeCloseTo(step.duration * 0.18, 9);
    }
    const s3 = timeline.steps.find((s) => s.id === "s3")!;
    expect(s3.procEnd - s3.procStart).toBe(25);
    expect(s3.holdEnd - s3.motionEnd).toBeCloseTo(10 * 0.18, 9);
    const motion = timeline.steps.reduce((a, s) => a + (s.motionEnd - s.motionStart), 0);
    expect(motion).toBeCloseTo(340 * 0.18, 9);
    expect(timeline.duration).toBeGreaterThan(350 * 0.18);
  });

  it("a step pace changes screen time only, never the order", () => {
    const raw = rawSample();
    raw.steps[1].pace = 0.05;
    const base = compile(parsed()).timeline;
    const fast = compile(parsed(raw)).timeline;
    expect(fast.steps.map((s) => s.id)).toEqual(base.steps.map((s) => s.id));
    expect(fast.duration).toBeLessThan(base.duration);
    expect(fast.procedureDuration).toBe(base.procedureDuration);
  });

  it("carries assumed values into the timeline", () => {
    const { timeline } = compile(parsed());
    expect(timeline.assumed).toContain("jacket.mass");
    expect(timeline.assumed).toContain("slings.mass");
  });

  it("emits one caption per step, numbered", () => {
    const { timeline } = compile(parsed());
    expect(timeline.captions).toHaveLength(timeline.steps.length);
    expect(timeline.captions[4]!.text).toBe("5 · Slew 90° to installation side");
  });

  it("gives a finding, not an exception, for an action the asset does not support", () => {
    const raw = rawSample();
    raw.steps[4].actor = "barge";
    const { findings } = compile(parsed(raw));
    expect(findings).toContainEqual(expect.objectContaining({ code: "action-not-supported", stepId: "s5" }));
  });

  it("gives a finding for an unknown actor", () => {
    const raw = rawSample();
    raw.steps[0].actor = "tug";
    expect(codes(compile(parsed(raw)).findings)).toContain("unknown-actor");
  });

  it("flags slewing a rigged load that is still on the barge", () => {
    const raw = rawSample();
    raw.steps = raw.steps.filter((s: { id: string }) => !["s3", "s4"].includes(s.id));
    expect(codes(compile(parsed(raw)).findings)).toContain("slew-with-landed-load");
  });

  it("flags sailing the barge away with the jacket rigged but not lifted", () => {
    const raw = rawSample();
    raw.steps = raw.steps.filter((s: { id: string }) => s.id !== "s3");
    expect(codes(compile(parsed(raw)).findings)).toContain("sail-with-rigged-load");
  });

  it("reports a set-down miss with the distance", () => {
    const raw = rawSample();
    raw.site.target.x = -102;
    const f = compile(parsed(raw)).findings.find((x) => x.code === "set-down-out-of-tolerance");
    expect(f?.message).toContain("2.00 m");
  });

  it("clamps a lower below the seabed and says so", () => {
    const raw = rawSample();
    raw.steps[6].toElevation = -60;
    const { findings } = compile(parsed(raw));
    expect(codes(findings)).toContain("below-seabed");
  });

  it("flags hook load above crane SWL", () => {
    const raw = rawSample();
    raw.actors.jacket.params.mass = 3000;
    expect(codes(compile(parsed(raw)).findings)).toContain("over-swl");
  });

  it("flags slings shorter than the lift-point offset", () => {
    const raw = rawSample();
    raw.actors.slings.params.slingLength = 5;
    expect(codes(compile(parsed(raw)).findings)).toContain("slings-too-short");
  });

  it("flags hoisting into the boom tip", () => {
    const raw = rawSample();
    raw.steps[9].by = 200;
    expect(codes(compile(parsed(raw)).findings)).toContain("hook-two-block");
  });

  it("refuses to release rigging while the load still hangs", () => {
    const raw = rawSample();
    raw.steps = raw.steps.filter((s: { id: string }) => s.id !== "s8");
    expect(codes(compile(parsed(raw)).findings)).toContain("release-load-hanging");
  });

  it("flags attaching when the hook is not over the load", () => {
    const raw = rawSample();
    raw.actors.hlv.params.crane.initialSlew = 60;
    expect(codes(compile(parsed(raw)).findings)).toContain("hook-not-over-load");
  });
});
