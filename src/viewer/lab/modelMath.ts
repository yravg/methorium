import type { Metres } from "../../core/units";

export type P = { x: number; y: number; z: number };
export const xyz = (x: number, y: number, z: number): P => ({ x, y, z });
export const offset = (p: P, d: P, n = 1) => xyz(p.x + d.x * n, p.y + d.y * n, p.z + d.z * n);

/** Screen right, screen down, depth towards the viewer. Angles in radians. */
export function basis(yaw: number, pitch: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(pitch), v = Math.sin(pitch);
  return ({ x, y, z }: P) => {
    const d = x * s + z * c;
    return xyz(x * c - z * s, d * v - y * u, d * u + y * v);
  };
}

export function frame(points: P[], width: number, height: number) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  return { x: (l + r) / 2, y: (t + b) / 2, scale: Math.min(width / (r - l), height / (b - t)) };
}

/** A battered leg stays in one quadrant; every face diagonal crosses between two. */
export function legIndex(a: P, b: P, lifts: P[]) {
  if (a.y === b.y) return -1;
  return lifts.findIndex(p => a.x * p.x > 0 && b.x * p.x > 0 && a.z * p.z > 0 && b.z * p.z > 0);
}

export function slingDirection(p: P, length: Metres) {
  const x = -p.x / length, z = -p.z / length;
  return xyz(x, Math.sqrt(Math.max(0, 1 - x * x - z * z)), z);
}

// The same RGB stops drive both the tube finish and the legend. Not a yield check.
export const ramp = [[34, 93, 163], [16, 161, 157], [237, 178, 54], [210, 77, 44]];
export function stressColor(mpa: number, peak: number) {
  const t = (peak ? Math.min(1, Math.abs(mpa) / peak) : 0) * (ramp.length - 1);
  const i = Math.min(Math.floor(t), ramp.length - 2);
  return `rgb(${ramp[i]!.map((c, j) => Math.round(c + (ramp[i + 1]![j]! - c) * (t - i))).join(",")})`;
}
