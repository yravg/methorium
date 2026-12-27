import { expect, it } from "vitest";
import sample from "../samples/jacket-lift.seq.json";
import { compileLinked } from "../src/core/linked";
import { readDesign, linkProcedure, solveDesign, type Design } from "../src/viewer/lab/design";
import { optimize, readGoal } from "../src/viewer/lab/optimizer";

const initial = readDesign(new URLSearchParams());
const withLimit = (slingLimit: number) => solveDesign(initial.cad.recipe, {...initial.sim.settings, slingLimit});
const check = (d: Design) => compileLinked(linkProcedure(sample, d), d.cad, d.sim);
const goal = {field:"slingUtilization",op:"below",unit:"%",value:50};
it("requires a single explicit bound and rejects mismatched or mixed requests", () => {
  expect(readGoal("Keep sling utilization below 50%", {patch:[goal], assumptions:[]})).toBe(50);
  for (const request of ["Keep sling utilization below 45%", "Keep hook utilization below 50%",
    "Keep sling utilization above 50%", "Sling under 50% and current 2 m/s"])
    expect(()=>readGoal(request,{patch:[goal],assumptions:[]})).toThrow();
  expect(()=>readGoal("Keep sling utilization below 50%", {patch:[{...goal,op:"set"}],assumptions:[]})).toThrow();
});
it("keeps a passing design and compares strict thresholds before rounding", async()=>{
  const pass = await optimize(initial,50,undefined,check);
  expect(pass.best?.length).toBe(24);
  expect(pass.rows.length).toBe(13);
  const exact = Math.max(...initial.sim.tensions)/450*100;
  expect((await optimize(initial,exact,undefined,check)).best?.length).toBe(24.5);
});
it("preserves all settings and minimizes wall reduction before extra length", async()=>{
  const d = withLimit(400);
  expect((await optimize(d,50,undefined,check)).best).toBeUndefined();
  const result = await optimize(d,50,45,check);
  expect(result.rows.length).toBe(143);
  expect(result.best?.ratio).toBeLessThan(50);
  expect(result.best?.design?.sim.settings).toEqual(d.sim.settings);
  expect(result.rows.filter(r=>!r.reason)[0]).toBe(result.best);
  expect(d.cad.recipe.legWall).toBe(.055);
  expect((await optimize(withLimit(435),50,45,check)).best?.wall).toBe(55);
});
it("rejects linked warnings, invalid bounds and cancelled work",async()=>{
  const d = solveDesign(initial.cad.recipe,{...initial.sim.settings,speedLimit:.01});
  expect((await optimize(d,50,undefined,check)).best).toBeUndefined();
  await expect(optimize(d,50,0,check)).rejects.toThrow();
  await expect(optimize(d,50,45,check,AbortSignal.abort())).rejects.toThrow();
});

const study = { steel: 1500, sling: 1500, allowable: 8.5 };
it("ranks feasible non-dominated alternatives by weight and cost without changing the source", async()=>{
  const result = await optimize(initial,50,45,check,undefined,study);
  const top = result.options!;
  expect(top.map(r=>r.wall)).toEqual([48,49,47]);
  expect(top.map(r=>r.length)).toEqual([26.5,24.5,29]);
  for (const row of top) {
    expect(row.stress).toBeLessThanOrEqual(study.allowable);
    expect(row.ratio).toBeLessThan(50);
    expect(row.cost).toBeCloseTo(row.mass*study.steel+4*row.length*study.sling);
    expect(row.layer).toBe(1);
    expect(row.design.sim.settings).toEqual(initial.sim.settings);
  }
  expect(result.rows.some(r=>r.reason==="Axial cap")).toBe(true);
  expect(initial.cad.recipe.legWall).toBe(.055);
});
it("reports dominated backups and refuses invalid rates or impossible goals",async()=>{
  const search = (allowable:number, sling:number) => optimize(initial,50,45,check,undefined,{...study,allowable,sling});
  expect((await search(1,1500)).options).toEqual([]);
  expect((await search(8.5,1)).options![1]!.layer).toBeGreaterThan(1);
  await expect(search(8.5,-1)).rejects.toThrow();
  await expect(search(NaN,1)).rejects.toThrow();
});

it("recognizes a top three request with a long model explanation but rejects a changed target", () => {
  const request = "Minimize jacket weight and cost with sling utilization below 50% and allowable stress. Show top 3.";
  expect(readGoal(request,{patch:[goal],assumptions:["word ".repeat(70)]})).toBe(50);
  expect(()=>readGoal(request,{patch:[{...goal,value:45}],assumptions:[]})).toThrow();
});
