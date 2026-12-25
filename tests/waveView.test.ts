import { describe, expect, it } from 'vitest';
import { cellAt, closest, pressureScale, type WaveFrame } from '../src/viewer/lab/waveViewMath';

const frame: WaveFrame = {
  t: 1, nx: 2, ny: 2, xMin: -2, xMax: 2, yMin: 0, yMax: 1,
  alpha: [1, null, 0.3, 0], p: [9, null, -3, 0],
};

describe('transient field inspection', () => {
  it('looks up bottom-up cell centres and preserves the solid mask', () => {
    expect(cellAt(frame, -2, 0)).toMatchObject({ x: -1, y: 0.25, alpha: 1, p: 9 });
    expect(cellAt(frame, 2, 1)).toMatchObject({ x: 1, y: 0.75, alpha: 0, p: 0 });
    expect(cellAt(frame, 0.01, 0.25)).toMatchObject({ alpha: null, p: null });
    expect(cellAt(frame, -1, 0.5)?.p).toBe(-3);
    expect(cellAt(frame, -2.01, 0)).toBeUndefined();
  });
  it('selects actual samples across uneven output times, preferring earlier ties', () => {
    const series = [0, 0.25, 0.375, 1].map(t => ({ t }));
    expect([-1, 0.125, 0.14, 0.375, 0.98, 2].map(t => closest(series, t))).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it('uses every saved frame for gauge pressure limits, ignoring solids', () => {
    expect(pressureScale([frame, { ...frame, p: [-14, null, 5, 2] }])).toEqual([-14, 9]);
    expect(pressureScale([{ ...frame, p: [0, null, 0, 0] }])).toEqual([0, 0]);
    expect(pressureScale([{ ...frame, p: [3, null, 5, 4] }])).toEqual([0, 5]);
  });
});
