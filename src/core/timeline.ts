import type { EaseName } from "./easing";
import type { Actor, ActionName, Procedure } from "./schema";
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
  start: Seconds;
  end: Seconds;
  procStart: Minutes;
  procEnd: Minutes;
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
  tracks: Record<string, Track>;
}

export interface CompileResult {
  timeline: Timeline;
  findings: Finding[];
}
