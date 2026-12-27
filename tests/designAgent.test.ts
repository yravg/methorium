import { expect, it } from "vitest";
import { readDesign } from "../src/viewer/lab/design";
import { propose } from "../src/viewer/lab/designAgent";
const base = readDesign(new URLSearchParams());
const wall = { field: "legWall", op: "set", value: 65, unit: "mm" };
const sling = { field: "slingLimit", op: "decrease", value: 50, unit: "t" };
const run = (...patch: unknown[]) => propose(base, "Set leg wall to 65 mm and reduce sling limit by 50 t", { patch, assumptions: [] });

it("solves mixed CAD and screening patches without changing the source", () => {
  const { design } = run(wall, sling);
  expect(design.cad.recipe.legWall).toBe(.065);
  expect(design.sim.settings.slingLimit).toBe(400);
  expect(design.cad.mass).toBeGreaterThan(base.cad.mass);
  expect(base.sim.settings.slingLimit).toBe(450);
});
it("handles percentages against current values", () => {
  const { design } = propose(base, "raise current by 10%", {
    patch: [{ field: "current", op: "increase", value: 10, unit: "%" }], assumptions: [],
  });
  expect(design.sim.settings.current).toBeCloseTo(1.32);
});
it("rejects unsupported, partial, invented, duplicate and invalid changes", () => {
  for (const bad of [{field:"constructor"}, {field:"hookLoad"}, {value:80}, {unit:"m"}, {op:"run"}, {extra:true}])
    expect(() => run({...wall,...bad}, sling)).toThrow();
  expect(() => run(wall)).toThrow();
  expect(() => run(wall, {...wall,value:50})).toThrow();
  expect(() => propose(base,"leg wall 850 mm",{patch:[{...wall,value:850}],assumptions:[]})).toThrow();
});
