import type { PlanText } from "./types";
import type { Thresholds } from "./thresholds";

export function countChars(text: string): number {
  return Array.from(text.replace(/\r?\n/g, "")).length;
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export type Level = "floor" | "target";

/**
 * Seconds a viewer needs to read one text block.
 * "floor" uses the hard limits (below it the text cannot be read at standard rates).
 * "target" uses the comfortable limits, the label bonus and the author's extra time.
 */
export function readingSeconds(text: PlanText, cfg: Thresholds, level: Level): number {
  const chars = countChars(text.text);
  const words = countWords(text.text);
  const cps = level === "floor" ? cfg.cpsError : cfg.cpsWarn;
  const spw = level === "floor" ? cfg.secondsPerWordError : cfg.secondsPerWordWarn;
  const min = level === "floor" ? cfg.minTextSeconds : cfg.minTextSecondsTarget;
  const base = Math.max(min, chars / cps, words * spw);
  const author = text.extraReadSeconds ?? 0;
  const label = level === "target" && text.role === "label" && text.firstAppearance ? cfg.labelExtraSeconds : 0;
  return base + author + label;
}

export function charsPerSecond(text: PlanText): number {
  const visible = text.end - text.start;
  return visible > 0 ? countChars(text.text) / visible : Number.POSITIVE_INFINITY;
}

export function estimateNarrationSeconds(text: string, cfg: Thresholds): number {
  return countWords(text) * cfg.narrationEstimateSecondsPerWord;
}
