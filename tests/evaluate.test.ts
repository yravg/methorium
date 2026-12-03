import { describe, expect, it } from "vitest";
import { compile, evaluate, type Timeline } from "../src/core";
import { parsed } from "./helpers";

const timeline: Timeline = compile(parsed()).timeline;
const SAMPLES = 2000;
const times = Array.from({ length: SAMPLES + 1 }, (_, i) => (timeline.duration * i) / SAMPLES);

describe("evaluate", () => {
  it("starts with the jacket standing on the barge deck", () => {
    const s = evaluate(timeline, 0);
    expect(s.loads.jacket?.support).toBe("carrier");
    expect(s.loads.jacket?.base.y).toBe(5);
    expect(s.loads.jacket?.base.x).toBe(s.barges.barge?.x);
    expect(s.step?.id).toBe("s1");
  });

  it("ends with the jacket on the seabed at the target and the slings off", () => {
    const s = evaluate(timeline, timeline.duration);
    const j = s.loads.jacket!;
    expect(j.support).toBe("fixed");
    expect(j.base.y).toBe(-timeline.site.waterDepth);
    expect(Math.hypot(j.base.x - timeline.site.target.x, j.base.z - timeline.site.target.z)).toBeLessThan(0.5);
    expect(s.rigging.slings?.mode).toBe("hook");
    expect(s.cranes.hlv?.hookLoad).toBe(0);
  });

  it("never puts the jacket below the seabed", () => {
    for (const t of times) {
      expect(evaluate(timeline, t).loads.jacket!.base.y).toBeGreaterThanOrEqual(-timeline.site.waterDepth - 1e-9);
    }
  });

  it("keeps every lift point within sling length of the hook while rigged", () => {
    const sling = timeline.actors.slings;
    if (sling?.asset !== "rigging.sling-4") throw new Error("sample needs slings");
    for (const t of times) {
      const s = evaluate(timeline, t);
      const r = s.rigging.slings!;
      if (r.mode !== "load") continue;
      for (const e of r.ends) {
        const d = Math.hypot(e.x - r.hook.x, e.y - r.hook.y, e.z - r.hook.z);
        expect(d).toBeLessThanOrEqual(sling.params.slingLength + 1e-6);
      }
    }
  });

  it("is continuous: no jump between close samples", () => {
    let prev = evaluate(timeline, 0);
    for (const t of times.slice(1)) {
      const s = evaluate(timeline, t);
      const a = prev.loads.jacket!.base;
      const b = s.loads.jacket!.base;
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(2);
      expect(Math.abs(s.cranes.hlv!.hookElevation - prev.cranes.hlv!.hookElevation)).toBeLessThan(2);
      prev = s;
    }
  });

  it("shows hook load only while the jacket hangs", () => {
    const s3 = timeline.steps.find((s) => s.id === "s3")!;
    expect(evaluate(timeline, s3.start - 0.01).cranes.hlv!.hookLoad).toBe(0);
    expect(evaluate(timeline, s3.end).cranes.hlv!.hookLoad).toBe(1175);
  });

  it("slews the hanging jacket along an arc at constant radius", () => {
    const s5 = timeline.steps.find((s) => s.id === "s5")!;
    for (let i = 0; i <= 20; i++) {
      const s = evaluate(timeline, s5.start + ((s5.end - s5.start) * i) / 20);
      const j = s.loads.jacket!.base;
      expect(Math.hypot(j.x - -60, j.z - 0)).toBeCloseTo(40, 6);
    }
  });

  it("clamps time outside the timeline", () => {
    expect(evaluate(timeline, -5)).toEqual(evaluate(timeline, 0));
    expect(evaluate(timeline, timeline.duration + 10)).toEqual(evaluate(timeline, timeline.duration));
  });
});
