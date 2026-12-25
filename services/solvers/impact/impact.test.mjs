import test from 'node:test';
import assert from 'node:assert/strict';
import { parameters, mesh } from './case.mjs';
const recipe = { fictional:true, id:'sample-jacket-lift', braceDiameter:0.6 };
test('dry tube, fitted arcs and matched reservoir grid', () => {
  const c = parameters(recipe, 'medium');
  assert.ok(c.tube.y - c.tube.diameter/2 > c.depth);
  assert.equal(c.tube.diameter, recipe.braceDiameter);
  assert.equal(mesh(c).match(/arc /g).length, 8);
  assert.equal(mesh(c).match(/hex /g).length, 12);
  for (const level of ['coarse','medium','fine']) {
    const m = parameters(recipe,level);
    for (const x of [m.depth,m.head,m.gate]) assert.ok(Math.abs(x/m.dx-Math.round(x/m.dx)) < 1e-9);
  }
});
test('reject invalid geometry, provenance, level and unstable controls', () => {
  for (const braceDiameter of [0, -1, Infinity, '1']) assert.throws(() => parameters({...recipe,braceDiameter}));
  assert.throws(() => parameters({...recipe,fictional:false}));
  assert.throws(() => parameters(recipe,'unknown'));
  assert.throws(() => parameters(recipe,'fine',2));
});

import { integrate, historyFrom, gridMap } from './results.mjs';
test('use total once, convert vent datum, integrate uneven steps',()=>{
  const f=[[.1,1,0,0,.9,0,0,.1,0,0],[.2,3,-2,0,3,-2,0,0,0,0],[.5,5,0,0,5,0,0,0,0,0]];
  const w=[[.1,-1,0],[.2,2,.6],[.5,1,1]];
  const h=historyFrom(f,w,10);
  assert.deepEqual(h[0],{t:.1,fx:1,fy:0,pMax:9});
  assert.deepEqual(integrate(h),{x:1.4,y:-.4});
  assert.throws(()=>historyFrom(f,w.slice(1),10));
  assert.throws(()=>historyFrom(f,[...w].reverse(),10));
});
test('display grid bottom-left order and tube mask',()=>{
  const c={width:2,height:2,tube:{x:1.5,y:1.5,diameter:1}};
  assert.deepEqual(gridMap(c,[1.5,.5,0,.5,.5,0,.5,1.5,0],2,2),[1,0,2,null]);
});

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('real interFoam: wetting, pressure, mass, gridded field and no overwrites', { skip: !process.env.FOAM_ETC }, t => {
  const cwd = mkdtempSync(join(tmpdir(), 'bore-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd,'recipe.json'), JSON.stringify(recipe));
  const run = () => execFileSync(process.execPath, [join(import.meta.dirname,'impact.mjs'), '--level','coarse'],
    { cwd, stdio:'pipe' });
  run();
  const read = file => readFileSync(join(cwd,file),'utf8');
  const r = JSON.parse(read('result.json'));
  assert.deepEqual(r.recipe, recipe);
  assert.equal(r.cells,2176);
  assert.ok(r.firstContactTime > 0.3 && r.firstContactTime < r.peakTime);
  assert.ok(r.peakForce > 1000 && r.peakForce < 5000);
  assert.ok(r.peakPressure > 5000 && r.peakPressure < 30000);
  assert.equal(r.conservation.initial,2.88);
  assert.ok(r.conservation.maxRelativeError < 1e-5);
  assert.ok(r.maxAlphaCourant > 0 && r.maxCourant < 0.5);
  const wall = read('postProcessing/contact/0/surfaceFieldValue.dat').trim().split('\n').at(-1).split(/\s+/).map(Number);
  assert.equal(r.history.at(-1).pMax,wall[1]+1.2*9.81*2.4);
  assert.equal(r.frames.length,24);
  for (const frame of r.frames) {
    assert.equal(frame.alpha.length,frame.nx*frame.ny);
    assert.equal(frame.p.length,frame.alpha.length);
    assert.equal(frame.p[24*128+64],null);
    assert.ok(frame.alpha.includes(0) && frame.alpha.includes(1));
  }
  assert.notDeepEqual(r.frames[0].alpha,r.frames.at(-1).alpha);
  assert.throws(run,/fresh work directory/);
});
