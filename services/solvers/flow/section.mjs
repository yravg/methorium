import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { density, iterations, nu } from './case.mjs';

const validId = id => typeof id === 'string' && id.trim().length > 0;
const positive = n => Number.isFinite(n) && n > 0;

export function selectSection(cad, currentMps, memberId) {
  if (cad?.fictional !== true || !validId(cad.id) || !Array.isArray(cad.members) || !cad.members.length) {
    throw Error('Expected fictional CAD manifest with id and members');
  }
  if (!positive(currentMps)) throw Error('Current must be finite and positive (m/s)');
  const ids = new Set();
  for (const member of cad.members) {
    if (!validId(member?.id) || ids.has(member.id) || !positive(member.diameter)) {
      throw Error('Members require unique ids and positive outside diameters (m)');
    }
    ids.add(member.id);
  }
  const member = memberId === undefined
    ? cad.members.reduce((a, b) => b.diameter > a.diameter ? b : a)
    : cad.members.find(item => item.id === memberId);
  if (!member) throw Error(`Unknown CAD member: ${memberId}`);
  return { fictional: true, id: cad.id, memberId: member.id, diameterM: member.diameter, currentMps };
}

export function extract(root, section) {
  // OpenFOAM 1912: force.dat gives (total, pressure, viscous) as three XYZ vectors.
  function data(name, file, width) {
    const path = join(root, 'postProcessing', name, '0', file);
    const rows = readFileSync(path, 'utf8').trim().split(/\r?\n/)
      .filter(line => line && !line.startsWith('#'))
      .map(line => line.replace(/[()]/g, '').trim().split(/\s+/).map(Number));
    if (rows.length !== iterations || rows.some((row, i) =>
      row.length !== width || row[0] !== i+1 || !row.every(Number.isFinite))) {
      throw Error(`Incomplete or invalid solver table: ${path}`);
    }
    return rows;
  }
  const forces = data('load', 'force.dat', 10);
  const final = forces.at(-1);
  const drag = final[1], pressure = final[4], viscous = final[7];
  const tail = forces.slice(-50).map(row => row[1]);
  const drift = 100 * (Math.max(...tail) - Math.min(...tail)) / drag;
  // Incompressible p is kinematic, relative to the outlet. forces already used rhoInf.
  const wall = op => density * data(`wall_${op}`, 'surfaceFieldValue.dat', 2).at(-1)[1];
  const min = wall('min'), max = wall('max');
  const { currentMps, diameterM } = section;
  const cd = drag / (0.5 * density * currentMps ** 2 * diameterM);
  const reynolds = currentMps * diameterM / nu;
  if (!positive(drag) || Math.abs(drag - pressure - viscous) > 1e-6 * drag || min > max ||
      ![min, max, drift, cd, reynolds].every(Number.isFinite)) throw Error('Invalid solver results');
  return {
    ...section, solver: 'simpleFoam', method: 'steady-2d-rans', densityKgM3: density,
    spanM: 1, iterations, reynolds, dragNPerM: drag, pressureDragNPerM: pressure,
    viscousDragNPerM: viscous, cd, wallPressureMinPa: min, wallPressureMaxPa: max,
    dragDriftPct: drift,
    limitations: [
      'Isolated circular section in normal current, not a whole-jacket load. No shielding, end or inclination effects.',
      'Steady single-phase RANS; no free surface, splash, waves, slamming or vortex shedding.',
      'Wall gauge pressure relative to outlet, no hydrostatics. Coarse mesh, fixed iterations, unvalidated; not for design.',
    ],
  };
}
