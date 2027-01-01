/**
 * Methorium Wave 3G — Barrel Export for Studio Canvas Boards (W-S01..W-S18)
 * Split across `boardTypes.ts`, `boardsWaveAB.ts`, and `boardsWaveCD.ts` to keep every file <800 LOC.
 */

export { SAMPLE_PROJECT, type BoardSpec, type BoardStateSpec } from "./boardTypes.js";
import { BOARDS_AB } from "./boardsWaveAB.js";
import { BOARDS_CD } from "./boardsWaveCD.js";
import type { BoardSpec } from "./boardTypes.js";

export const BOARDS: readonly BoardSpec[] = [...BOARDS_AB, ...BOARDS_CD];
