import { poseAt, transform, type Pose } from "./suspension";
import { clamp01, easings } from "./easing";
import { hookPosition, liftPointOffset, planDirection, riggingDrop, type Vec3 } from "./geometry";
import type { CargoBargeActor, CraneVesselActor, JacketActor, SlingSetActor } from "./schema";
import type { Caption, DiscreteKey, LoadSupport, ScalarTrack, Timeline, TimedStep } from "./timeline";
import type { Degrees, Metres, Minutes, Seconds, Tonnes } from "./units";

export interface CraneState {
  slew: Degrees;
  hookElevation: Metres;
  hook: Vec3;
  hookLoad: Tonnes;
}

export interface BargeState {
  x: Metres;
  z: Metres;
  heading: Degrees;
}

export interface LoadState {
  pose?: Pose;
  /** Centre of the load base. */
  base: Vec3;
  yaw: Degrees;
  support: LoadSupport["mode"];
  liftPoints: Vec3[];
}

export interface RiggingSceneState {
  mode: "hook" | "load";
  hook: Vec3;
  /** Lower end of each sling. */
  ends: Vec3[];
}

/** The value of every track at one time. The renderer only applies this. */
export interface SceneState {
  t: Seconds;
  step: TimedStep | undefined;
  caption: Caption | undefined;
  cranes: Record<string, CraneState>;
  barges: Record<string, BargeState>;
  loads: Record<string, LoadState>;
  rigging: Record<string, RiggingSceneState>;
}

export function sampleScalar(tr: ScalarTrack, t: Seconds): number {
  const keys = tr.keys;
  const first = keys[0];
  if (!first) throw new Error("scalar track without keys");
  if (t <= first.t) return first.v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (t <= b.t) {
      const a = keys[i - 1]!;
      const span = b.t - a.t;
      const u = span > 0 ? clamp01((t - a.t) / span) : 1;
      return a.v + (b.v - a.v) * easings[b.ease](u);
    }
  }
  return keys[keys.length - 1]!.v;
}

export function sampleDiscrete<V>(keys: DiscreteKey<V>[], t: Seconds): V {
  let v = keys[0]?.v;
  if (v === undefined) throw new Error("discrete track without keys");
  for (const k of keys) {
    if (k.t <= t) v = k.v;
    else break;
  }
  return v;
}

function scalarAt(tl: Timeline, key: string, t: Seconds): number {
  const tr = tl.tracks[key];
  if (!tr || tr.kind !== "scalar") throw new Error(`missing scalar track ${key}`);
  return sampleScalar(tr, t);
}

function liftPoints(j: JacketActor, base: Vec3, yaw: Degrees): Vec3[] {
  const [a, b] = j.params.topBay;
  const fwd = planDirection(yaw);
  const side = planDirection(yaw + 90);
  const y = base.y + j.params.height;
  const corners: [number, number][] = [
    [a / 2, b / 2],
    [-a / 2, b / 2],
    [-a / 2, -b / 2],
    [a / 2, -b / 2],
  ];
  return corners.map(([u, v]) => ({
    x: base.x + fwd.x * u + side.x * v,
    y,
    z: base.z + fwd.z * u + side.z * v,
  }));
}

