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

import { installedCost, exampleRates } from "../src/viewer/lab/installedCost";
it("prices four slings, net fabrication, freight, and prorated offshore time once", () => {
  const rates = {...exampleRates, fabrication:1200, freight:2, distance:150, spread:240000,
    extraHours:6, workable:20, mobilization:50000};
  const time = installationTime(initial,check(initial).timeline,rates);
  const cost = installedCost(100,25,time,study,rates);
  expect(cost).toMatchObject({steel:150000,rigging:150000,fabrication:120000,
    transport:30000,total:642000});
  expect(cost.offshore).toBeCloseTo(192000);
  expect(()=>installedCost(100,25,time,study,{...rates,freight:-1})).toThrow();
});
it("re-ranks the entire feasible grid by total and reports the prior shortlist", async()=>{
  const run = (rates:typeof exampleRates) => optimize(initial,50,45,check,undefined,{...study,rates});
  const result = await run(exampleRates);
  const top = result.options!;
  expect(top.map(r=>r.cost)).toEqual(result.rows.filter(r=>!r.reason).map(r=>r.cost!).sort((a,b)=>a-b).slice(0,3));
  expect(result.previous?.map(r=>r.wall)).toEqual([48,49,47]);
  expect(top.map(r=>[r.wall,r.length])).toEqual([[47,29],[48,26.5],[47,29.5]]);
  expect(new Set(top.map(r=>r.breakdown!.time.hours)).size).toBe(3);
  for (const row of top) {
    const b = row.breakdown!;
    expect(b.offshore).toBeCloseTo(exampleRates.mobilization + b.time.hours / 24 * exampleRates.spread);
  }
  expect(top[0]!.breakdown?.time.procedureMinutes).toBe(check(initial).timeline.procedureDuration);
  const fixed = await run({...exampleRates,mobilization:exampleRates.mobilization+5000});
  expect(fixed.options![0]!.cost-top[0]!.cost).toBeCloseTo(5000);
  const lower = await run({...exampleRates,fabrication:1,freight:0});
  expect(lower.options![0]!.wall).toBe(49);
});

import { installationTime } from "../src/viewer/lab/installationTime";
it("separates loaded motion and rigging from holds, sailing and empty recovery",()=>{
  const time = installationTime(initial,check(initial).timeline,exampleRates);
  expect(time).toMatchObject({procedureMinutes:350,riggingMinutes:105,loadedMinutes:145,fixedMinutes:100,capacity:2500});
  expect(time.hours).toBeCloseTo(21.4);
  expect(time.weatherHours).toBeCloseTo(21.4-12-350/60);
});
it("responds to weight, length, crane capacity and workable time independently",()=>{
  const estimate = (legWall=.055,slingLength=24,crane=2500,workable=20) => {
    const d = solveDesign({...initial.cad.recipe,legWall,slingLength},initial.sim.settings);
    return installationTime(d,check(d).timeline,{...exampleRates,crane,workable});
  };
  const base = estimate();
  expect(estimate(.060).hours).toBeGreaterThan(base.hours);
  expect(estimate(.055,30).riggingMinutes).toBeCloseTo(131.25);
  expect(estimate(.055,24,1500).loadedMinutes).toBeGreaterThan(base.loadedMinutes);
  expect(estimate(.055,24,3000).capacity).toBe(2500);
  expect(estimate(.055,24,2500,24).weatherHours).toBe(0);
  expect(estimate(.055,24,2500,12).hours).toBeCloseTo(base.hours*20/12);
  expect(()=>estimate(.055,24,2500,0)).toThrow();
  expect(()=>estimate(.055,24,2500,25)).toThrow();
});
it("excludes over-capacity scenarios rather than pricing through overload",async()=>{
  const result=await optimize(initial,50,45,check,undefined,{...study,rates:{...exampleRates,crane:750}});
  expect(result.options).toEqual([]);
  expect(result.rows[0]?.reason).toMatch(/capacity/i);
});
