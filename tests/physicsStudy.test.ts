import { describe, it, expect } from "vitest";
import { integrate, compare, checkSeries, matchesRecipe, reduction } from "../services/solvers/study";
import recipe from "../samples/jacket-lift.cad.json";

describe("transient and solid review guards", () => {
  const rows = [
    { t: 0, fx: -1, fy: 0, pMax: 2 },
    { t: 0.25, fx: 1, fy: 2, pMax: 5 },
    { t: 1, fx: 5, fy: -1, pMax: 1 },
  ];
  it("integrates nonuniform signed solver steps rather than screen time or uniform spacing", () => {
    expect(integrate(rows, "fx")).toBeCloseTo(2.25, 10);
    expect(integrate(rows, "fy")).toBeCloseTo(0.625, 10);
    expect(checkSeries(rows)).toEqual({
      peak: Math.hypot(5, -1),
      peakTime: 1,
      pressure: 5,
      pressureTime: 0.25,
    });
  });
  it("rejects unordered or nonphysical timestamps and nonfinite solver values", () => {
    for (const t of [0, -1, Infinity, NaN])
      expect(() => checkSeries([rows[0]!, { ...rows[1]!, t }])).toThrow();
    expect(() => checkSeries([{ ...rows[1]!, fx: NaN }, rows[2]!])).toThrow();
  });
  it("does not certify convergence or report percentages with a zero denominator", () => {
    expect(compare(70, 100)).toBeCloseTo(30);
    expect(compare(-99, -100)).toBeCloseTo(1);
    expect(compare(150, 0)).toBeNull();
    expect(reduction([10, 11, 11.5])).toBe(true);
    expect(reduction([10, 14, 12])).toBe(false);
    expect(reduction([10, 12])).toBeNull();
  });
  it("ties the case to the entire exact fictional recipe, independently of JSON property ordering", () => {
    expect(matchesRecipe(recipe, { ...recipe, baseBay: [22, 23] })).toBe(false);
    expect(matchesRecipe(recipe, { ...recipe, braceWall: 0.03 })).toBe(false);
    expect(matchesRecipe(recipe, { ...recipe, fictional: false })).toBe(false);
    expect(matchesRecipe(recipe, Object.fromEntries(Object.entries(recipe).reverse()))).toBe(true);
  });
});