/** Pure lookup with interpolation: the scene at time t. */
export function evaluate(tl: Timeline, tIn: Seconds): SceneState {
  const t = Math.min(Math.max(tIn, 0), tl.duration);
  const cranes: Record<string, CraneState> = {};
  const barges: Record<string, BargeState> = {};
  const loads: Record<string, LoadState> = {};
  const rigging: Record<string, RiggingSceneState> = {};

  for (const [id, a] of Object.entries(tl.actors)) {
    if (a.asset === "vessel.cargo-barge") {
      barges[id] = { x: scalarAt(tl, `${id}.x`, t), z: scalarAt(tl, `${id}.z`, t), heading: a.placement.heading };
    } else if (a.asset === "vessel.crane-vessel") {
      const slew = scalarAt(tl, `${id}.slew`, t);
      const hookElevation = scalarAt(tl, `${id}.hookElevation`, t);
      cranes[id] = { slew, hookElevation, hook: hookPosition(a, slew, hookElevation), hookLoad: 0 };
    }
  }

  for (const [id, a] of Object.entries(tl.actors)) {
    if (a.asset !== "structure.jacket") continue;
    const tr = tl.tracks[`${id}.support`];
    if (!tr || tr.kind !== "support") continue;
    const s = sampleDiscrete(tr.keys, t);
    let base: Vec3;
    let yaw: Degrees;
    if (s.mode === "fixed") {
      base = { x: s.x, y: s.y, z: s.z };
      yaw = s.yaw;
    } else if (s.mode === "carrier") {
      const b = barges[s.carrier];
      const carrier = tl.actors[s.carrier] as CargoBargeActor;
      base = { x: (b?.x ?? carrier.placement.x) + s.dx, y: s.y, z: (b?.z ?? carrier.placement.z) + s.dz };
      yaw = carrier.placement.heading + s.yawOffset;
    } else {
      const c = cranes[s.crane]!;
      base = { x: c.hook.x, y: c.hookElevation - s.below, z: c.hook.z };
      yaw = c.slew + s.yawOffset;
      c.hookLoad += a.params.mass;
    }
    const profile=tl.suspension;
    if (!profile) {
      loads[id] = { base, yaw, support: s.mode, liftPoints: liftPoints(a, base, yaw) };
      continue;
    }
    let clearance=base.y+tl.site.waterDepth;
    for (const [name,b] of Object.entries(barges)) {
      const {loa,beam,freeboard}=(tl.actors[name] as CargoBargeActor).params;
      const outside=Math.hypot(base.x-b.x,base.z-b.z)-Math.hypot(loa,beam)/2-profile.radius;
      clearance=Math.min(clearance,Math.max(base.y-freeboard,outside));
    }
    const pose=poseAt(profile,yaw,base.y,clearance,s.mode==="hook");
    if (s.mode==="hook") base=transform(cranes[s.crane]!.hook,pose,{x:0,y:-s.below,z:0});
    const x=a.params.topBay[0]/2, z=a.params.topBay[1]/2;
    const points=[[-x,-z],[x,-z],[x,z],[-x,z]] as const;
    loads[id]={base,yaw,pose,support:s.mode,liftPoints:points.map(([x,z])=>
      transform(base,pose,{x,y:a.params.height,z}))};
  }

  for (const [id, a] of Object.entries(tl.actors)) {
    if (a.asset !== "rigging.sling-4") continue;
    const tr = tl.tracks[`${id}.rigging`];
    if (!tr || tr.kind !== "rigging") continue;
    const r = sampleDiscrete(tr.keys, t);
    const c = cranes[r.crane]!;
    const hook = c.hook;
    if (r.mode === "load" && loads[r.load]) {
      const load = loads[r.load]!;
      rigging[id] = { mode: "load", hook, ends: load.liftPoints };
      if (load.support === "hook") c.hookLoad += (a as SlingSetActor).params.mass;
    } else {
      rigging[id] = { mode: "hook", hook, ends: hangingEnds(a as SlingSetActor, tl, hook, c.slew) };
    }
  }

  const step = tl.steps.find((s) => t >= s.start && t < s.end) ?? (t >= tl.duration ? tl.steps[tl.steps.length - 1] : undefined);
  const caption = tl.captions.find((c) => t >= c.start && (t < c.end || (t >= tl.duration && c.end >= tl.duration)));
  return { t, step, caption, cranes, barges, loads, rigging };
}

/** Slings hanging free under the hook: spread a little, at the length they would have when rigged. */
function hangingEnds(slings: SlingSetActor, tl: Timeline, hook: Vec3, slew: Degrees): Vec3[] {
  const jacket = Object.values(tl.actors).find((a): a is JacketActor => a.asset === "structure.jacket");
  const spread = jacket ? liftPointOffset(jacket) * 0.25 : 2;
  const drop = jacket ? riggingDrop(slings, jacket) : slings.params.slingLength;
  const len = Number.isNaN(drop) ? slings.params.slingLength : drop;
  return [45, 135, 225, 315].map((deg) => {
    const d = planDirection(slew + deg);
    return { x: hook.x + d.x * spread, y: hook.y - len, z: hook.z + d.z * spread };
  });
}

export function craneActor(tl: Timeline, id: string): CraneVesselActor | undefined {
  const a = tl.actors[id];
  return a?.asset === "vessel.crane-vessel" ? a : undefined;
}

/**
 * Procedure clock at screen time t. It runs during a step's motion and during an author's hold,
 * and stands still during lead-in and settle, which are screen time only.
 */
export function procedureMinutesAt(tl: Timeline, tIn: Seconds): Minutes {
  const t = Math.min(Math.max(tIn, 0), tl.duration);
  const s = tl.steps.find((x) => t >= x.start && t < x.end) ?? tl.steps[tl.steps.length - 1];
  if (!s) return 0;
  if (t <= s.motionStart) return s.procStart;
  if (t < s.motionEnd) return s.procStart + ((s.procMotionEnd - s.procStart) * (t - s.motionStart)) / (s.motionEnd - s.motionStart);
  if (t < s.holdEnd) return s.procMotionEnd + ((s.procEnd - s.procMotionEnd) * (t - s.motionEnd)) / (s.holdEnd - s.motionEnd);
  return s.procEnd;
}
