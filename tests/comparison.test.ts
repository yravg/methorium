import { describe, expect, it } from "vitest";
import { compareDesigns } from "../src/viewer/lab/comparison";
import { readDesign, solveDesign } from "../src/viewer/lab/design";

const base = readDesign(new URLSearchParams());
const limit = (slingLimit: number) => solveDesign(base.cad.recipe, { ...base.sim.settings, slingLimit });

describe("screening comparison", () => {
  it("changes the denominator without changing sling demand", () => {
    const { edits, rows } = compareDesigns(base, limit(400));
    expect(edits).toEqual([{ key: "slingLimit", from: 450, to: 400 }]);
    expect(rows[1]!.demand).toBe(Math.max(...base.sim.tensions));
    expect(rows[1]!.ratio * 100).toBeCloseTo(54.81);
    expect(rows[1]!.delta).toBeCloseTo(6.09);
    expect(rows[0]!.delta).toBe(0);
    expect(rows[2]!.delta).toBe(0);
  });
  it("keeps over-limit ratios and signed deltas against a custom baseline", () => {
    expect(compareDesigns(base, limit(200)).rows[1]!.ratio).toBeGreaterThan(1);
    expect(compareDesigns(limit(400), base).rows[1]!.delta).toBeCloseTo(-6.09);
  });
  it("counts individual CAD dimensions and screening edits", () => {
    const next = solveDesign({ ...base.cad.recipe, legWall: .065, topBay: [13, 12] },
      { ...base.sim.settings, current: 1 });
    const { edits, rows } = compareDesigns(base, next);
    expect(edits.map(e => e.key).sort()).toEqual(["current", "legWall", "topX"]);
    expect(rows[0]!.delta).not.toBe(0);
    expect(compareDesigns(next, next).edits).toEqual([]);
  });
});
