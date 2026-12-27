import type { EaseName } from "./easing";
import type { Actor, ActionName, Procedure } from "./schema";
import type { RuleResult } from "./pacing/types";
import type { Degrees, Metres, Minutes, Seconds } from "./units";

export interface ScalarKey {
  t: Seconds;
  v: number;
  /** Easing of the segment that ends at this key. */
  ease: EaseName;
}

export interface ScalarTrack {
  kind: "scalar";
  unit: "m" | "deg";
  keys: ScalarKey[];
}

/** Where a load is held. The renderer never decides this; the compiler does. */
export type LoadSupport =
  | { mode: "carrier"; carrier: string; dx: Metres; dz: Metres; y: Metres; yawOffset: Degrees }
  | { mode: "hook"; crane: string; below: Metres; yawOffset: Degrees }
  | { mode: "fixed"; x: Metres; y: Metres; z: Metres; yaw: Degrees };

export type RiggingState = { mode: "hook"; crane: string } | { mode: "load"; crane: string; load: string };

export interface DiscreteKey<V> {
  t: Seconds;
  v: V;
}

export interface SupportTrack {
  kind: "support";
  keys: DiscreteKey<LoadSupport>[];
}

export interface RiggingTrack {
  kind: "rigging";
  keys: DiscreteKey<RiggingState>[];
}

export type Track = ScalarTrack | SupportTrack | RiggingTrack;

export interface TimedStep {
  id: string;
  index: number;
  title: string;
  action: ActionName;
  actor: string;
  /** Shot start and end on the screen clock. */
  start: Seconds;
  end: Seconds;
  /** The motion runs from motionStart to motionEnd; the shot holds still before and after. */
  motionStart: Seconds;
  motionEnd: Seconds;
  /** End of the author's hoist hold, if any (equals motionEnd otherwise). Procedure time runs during it. */
  holdEnd: Seconds;
  /** The end state of the motion is the point of the step; it gets the longer settle. */
  outcome: boolean;
  procStart: Minutes;
  /** Procedure minute at which the motion ends (before any hold). */
  procMotionEnd: Minutes;
  procEnd: Minutes;
}

/** A voice-over clip placed on the timeline (see core/voiceover.ts and ADR 0009). */
export interface TimedNarration {
  stepId: string;
  /** Clip file name without folder, as yravg-vo writes it: `<id>.mp3`. */
  clip: string;
  text: string;
  spoken: string;
  /** When the clip starts playing (its lead-in silence first). */
  clipStart: Seconds;
  clipSeconds: Seconds;
  /** When the first word is heard. */
  speechStart: Seconds;
  speechSeconds: Seconds;
}

export interface Caption {
  stepId: string;
  start: Seconds;
  end: Seconds;
  text: string;
}

export type Severity = "error" | "warning" | "info";

/** A domain check result. A visual aid for review, not an engineering check. */
export interface Finding {
  severity: Severity;
  code: string;
  stepId?: string;
  message: string;
}

export interface Timeline {
  suspension?: import("./suspension").Suspension;
  procedureId: string;
  title: string;
  libraryVersion: string;
  duration: Seconds;
  procedureDuration: Minutes;
  site: Procedure["site"];
  actors: Record<string, Actor>;
  assumed: string[];
  steps: TimedStep[];
  captions: Caption[];
  /** Voice-over clips, one per narrated Step. Empty when no voice-over is linked. */
  narration: TimedNarration[];
  tracks: Record<string, Track>;
}

export interface CompileResult {
  timeline: Timeline;
  /** Domain checks on the Procedure. */
  findings: Finding[];
  /** Pacing checks on the compiled shots, captions and motions. Not Findings. */
  pacing: RuleResult[];
}
