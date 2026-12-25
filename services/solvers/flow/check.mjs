import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { selectSection, extract } from './section.mjs';

const cad = { fictional: true, id: 'synthetic-jacket', members: [
  { id: 'brace-1', diameter: 0.6 }, { id: 'leg-1', diameter: 1.6 },
] };

test('uses CAD outside diameter rather than recipe defaults', () => {
  assert.equal(selectSection(cad, 1.2).memberId, 'leg-1');
  assert.equal(selectSection(cad, 1.2, 'brace-1').diameterM, 0.6);
});

test('rejects invalid inputs and missing solver evidence', () => {
  for (const current of [0, -1, Infinity, NaN]) assert.throws(() => selectSection(cad, current));
  assert.throws(() => selectSection(cad, 1, 'not-a-member'));
  assert.throws(() => selectSection({ ...cad, fictional: false }, 1));
  assert.throws(() => selectSection({ ...cad, members: [{ id: 'bad', diameter: -2 }] }, 1));
  assert.throws(() => extract('/nonexistent', selectSection(cad, 1)));
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'section-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = join(root, 'cad.json');
  writeFileSync(path, JSON.stringify(cad));
  const out = join(root, 'flow');
  const run = (...args) => execFileSync(process.execPath, [join(import.meta.dirname, 'flow.mjs'), '--cad', path,
    '--out', out, '--current', '1.2', ...args], { encoding: 'utf8', stdio: 'pipe' });
  return { out, run };
}

test('generate-only writes a brace mesh without claiming a result', t => {
  const { out, run } = fixture(t);
  assert.equal(run('--generate-only', '--member', 'brace-1'), '');
  const mesh = readFileSync(join(out, 'case/system/blockMeshDict'), 'utf8');
  assert.ok(mesh.includes('arc 0 1 (0.3 0 0)'));
  assert.ok(!existsSync(join(out, 'result.json')));
});

test('real simpleFoam: dimensional force balance and wall pressure', { skip: !process.env.FOAM_ETC }, t => {
  const { out, run } = fixture(t);
  const result = JSON.parse(run());
  assert.deepEqual(result, JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')));
  assert.equal(result.memberId, 'leg-1');
  assert.equal(result.solver, 'simpleFoam');
  assert.ok(result.dragNPerM > 0 && result.cd < 3);
  assert.ok(Math.abs(result.dragNPerM - result.pressureDragNPerM - result.viscousDragNPerM) < 0.01);
  assert.ok(Math.abs(result.cd * 0.5 * 1025 * 1.2 ** 2 * 1.6 - result.dragNPerM) < 0.01);
  assert.ok(result.wallPressureMinPa < 0 && result.wallPressureMaxPa > 0);
  assert.ok(result.wallPressureMaxPa < 1200);
  const rootCase = join(out, 'case');
  const table = join(rootCase, 'postProcessing/wall_max/0/surfaceFieldValue.dat');
  const trace = readFileSync(table, 'utf8').trim().split('\n');
  const kinematicMax = Number(trace.pop().trim().split(/\s+/).at(-1));
  assert.equal(result.wallPressureMaxPa, kinematicMax * 1025);
  assert.throws(run, /already exists/);
  writeFileSync(table, trace.join('\n'));
  assert.throws(() => extract(rootCase, selectSection(cad, 1.2)), /Incomplete/);
});
