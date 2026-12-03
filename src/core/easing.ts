/** The only easing functions motion may use. Input and output are 0..1. */
export const easings = {
  linear: (u: number) => u,
  inOut: (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2),
  step: (u: number) => (u < 1 ? 0 : 1),
} as const;

export type EaseName = keyof typeof easings;

export function clamp01(u: number): number {
  return u < 0 ? 0 : u > 1 ? 1 : u;
}
