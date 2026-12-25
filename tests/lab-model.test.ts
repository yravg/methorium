import { describe, expect, it } from "vitest";
import { basis, frame, legIndex, slingDirection, stressColor } from "../src/viewer/lab/modelMath";

import { draw, type Cad } from "../src/viewer/lab/modelDrawing";

const lifts = [[-6, -4], [6, -4], [6, 4], [-6, 4]].map(([x, z]) => ({ x: x!, y: 44, z: z! }));
const feet = lifts.map(({ x, z }) => ({ x: 2 * x, y: 0, z: 2 * z }));

describe("lab orthographic inspector", () => {
  it("projects Y up in front and Z south in plan, retaining depth", () => {
    const p = { x: 2, y: 3, z: 4 };
    expect(basis(0, 0)(p)).toEqual({ x: 2, y: -3, z: 4 });
    const plan = basis(0, Math.PI / 2)(p);
    expect(plan.y).toBeCloseTo(4);
    expect(plan.z).toBeCloseTo(3);
  });
  it("centres the projected extent and fits every point on narrow or wide screens", () => {
    for (const [w, h] of [[170, 330], [1200, 700]] as const) {
      const ps = [...lifts, ...feet].map(basis(0.64, 0.41));
      const { x, y, scale } = frame(ps, w, h);
      const xs = ps.map(p => (p.x - x) * scale), ys = ps.map(p => (p.y - y) * scale);
      expect(Math.max(...xs)).toBeCloseTo(-Math.min(...xs));
      expect(Math.max(...ys)).toBeCloseTo(-Math.min(...ys));
      expect(Math.max(Math.max(...xs) * 2 / w, Math.max(...ys) * 2 / h)).toBeCloseTo(1);
    }
  });
  it("matches reversed and split legs by position, ignoring rings and braces", () => {
    const parts = [[lifts[3]!, feet[3]!], [feet[1]!, lifts[1]!], [feet[0]!, feet[1]!],
      [feet[3]!, lifts[0]!], [feet[2]!, { x: 9, y: 22, z: 6 }], [feet[0]!, lifts[0]!]] as const;
    expect(parts.map(([a, b]) => legIndex(a, b, lifts))).toEqual([3, 1, -1, -1, 2, 0]);
  });
  it("directs sling loads towards the common hook, not straight up", () => {
    const dirs = lifts.map(p => slingDirection(p, 24));
    for (const [i, d] of dirs.entries()) {
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
      expect(d.x * 24 + lifts[i]!.x).toBeCloseTo(0);
      expect(d.z * 24 + lifts[i]!.z).toBeCloseTo(0);
      expect(d.y).toBeGreaterThan(0);
    }
  });
  it("uses a common scale for all legs, including zero load", () => {
    expect(stressColor(0, 0)).toEqual(stressColor(0, 20));
    expect(stressColor(10, 20)).toEqual(stressColor(20, 40));
    expect(stressColor(10, 20)).not.toEqual(stressColor(20, 20));
  });
});

describe("lab inspection overlays", () => {
  const cad: Cad = {
    recipe: { height: 44, baseBay: [24,16], mudmat: 6, matThickness: .055, density: 7.85, slingLength: 24 },
    cog: { x: 0, y: 19.2, z: 0 }, liftPoints: lifts,
    members: [3, 0, 2, 1].map(i => ({ id: `tube-${i}`, a: lifts[i]!, b: feet[i]!, diameter: 1.6, wall: .055 })),
  };
  const sim = { stressMPa: [2, 4, 6, 8], tensions: [101, 102, 103, 104] };
  const view = { yaw: 0, pitch: Math.PI / 2, zoom: 1, dx: 0, dy: 0, exploded: false };
  it("resolves stresses and loads even if members are reordered and reversed", () => {
    const svg = draw(cad,sim,view,650,500,"fixture-");
    for (const [member, mpa] of [8,2,6,4].entries()) {
      const gradient = svg.split(`id="fixture-${member}"`)[1]!.split("</linearGradient>")[0]!;
      expect(gradient).toContain(stressColor(mpa,8));
      expect(svg).toContain(`LP${member+1} ${101+member}.0 t`);
    }
  });
  it("annotates both rectangular plan spans but never dimensions the exploded view", () => {
    const plan = draw(cad,undefined,view,300,307,"plan-");
    expect(plan).toContain("24.00 m");
    expect(plan).toContain("16.00 m");
    expect(plan).not.toContain("44.00 m");
    expect(draw(cad,undefined,{...view, exploded: true},300,307,"exploded-")).not.toContain("ml-measure");
  });
  it("keeps compact elevation dimensions clear of the toolbar and key", () => {
    const tall = { ...cad, recipe: { ...cad.recipe, mudmat: 14 } };
    const svg = draw(tall,sim,{ ...view, pitch: 0 },1000,298,"tall-");
    expect(svg).toContain("24.00 m");
    for (const match of svg.matchAll(/<text x="[^"]+" y="([^"]+)"[^>]*>\d+\.\d+ m/g)) {
      expect(Number(match[1])).toBeLessThan(291);
    }
  });
});
