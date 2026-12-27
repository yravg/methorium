// Run after test:parts. Check the browser downloads through the native CLI.
import { readFileSync,writeFileSync,mkdtempSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const dir = "screenshots/parts";
const tmp = mkdtempSync(join(tmpdir(),"methorium-lift-"));
const cli = "engine-rs/target/release/methorium";
const path = suffix => join(dir,"lift."+suffix+".json");
const read = suffix => JSON.parse(readFileSync(path(suffix)));
const write = (file, data) => writeFileSync(file,JSON.stringify(data,null,2)+"\n");
const run = (...args) => JSON.parse(execFileSync(cli,args,{encoding:"utf8",maxBuffer:8*1024*1024}));
const {cad,sim}=read("review");
assert.deepEqual(cad,read("cad"));
assert.deepEqual(sim,read("sim"));
const args = ["compile",path("seq"),"--cad",path("cad"),"--sim"];
const compiled = run(...args,path("sim"));
const warnings = r => r.findings.filter(f=>f.code==="sim-sling-limit").map(f=>f.stepId);
assert.deepEqual(warnings(compiled),["s3","s5","s6","s7","s8"]);
const actor=Object.values(compiled.timeline.actors).find(a=>a.asset==="structure.jacket");
assert.ok(Math.abs(actor.params.mass-cad.mass)<1e-8);
const stale=structuredClone(sim);
stale.tensions[0]+=1;
const bad=join(tmp,"bad.json");
write(bad,stale);
const rejected=spawnSync(cli,[...args,bad],{encoding:"utf8"});
assert.equal(rejected.status,1);
assert.equal(JSON.parse(rejected.stdout).findings[0].code,"sim-stale");

const screen = edits => {
  const input=join(tmp,"input.json");
  write(input,{recipe:cad.recipe,settings:sim.settings,edits});
  return run("lift",input);
};
const original=screen({});
const edited=screen(cad.edits);
for (const key of ["hookLoad","tiltDeg","bearingKPa","dragKN","utilization","tensions","stressMPa"]) {
  for(const [i,v] of [sim[key]].flat().entries())
    assert.ok(Math.abs(v-[edited.sim[key]].flat()[i])<1e-8,key);
}
for (const k of ["cad","sim"]) write(join(tmp,k+".json"),original[k]);
const before=run("compile",path("seq"),"--cad",join(tmp,"cad.json"),"--sim",join(tmp,"sim.json"));
assert.deepEqual(warnings(before),[]);
const csv=readFileSync(join(dir,"lift.csv"),"utf8").trim().split(/\r?\n/).slice(1);
assert.equal(csv.length,48);
assert.ok(Math.abs(csv.reduce((sum,row)=>sum+Number(row.split(",").at(-1)),0)-cad.mass)<.00025);
const measurements = ({cad,sim},r) => ({
  grossSteelT:cad.mass,cogMetres:cad.cog,factoredSteelT:sim.hookLoad,staticTiltDeg:sim.tiltDeg,
  slingT:sim.tensions,nominalStressMPa:sim.stressMPa,dragKN:sim.dragKN,
  peakBearingKPa:sim.bearingKPa,slingLimitSteps:warnings(r),
});
const result={fictional:true,settings:sim.settings,edits:cad.edits,
  original:measurements(original,before),edited:measurements(edited,compiled)};
write(join(dir,"lift-results.json"),result);
console.log(JSON.stringify(result,null,2));
