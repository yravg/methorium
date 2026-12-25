export type WaveFrame = {
  t: number; nx: number; ny: number;
  xMin: number; xMax: number; yMin: number; yMax: number;
  alpha: (number | null)[]; p: (number | null)[];
};

export type WaveData = {
  history: { t: number; fx: number; fy: number; pMax: number }[];
  frames: WaveFrame[];
  tube?: { x: number; y: number; diameter: number };
  plate?: { xMin: number; xMax: number; yMin: number; yMax: number };
  unit?: 'N' | 'N/m';
  firstContactTime: number | null;
  peakTime: number;
  impulse: { x: number; y: number };
};

/** Nearest saved sample, never an interpolated field or force. */
export function closest(series: { t: number }[], time: number) {
  let l = 0, r = series.length - 1;
  while (l < r) {
    const mid = (l + r) >>> 1;
    if (series[mid]!.t < time) l = mid + 1;
    else r = mid;
  }
  return l && time - series[l - 1]!.t <= series[l]!.t - time ? l - 1 : l;
}

export function cellAt(f: WaveFrame, x: number, y: number) {
  if (x < f.xMin || x > f.xMax || y < f.yMin || y > f.yMax) return;
  const dx = (f.xMax - f.xMin) / f.nx, dy = (f.yMax - f.yMin) / f.ny;
  const i = Math.min(f.nx - 1, Math.floor((x - f.xMin) / dx));
  const j = Math.min(f.ny - 1, Math.floor((y - f.yMin) / dy));
  const k = i + f.nx * j;
  return { x: f.xMin + (i + 0.5) * dx, y: f.yMin + (j + 0.5) * dy, alpha: f.alpha[k], p: f.p[k] };
}

export function pressureScale(frames: WaveFrame[]): [number, number] {
  let lo = 0, hi = 0;
  for (const f of frames) for (const p of f.p) {
    if (p === null) continue;
    lo = Math.min(lo, p);
    hi = Math.max(hi, p);
  }
  return [lo, hi];
}
