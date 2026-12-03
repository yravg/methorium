/** Unit-tagged number aliases. Every numeric domain value names its unit through one of these. */
export type Metres = number;
export type Tonnes = number;
export type Degrees = number;
/** Procedure time: minutes of real work. */
export type Minutes = number;
/** Screen time: seconds of animation. */
export type Seconds = number;

export const DEG_TO_RAD = Math.PI / 180;

export function degToRad(deg: Degrees): number {
  return deg * DEG_TO_RAD;
}

/** Screen seconds for a span of procedure minutes at a given pace. */
export function toScreenSeconds(minutes: Minutes, screenSecondsPerMinute: number): Seconds {
  return minutes * screenSecondsPerMinute;
}
