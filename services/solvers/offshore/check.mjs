// Independent checks against actual fresh jobs, not a synthetic reference curve.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const dirs=process.argv.slice(2);
assert.ok(dirs.length,'Pass one or more completed job directories');
for (const root of dirs) {
  const read=f=>readFileSync(join(root,f),'utf8');
  const r=JSON.parse(read('result.json'));
  const {history:h,frames:f,conservation:c,diagnostics:d}=r;
  assert.deepEqual(r.recipe,JSON.parse(read('recipe.json')));
  assert.match(read('case/log.checkMesh'),/Mesh OK\./);
  assert.match(read('case/log.checkMesh'),/3 solution .* directions/);
  assert.match(read('case/log.interFoam'),/End\s*$/);
  assert.equal(+read('case/log.blockMesh').match(/nCells:\s+(\d+)/)[1],r.cells);
  assert.ok(h.length>1 && f.length===11);
  assert.ok(h[0].immersionM<0 && h.at(-1).immersionM>0);
  assert.ok(h[0].wetFraction<0.005 && h.at(-1).wetFraction>h[0].wetFraction);
  assert.ok(r.firstContactTime>0 && r.peakTime>r.firstContactTime && r.peakForceN>0);
  assert.equal(r.peakForceN,Math.max(...h.map(v=>v.fy)));
  assert.ok(Math.abs(c.initialWaterM3-965.52)<1e-6);
  assert.ok(c.maxWaterErrorM3/c.admittedM3<1e-4,'check top losses / water conservation');
  assert.ok(d.minAlpha>=-1e-6 && d.maxAlpha<=1.000001);
  assert.ok(d.maxPressureClosureN<0.01 && d.maxSplitErrorN<0.01);
  let impulse=0;
  for(const [i,v] of h.entries()) {
    assert.equal(v.fy,v.forceN[2]);
    assert.ok(v.pMax>=v.meanUnderPressurePa);
    assert.ok(Math.abs(v.waterVolumeM3-965.52-324*r.speedMps*v.t)<1e-4*c.admittedM3);
    if(i) impulse+=(v.fy+h[i-1].fy)*(v.t-h[i-1].t)/2;
  }
  assert.ok(Math.abs(impulse-r.impulseNs)<1e-6 && impulse>0);
  for(const frame of f) {
    assert.equal(frame.alpha.length,frame.nx*frame.ny);
    assert.equal(frame.p.length,frame.alpha.length);
    assert.ok(frame.alpha.includes(null));
    assert.ok(frame.alpha.every((a,i)=>a===null?frame.p[i]===null:
      a>=-1e-6 && a<=1.000001 && Number.isFinite(frame.p[i])));
    assert.ok(h.some(v=>Math.abs(v.t-frame.t)<1e-8));
  }
  console.log(root,{cells:r.cells,steps:h.length,peakN:r.peakForceN,t:r.peakTime,
    impulseNs:r.impulseNs,first:r.firstContactTime,half:r.firstHalfCellTime,
    pressureMax:Math.max(...h.map(v=>v.pMax)),peakX:Math.max(...h.map(v=>Math.abs(v.fx))),
    peakY:Math.max(...h.map(v=>Math.abs(v.forceN[1]))),...c,...d});
}
