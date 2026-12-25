import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parsePhysics } from "../src/viewer/lab/physicsData";
import { cases } from "../services/solvers/study";
import { readDesign } from "../src/viewer/lab/design";
const recipe = readDesign(new URLSearchParams()).cad.recipe;
const load = (kind: string) => JSON.parse(readFileSync(`samples/physics/${kind}.physics.json`, "utf8"));
describe("recorded fine-mesh solutions", () => {
  for (const kind of cases)
    it(`accepts ${kind} only against its own geometry and case`, () => {
      const raw = load(kind);
      const data = parsePhysics(raw, recipe, kind);
      expect(data.result.level).toBe("fine");
      expect(data.convergence.map((v) => v.level)).toEqual(["coarse", "medium", "fine"]);
      expect(() => parsePhysics(raw, { ...recipe, legWall: 0.06 })).toThrow(/Stale/);
      raw.fictional = false;
      expect(() => parsePhysics(raw, recipe)).toThrow(/Incomplete/);
    });
  it("rejects an unbalanced joint and invalid connectivity", () => {
    const raw = load("joint");
    raw.result.cases[1].reactionNm[1] = 0;
    expect(() => parsePhysics(raw, recipe)).toThrow(/residual|balance/);
    raw.surface.triangles[0][0] = 9e8;
    expect(() => parsePhysics(raw, recipe)).toThrow(/connectivity/);
  });
  it("rejects mixed studies, changed loading, unbalanced pressure and unsupported comparison rows", () => {
    const raw = load("offshore");
    raw.convergence[1].speedMps = 2;
    expect(() => parsePhysics(raw, recipe)).toThrow(/controls/);
    raw.convergence[1].speedMps = 1.8;
    raw.result.history[0].meanUnderPressurePa += 70;
    expect(() => parsePhysics(raw, recipe)).toThrow(/pressure/);
    delete raw.convergence[0].observed;
    expect(() => parsePhysics(raw, recipe)).toThrow(/comparison/);
  });
  it("rejects a partial trace, water loss, a shifted impulse or a missing solid mask", () => {
    const raw = load("impact");
    raw.result.frames[0].p.pop();
    expect(() => parsePhysics(raw, recipe)).toThrow(/dimensions/);
    raw.result.frames[0].p.push(0);
    raw.result.impulse.x += 100;
    expect(() => parsePhysics(raw, recipe)).toThrow(/impulse/);
    raw.result.history.pop();
    expect(() => parsePhysics(raw, recipe)).toThrow(/window/);
    raw.result.conservation.maxRelativeError = 0.1;
    expect(() => parsePhysics(raw, recipe)).toThrow(/balance/);
  });
});
