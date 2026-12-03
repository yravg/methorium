import { describe, expect, it } from "vitest";
import { parseProcedure } from "../src/core";
import { rawSample } from "./helpers";

function issuesOf(raw: unknown): string[] {
  const r = parseProcedure(raw);
  return r.ok ? [] : r.issues.map((i) => `${i.path}: ${i.message}`);
}

describe("procedure schema", () => {
  it("accepts the sample jacket lift", () => {
    expect(issuesOf(rawSample())).toEqual([]);
  });

  it("fills defaults (assumed list, hoist hold)", () => {
    const raw = rawSample();
    delete raw.actors.barge.assumed;
    const r = parseProcedure(raw);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.procedure.actors.barge?.assumed).toEqual([]);
      const s10 = r.procedure.steps.find((s) => s.id === "s10");
      expect(s10?.action === "hoist" && s10.hold).toBe(0);
    }
  });

  it("rejects a procedure not marked fictional", () => {
    const raw = rawSample();
    raw.fictional = false;
    expect(issuesOf(raw).some((i) => i.startsWith("fictional"))).toBe(true);
  });

  it("rejects an unknown action", () => {
    const raw = rawSample();
    raw.steps[0].action = "teleport";
    expect(issuesOf(raw).length).toBeGreaterThan(0);
  });

  it("rejects zero and negative durations", () => {
    const raw = rawSample();
    raw.steps[0].duration = 0;
    raw.steps[1].duration = -5;
    const issues = issuesOf(raw);
    expect(issues.some((i) => i.startsWith("steps.0.duration"))).toBe(true);
    expect(issues.some((i) => i.startsWith("steps.1.duration"))).toBe(true);
  });

  it("rejects duplicate step ids", () => {
    const raw = rawSample();
    raw.steps[1].id = raw.steps[0].id;
    expect(issuesOf(raw)).toContain('steps.1.id: duplicate step id "s1"');
  });

  it("rejects unknown fields so typos do not pass silently", () => {
    const raw = rawSample();
    raw.steps[2].hieght = 5;
    expect(issuesOf(raw).length).toBeGreaterThan(0);
  });

  it("rejects ids that are not lower-case kebab", () => {
    const raw = rawSample();
    raw.steps[0].id = "Step 1";
    expect(issuesOf(raw).some((i) => i.startsWith("steps.0.id"))).toBe(true);
  });

  it("rejects wrong units", () => {
    const raw = rawSample();
    raw.units.length = "ft";
    expect(issuesOf(raw).some((i) => i.startsWith("units.length"))).toBe(true);
  });

  it("returns issues instead of throwing for non-objects", () => {
    for (const bad of [null, 42, "jacket", [], {}]) {
      const r = parseProcedure(bad);
      expect(r.ok).toBe(false);
    }
  });
});
