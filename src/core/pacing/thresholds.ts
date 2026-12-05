/**
 * Default thresholds. Every value names where it comes from in
 * pacing-spec.md (section "Thresholds"). "Standard" values are taken from a
 * published guideline; "project" values are our own defaults and are meant to
 * be tuned with the viewer test described in the spec.
 */
export interface Thresholds {
  // Reading (standard)
  minTextSeconds: number; // Netflix and Prime Video: 5/6 s per subtitle event (20 frames at 24 fps)
  minTextSecondsTarget: number; // EBU QC item 1052F default minimum: 1 s
  maxTextSeconds: number; // Netflix: 7 s per subtitle event
  cpsError: number; // Netflix: up to 20 characters per second, adult programmes
  cpsWarn: number; // Netflix: up to 17 characters per second, children's programmes
  secondsPerWordError: number; // BBC: minimum target around 0.3 s per word
  secondsPerWordWarn: number; // BBC: 160 wpm = 0.375 s per word
  maxCharsPerLine: number; // Netflix: 42 characters per line
  maxLines: number; // Netflix: 2 lines
  labelExtraSeconds: number; // BBC 4.3.3: extra second for labels
  pauseGapSeconds: number; // Netflix: gaps are 2 frames or at least half a second
  minGapFrames: number; // Netflix: 2 frames
  narrationSyncSeconds: number; // BBC 5.2: no more than 1.5 s early or late
  narrationEstimateSecondsPerWord: number; // BBC: 160 wpm = 0.375 s per word
  tailWarnSeconds: number; // Netflix: out-time at least 0.5 s after audio ends
  // Motion and orientation (project, anchored to the half-second values above)
  settleSeconds: number;
  settleOutcomeSeconds: number;
  preRollSeconds: number;
  narrationLeadInSeconds: number;
  /** yravgVoiceOver STANDARD.md 3.4: scene = max(animation, narration + 0.7 s). Silence kept after the last word. */
  voiceOverTailSeconds: number;
  /** Error limit as a fraction of the warning target for tail, settle, lead-in. */
  errorFraction: number;
  minMotionSeconds: number; // NN/g: 200-300 ms for substantial changes
  complexitySecondsPerExtraSubject: number;
  minShotSeconds: number;
  // Render-time verification
  probeToleranceFrames: number;
  stillMotionMax: number; // max of YDIF/UDIF/VDIF counted as "still"
  ambientMotionFloor: number; // measured once per style with a calibration clip
  cutScoreMin: number; // scdet score that counts as a hard cut
  cutMatchFrames: number;
  stallSeconds: number;
  stallEdgeFraction: number; // share of each motion end ignored, where easing makes frames nearly identical
  silenceNoiseDb: number;
  abruptEndDeltaDb: number;
}

export const DEFAULT_THRESHOLDS: Readonly<Thresholds> = {
  minTextSeconds: 5 / 6,
  minTextSecondsTarget: 1,
  maxTextSeconds: 7,
  cpsError: 20,
  cpsWarn: 17,
  secondsPerWordError: 0.3,
  secondsPerWordWarn: 0.375,
  maxCharsPerLine: 42,
  maxLines: 2,
  labelExtraSeconds: 1,
  pauseGapSeconds: 0.5,
  minGapFrames: 2,
  narrationSyncSeconds: 1.5,
  narrationEstimateSecondsPerWord: 0.375,
  tailWarnSeconds: 0.5,
  settleSeconds: 0.5,
  settleOutcomeSeconds: 1,
  preRollSeconds: 0.5,
  narrationLeadInSeconds: 0.3,
  voiceOverTailSeconds: 0.7,
  errorFraction: 0.5,
  minMotionSeconds: 0.2,
  complexitySecondsPerExtraSubject: 0.25,
  minShotSeconds: 1.5,
  probeToleranceFrames: 2,
  stillMotionMax: 0.02,
  ambientMotionFloor: 0,
  cutScoreMin: 10,
  cutMatchFrames: 1.5,
  stallSeconds: 0.5,
  stallEdgeFraction: 0.2,
  silenceNoiseDb: -50,
  abruptEndDeltaDb: 20,
};

export function withThresholds(overrides: Partial<Thresholds> = {}): Thresholds {
  return { ...DEFAULT_THRESHOLDS, ...overrides };
}
