import { describe, expect, it } from 'vitest';
import { checkSurface, contours, positionAt, nearestVertex, type JointSurface } from '../src/viewer/lab/jointViewData';

function fixture(): JointSurface {
  const axial = { misesMPa: [5, 14, 4], displacementMm: [[0, 0, 0], [3, -4, 0], [0, 0, -2]] } as JointSurface['fields']['axial'];
  return { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], triangles: [[0, 1, 2]], regions: ['weld'],
    fields: { axial, bending: { ...axial, misesMPa: [9, 9, 9] } } };
}

describe('solid joint surface', () => {
  it('tracks the actual nodal range and first extremum including uniform solutions', () => {
    const { axial, bending } = fixture().fields;
    expect(contours(axial, 'stress')).toEqual({ values: [5, 14, 4], min: 2, max: 1 });
    expect(contours(axial, 'displacement')).toEqual({ values: [0, 5, 2], min: 0, max: 1 });
    expect(contours(bending, 'stress')).toEqual({ values: [9, 9, 9], min: 0, max: 0 });
  });
  it('converts amplified displacement from mm to m without mutating inputs', () => {
    const s = fixture();
    expect(positionAt(s, 'axial', 1, 100)).toEqual([1.3, -0.4, 0]);
    expect(positionAt(s, 'axial', 1, 0)).toEqual([1, 0, 0]);
    expect(s).toEqual(fixture());
  });
  it('probes a real vertex of the clicked triangle in the displayed configuration', () => {
    const s = fixture();
    expect(nearestVertex(s, 'axial', 0, 0, [0.9, 0, 0])).toBe(1);
    expect(nearestVertex(s, 'axial', 0, 1000, [0.9, 0, 0])).toBe(0);
  });
  it('refuses to plot unaligned indices, regions or fields', () => {
    expect(checkSurface(fixture(), 'axial')).toBe(true);
    for (const mutate of [(s: JointSurface) => s.triangles[0]![2] = 3, (s: JointSurface) => s.regions.pop(),
      (s: JointSurface) => s.fields.bending.misesMPa.pop(), (s: JointSurface) => s.fields.bending.displacementMm[0]![2] = NaN]) {
      const s = fixture(); mutate(s); expect(checkSurface(s, 'bending')).toBe(false);
    }
  });
});

describe('software contour fallback', () => {
  it('keeps the nearer face regardless of index order and retains transparent background', async () => {
    const { BufferGeometry, Float32BufferAttribute, OrthographicCamera } = await import('three');
    const { raster, ramp } = await import('../src/viewer/lab/jointViewRender');
    const camera = new OrthographicCamera(-1,1,1,-1,.1,10);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([
      -1,-1,-2, 1,-1,-2, 0,1,-2, -1,-1,-3, 1,-1,-3, 0,1,-3,
    ],3));
    geometry.setAttribute('level', new Float32BufferAttribute([1,1,1,0,0,0],1));
    for (const order of [[0,1,2,3,4,5], [3,4,5,0,1,2]]) {
      const data = new Uint8ClampedArray(4*5*5);
      const ctx = { canvas: { width: 5, height: 5 }, createImageData: () => ({ data }), putImageData: () => {} };
      geometry.setIndex(order);
      raster(ctx as unknown as CanvasRenderingContext2D,camera,geometry,false);
      expect(data[3]).toBe(0);
      expect(Buffer.from(data.slice(48,52)).toString('hex')).toBe(ramp.at(-1)!.slice(1) + 'ff');
    }
    geometry.dispose();
  });
});
