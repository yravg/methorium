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
