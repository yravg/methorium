export type XYZ = [number, number, number];
type Field = { misesMPa: number[]; displacementMm: XYZ[] };
export type Case = 'axial' | 'bending';
export type JointSurface = {
  vertices: XYZ[];
  triangles: XYZ[];
  regions: ('chord' | 'brace' | 'weld')[];
  fields: Record<Case, Field>;
};

function triple(a: XYZ) {
  return Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
}
export function checkSurface(s: JointSurface, load: Case): boolean {
  const f = s?.fields?.[load];
  const n = s?.vertices?.length;
  return Array.isArray(s?.vertices) && n >= 3 && s.vertices.every(triple)
    && Array.isArray(s.triangles) && s.triangles.length > 0
    && s.triangles.every(t => triple(t) && t.every(i => Number.isInteger(i) && i >= 0 && i < n))
    && Array.isArray(s.regions) && s.regions.length === s.triangles.length
    && s.regions.every(r => r === 'chord' || r === 'brace' || r === 'weld')
    && Array.isArray(f?.misesMPa) && f.misesMPa.length === n && f.misesMPa.every(x => Number.isFinite(x) && x >= 0)
    && Array.isArray(f.displacementMm) && f.displacementMm.length === n && f.displacementMm.every(triple);
}

export function contours(field: Field, mode: 'stress' | 'displacement') {
  const values = mode === 'stress' ? field.misesMPa : field.displacementMm.map(u => Math.hypot(...u));
  let min = 0, max = 0;
  values.forEach((v, i) => {
    if (v < values[min]!) min = i;
    if (v > values[max]!) max = i;
  });
  return { values, min, max };
}

/** The display multiplier only affects coordinates. Field readouts stay unscaled. */
export function positionAt(s: JointSurface, load: Case, i: number, scale: number): XYZ {
  const [x,y,z] = s.vertices[i]!;
  const [u,v,w] = s.fields[load].displacementMm[i]!;
  return [x + u * scale / 1000, y + v * scale / 1000, z + w * scale / 1000];
}

export function nearestVertex(s: JointSurface, load: Case, face: number, scale: number, point: XYZ) {
  let best = Infinity, id = -1;
  for (const i of s.triangles[face]!) {
    const [x,y,z] = positionAt(s, load, i, scale);
    const d = Math.hypot(x - point[0], y - point[1], z - point[2]);
    if (d < best) { best = d; id = i; }
  }
  return id;
}
