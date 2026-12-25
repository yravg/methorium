import { describe, it, expect } from "vitest";
import {
  solveDesign,
  linkProcedure,
  updateQuery,
  readDesign,
  takeoff,
  parseReview,
} from "../src/viewer/lab/design";
import { compileLinked } from "../src/core/linked";
import sample from "../samples/jacket-lift.seq.json";
import recipe from "../samples/jacket-lift.cad.json";

describe("Design → Simulation → Procedure", () => {
  it("drives the suspended load from the CAD take-off and retains exact edits on reload", () => {
    const a = readDesign(new URLSearchParams());
    const b = solveDesign({ ...recipe, legWall: 0.065 }, { ...a.sim.settings, daf: 1.32 });
    expect(b.cad.mass).toBeGreaterThan(a.cad.mass);
    const url = new URL("https://example.org/?style=blueprint");
    updateQuery(url, "sim", b);
    expect(url.searchParams.get("style")).toBe("blueprint");
    expect(readDesign(url.searchParams)).toEqual(b);
    const proc = linkProcedure(sample, b);
    const result = compileLinked(proc, b.cad, b.sim);
    expect(result.timeline.actors.jacket?.params).toMatchObject({ mass: b.cad.mass });
    expect(result.timeline.steps.length).toBe(10);
    expect(sample.actors.jacket.params.mass).toBe(1150);
    expect(takeoff(b.cad)).toContain("leg-1");
  });
  it("rejects tampered results, detects stale geometry and flags a deliberately low sling limit", () => {
    const a = readDesign(new URLSearchParams());
    const b = solveDesign(recipe, { ...a.sim.settings, slingLimit: 5 });
    const proc = linkProcedure(sample, b);
    expect(compileLinked(proc, b.cad, b.sim).findings.some((f) => f.code === "sim-sling-limit")).toBe(true);
    expect(parseReview(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect(() => parseReview({ ...b, sim: { ...b.sim, hookLoad: 1 } })).toThrow();
    expect(() => parseReview({ ...b, cad: { ...b.cad, mass: 100 } })).toThrow();
  });
});

import { readFields, sampleFields } from "../src/viewer/lab/solvers";
it("binds external results to the correct model and case, never to changed input", () => {
  const original = readDesign(new URLSearchParams());
  const fields = sampleFields(original)!;
  expect(fields.fea.members.length).toBe(44);
  expect(fields.flow.dragNPerM).toBeCloseTo(643.808, 2);
  expect(sampleFields(solveDesign(recipe, { ...original.sim.settings, current: 1.5 }))).toBeUndefined();
  expect(sampleFields(solveDesign({ ...recipe, legWall: 0.06 }, original.sim.settings))).toBeUndefined();
  expect(() => readFields(original, { ...fields, fea: { ...fields.fea, members: [] } })).toThrow();
});
