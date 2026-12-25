import {test} from 'node:test';
import assert from 'node:assert/strict';
import {grid} from './case.mjs';
import {readFileSync} from 'node:fs';
const recipe = JSON.parse(readFileSync(new URL('../../../samples/jacket-lift.cad.json',import.meta.url)));
for (const level of ['coarse','medium','fine']) test(level+' excludes finite plate and initializes nonflat surface',()=>{
  const g = grid(recipe,level);
  assert.equal(g.blocks.length,44);
  assert.ok(Math.abs(g.fluidVolume - 18**2*(6+0.055)+36*0.055)<1e-7);
  assert.equal(g.alpha.length,g.cells);
  assert.ok(g.alpha.some(a=>a>0 && a<1));
  assert.ok(g.alpha.every(a=>a>=0 && a<=1));
});
test('reject non-fictional or invalid dimensions',()=>{
  for(const bad of [{fictional:false},{mudmat:0},{matThickness:'0.055'}])
    assert.throws(()=>grid({...recipe,...bad},'medium'));
});
import {frameMap,readTable,integral} from './report.mjs';
test('total force is the first vector, not the sum of all columns',()=>{
  const data = readTable('# Header\n.01 (1 2 3) (1 2 2.8) (0 0 2e-1)\n',10);
  assert.equal(data[0][3],3);
  for(const bad of ['','.01 (1 2 3)','1 2 NaN 4 5 6 7 8 9 0']) assert.throws(()=>readTable(bad,10));
});
test('signed trapezoidal integral uses actual adaptive times',()=>{
  assert.equal(integral(3,1,5,0.25),3.75);
  assert.equal(integral(3,-5,-1,0.25),2.25);
});
test('section excludes plate and samples fluid on all sides',()=>{
  const g=grid(recipe,'medium');
  const {nx,ny,indices}=frameMap(g,recipe);
  assert.equal(indices.length,nx*ny);
  assert.equal(indices.filter(i=>i===null).length,g.n);
  assert.ok(indices[0].every(i=>g.alpha[i]>0.5));
  assert.ok(indices.at(-1).every(i=>g.alpha[i]===0));
});
import {settings} from './case.mjs';
test('wave integrates to the undisturbed volume and is higher at +x',()=>{
  const g=grid(recipe,'medium');
  assert.ok(Math.abs(g.water-18**2*(3.5-0.52))<1e-7);
  const sample=x=>g.slice.find(c=>c.x0===x && c.z0===-1);
  assert.equal(g.alpha[sample(-9).id],0);
  assert.equal(g.alpha[sample(8.5).id],1);
  const flat=grid(recipe,'medium',settings({amplitude:'0'}));
  assert.equal(flat.alpha[sample(-9).id],flat.alpha[sample(8.5).id]);
});
test('bounds on numerical inputs and finite values',()=>{
  for(const bad of [{speed:'NaN'},{amplitude:'-'},{'max-dt':0},{'max-co':1}])
    assert.throws(()=>settings(bad));
  assert.equal(settings({'max-co':0.25}).maxAlphaCo,0.25);
});
test('nonuniform plate widths and centre-on-boundary sample ties',()=>{
  for(const mudmat of [4,5,6.5,7]) {
    const params={...recipe,mudmat};
    assert.doesNotThrow(()=>frameMap(grid(params,'medium'),params));
  }
});
