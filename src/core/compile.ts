import { ASSET_ACTIONS, LIBRARY_VERSION } from "./library";
import { hookPosition, riggingDrop } from "./geometry";
import type {
  CargoBargeActor,
  CraneVesselActor,
  JacketActor,
  Procedure,
  SlingSetActor,
  Step,
} from "./schema";
import type {
  CompileResult,
  Finding,
  LoadSupport,
  RiggingState,
  RiggingTrack,
  ScalarTrack,
  SupportTrack,
  TimedNarration,
  TimedStep,
  Timeline,
  Track,
} from "./timeline";
import { buildPacingPlan, captionWindow, planStepTiming } from "./pacing/plan";
import { checkPacing } from "./pacing/checks";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./pacing/thresholds";
import { toScreenSeconds, type Metres, type Seconds } from "./units";
import { matchVoiceOver, type VoiceOverManifest } from "./voiceover";

/** Minimum gap between hook and boom tip. Below this the hook block would two-block. */
export const TWO_BLOCK_GAP: Metres = 5;
/** How far the hook may be off the load centre in plan when rigging is attached. */
export const ATTACH_PLAN_TOLERANCE: Metres = 1;
/** Actions whose end state is the point of the step. They get the longer settle hold. */
const OUTCOME_ACTIONS: ReadonlySet<string> = new Set(["attach", "set-down", "release"]);
/** Fraction of an attach step spent moving the hook; the rest is connecting slings. */
const ATTACH_MOVE_FRACTION = 0.6;

interface Ctx {
  p: Procedure;
  tracks: Record<string, Track>;
  findings: Finding[];
}

function scalar(ctx: Ctx, key: string, unit: "m" | "deg", initial: number): ScalarTrack {
  const existing = ctx.tracks[key];
  if (existing && existing.kind === "scalar") return existing;
  const tr: ScalarTrack = { kind: "scalar", unit, keys: [{ t: 0, v: initial, ease: "linear" }] };
  ctx.tracks[key] = tr;
  return tr;
}

function current(tr: ScalarTrack): number {
  const last = tr.keys[tr.keys.length - 1];
  if (!last) throw new Error("scalar track without keys");
  return last.v;
}

/** Hold the current value until t0, then ease to v1 at t1. */
function move(tr: ScalarTrack, t0: Seconds, t1: Seconds, v1: number): void {
  const v0 = current(tr);
  const lastT = tr.keys[tr.keys.length - 1]?.t ?? 0;
  if (t0 > lastT) tr.keys.push({ t: t0, v: v0, ease: "linear" });
  tr.keys.push({ t: t1, v: v1, ease: "inOut" });
}

function supportTrack(ctx: Ctx, load: string): SupportTrack {
  const tr = ctx.tracks[`${load}.support`];
  if (!tr || tr.kind !== "support") throw new Error(`no support track for ${load}`);
  return tr;
}

function riggingTrack(ctx: Ctx, rig: string): RiggingTrack {
  const tr = ctx.tracks[`${rig}.rigging`];
  if (!tr || tr.kind !== "rigging") throw new Error(`no rigging track for ${rig}`);
  return tr;
}

function lastOf<V>(keys: { v: V }[]): V {
  const k = keys[keys.length - 1];
  if (!k) throw new Error("discrete track without keys");
  return k.v;
}

function setDiscrete<V>(keys: { t: Seconds; v: V }[], t: Seconds, v: V): void {
  keys.push({ t, v });
}

function actorsOf<A extends Procedure["actors"][string]["asset"]>(
  p: Procedure,
  asset: A,
): [string, Extract<Procedure["actors"][string], { asset: A }>][] {
  return Object.entries(p.actors).filter(
    (e): e is [string, Extract<Procedure["actors"][string], { asset: A }>] => e[1].asset === asset,
  );
}

/** World pose of a load's base centre at the end of the compiled tracks so far. */
function loadPose(ctx: Ctx, loadId: string): { x: Metres; y: Metres; z: Metres; yaw: number } {
  const s = lastOf(supportTrack(ctx, loadId).keys);
  if (s.mode === "fixed") return { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
  if (s.mode === "carrier") {
    const carrier = ctx.p.actors[s.carrier] as CargoBargeActor;
    const x = current(scalar(ctx, `${s.carrier}.x`, "m", carrier.placement.x)) + s.dx;
    const z = current(scalar(ctx, `${s.carrier}.z`, "m", carrier.placement.z)) + s.dz;
    return { x, y: s.y, z, yaw: carrier.placement.heading + s.yawOffset };
  }
  const crane = ctx.p.actors[s.crane] as CraneVesselActor;
  const slew = current(scalar(ctx, `${s.crane}.slew`, "deg", crane.params.crane.initialSlew));
  const hookY = current(scalar(ctx, `${s.crane}.hookElevation`, "m", crane.params.crane.initialHookElevation));
  const h = hookPosition(crane, slew, hookY);
  return { x: h.x, y: hookY - s.below, z: h.z, yaw: slew + s.yawOffset };
}

/** The rigging and load currently connected to a crane's hook, if any. */
function riggedLoad(ctx: Ctx, craneId: string): { rig: string; load: string } | undefined {
  for (const [rigId] of actorsOf(ctx.p, "rigging.sling-4")) {
    const r = lastOf(riggingTrack(ctx, rigId).keys);
    if (r.mode === "load" && r.crane === craneId) return { rig: rigId, load: r.load };
  }
  return undefined;
}

function checkTwoBlock(ctx: Ctx, step: Step, crane: CraneVesselActor, hookY: Metres): void {
  const limit = crane.params.crane.boomTipElevation - TWO_BLOCK_GAP;
  if (hookY > limit) {
    ctx.findings.push({
      severity: "error",
      code: "hook-two-block",
      stepId: step.id,
      message: `Hook at ${hookY.toFixed(1)} m is above the ${limit.toFixed(1)} m limit (boom tip less ${TWO_BLOCK_GAP} m).`,
    });
  }
}

function compileStep(ctx: Ctx, step: Step, t0: Seconds, motionEnd: Seconds): void {
  const { p } = ctx;
  const seabed = -p.site.waterDepth;

  if (step.action === "sail") {
    const barge = p.actors[step.actor] as CargoBargeActor;
    for (const [craneId] of actorsOf(p, "vessel.crane-vessel")) {
      const rl = riggedLoad(ctx, craneId);
      if (!rl) continue;
      const s = lastOf(supportTrack(ctx, rl.load).keys);
      if (s.mode === "carrier" && s.carrier === step.actor) {
        ctx.findings.push({
          severity: "error",
          code: "sail-with-rigged-load",
          stepId: step.id,
          message: `${step.actor} would sail while ${rl.load} is rigged to ${craneId} and still on deck.`,
        });
      }
    }
    move(scalar(ctx, `${step.actor}.x`, "m", barge.placement.x), t0, motionEnd, step.to.x);
    move(scalar(ctx, `${step.actor}.z`, "m", barge.placement.z), t0, motionEnd, step.to.z);
    return;
  }

  const crane = p.actors[step.actor] as CraneVesselActor;
  const slewTr = scalar(ctx, `${step.actor}.slew`, "deg", crane.params.crane.initialSlew);
  const hookTr = scalar(ctx, `${step.actor}.hookElevation`, "m", crane.params.crane.initialHookElevation);

  switch (step.action) {
    case "attach": {
      const load = p.actors[step.load];
      const rig = p.actors[step.rigging];
      if (load?.asset !== "structure.jacket" || rig?.asset !== "rigging.sling-4") {
        ctx.findings.push({
          severity: "error",
          code: "attach-bad-reference",
          stepId: step.id,
          message: `attach needs a structure.jacket load and a rigging.sling-4 rigging; got "${step.load}" and "${step.rigging}".`,
        });
        return;
      }
      const pose = loadPose(ctx, step.load);
      const hook = hookPosition(crane, current(slewTr), current(hookTr));
      const off = Math.hypot(hook.x - pose.x, hook.z - pose.z);
      if (off > ATTACH_PLAN_TOLERANCE) {
        ctx.findings.push({
          severity: "error",
          code: "hook-not-over-load",
          stepId: step.id,
          message: `Hook is ${off.toFixed(2)} m off the centre of ${step.load} in plan (limit ${ATTACH_PLAN_TOLERANCE} m).`,
        });
      }
      const drop = riggingDrop(rig as SlingSetActor, load as JacketActor);
      if (Number.isNaN(drop)) {
        ctx.findings.push({
          severity: "error",
          code: "slings-too-short",
          stepId: step.id,
          message: `Slings of ${step.rigging} are shorter than the distance from hook to lift points.`,
        });
        return;
      }
      const hookY = pose.y + (load as JacketActor).params.height + drop;
      checkTwoBlock(ctx, step, crane, hookY);
      move(hookTr, t0, t0 + (motionEnd - t0) * ATTACH_MOVE_FRACTION, hookY);
      setDiscrete(riggingTrack(ctx, step.rigging).keys, motionEnd, {
        mode: "load",
        crane: step.actor,
        load: step.load,
      } satisfies RiggingState);
      return;
    }
    case "hoist": {
      const hookY = current(hookTr) + step.by;
      checkTwoBlock(ctx, step, crane, hookY);
      const rl = riggedLoad(ctx, step.actor);
      if (rl) {
        const sup = supportTrack(ctx, rl.load);
        const s = lastOf(sup.keys);
        if (s.mode !== "hook") {
          const pose = loadPose(ctx, rl.load);
          const slew = current(slewTr);
          setDiscrete<LoadSupport>(sup.keys, t0, {
            mode: "hook",
            crane: step.actor,
            below: current(hookTr) - pose.y,
            yawOffset: pose.yaw - slew,
          });
          const load = p.actors[rl.load] as JacketActor;
          const rig = p.actors[rl.rig] as SlingSetActor;
          const hookLoad = load.params.mass + rig.params.mass;
          if (hookLoad > crane.params.crane.swl) {
            ctx.findings.push({
              severity: "error",
              code: "over-swl",
              stepId: step.id,
              message: `Hook load ${hookLoad} t exceeds crane SWL ${crane.params.crane.swl} t.`,
            });
          }
        }
      }
      move(hookTr, t0, motionEnd, hookY);
      return;
    }
    case "slew": {
      const rl = riggedLoad(ctx, step.actor);
      if (rl && lastOf(supportTrack(ctx, rl.load).keys).mode !== "hook") {
        ctx.findings.push({
          severity: "error",
          code: "slew-with-landed-load",
          stepId: step.id,
          message: `${rl.load} is rigged but still landed; hoist it clear before slewing.`,
        });
      }
      move(slewTr, t0, motionEnd, step.to);
      return;
    }
    case "lower": {
      const rl = riggedLoad(ctx, step.actor);
      const s = rl ? lastOf(supportTrack(ctx, rl.load).keys) : undefined;
      const below = s && s.mode === "hook" ? s.below : 0;
      let base = step.toElevation;
      if (s && s.mode === "hook" && base < seabed) {
        ctx.findings.push({
          severity: "error",
          code: "below-seabed",
          stepId: step.id,
          message: `Target ${base} m is below the seabed at ${seabed} m; clamped to the seabed.`,
        });
        base = seabed;
      }
      const hookY = base + below;
      if (hookY > current(hookTr)) {
        ctx.findings.push({
          severity: "warning",
          code: "lower-raises",
          stepId: step.id,
          message: `lower to ${step.toElevation} m moves the hook up; use hoist.`,
        });
      }
      move(hookTr, t0, motionEnd, hookY);
      return;
    }
    case "set-down": {
      const sup = p.actors[step.load] ? supportTrack(ctx, step.load) : undefined;
      const s = sup ? lastOf(sup.keys) : undefined;
      if (!sup || !s || s.mode !== "hook" || s.crane !== step.actor) {
        ctx.findings.push({
          severity: "error",
          code: "set-down-not-on-hook",
          stepId: step.id,
          message: `${step.load} is not hanging on the hook of ${step.actor}.`,
        });
        return;
      }
      move(hookTr, t0, motionEnd, seabed + s.below);
      const pose = loadPose(ctx, step.load);
      setDiscrete<LoadSupport>(sup.keys, motionEnd, { mode: "fixed", x: pose.x, y: seabed, z: pose.z, yaw: pose.yaw });
      const tgt = p.site.target;
      const miss = Math.hypot(pose.x - tgt.x, pose.z - tgt.z);
      const d = (((pose.yaw - tgt.heading) % 90) + 90) % 90;
      const yawMiss = Math.min(d, 90 - d);
      ctx.findings.push(
        miss <= step.tolerance
          ? {
              severity: "info",
              code: "set-down-in-tolerance",
              stepId: step.id,
              message: `Set-down offset ${miss.toFixed(2)} m, within ${step.tolerance} m. Heading off by ${yawMiss.toFixed(1)}°.`,
            }
          : {
              severity: "error",
              code: "set-down-out-of-tolerance",
              stepId: step.id,
              message: `Set-down misses the target by ${miss.toFixed(2)} m (tolerance ${step.tolerance} m).`,
            },
      );
      return;
    }
    case "release": {
      const rt = p.actors[step.rigging] ? riggingTrack(ctx, step.rigging) : undefined;
      const r = rt ? lastOf(rt.keys) : undefined;
      if (!rt || !r || r.mode !== "load") {
        ctx.findings.push({
          severity: "error",
          code: "release-not-attached",
          stepId: step.id,
          message: `${step.rigging} is not connected to a load.`,
        });
        return;
      }
      if (lastOf(supportTrack(ctx, r.load).keys).mode === "hook") {
        ctx.findings.push({
          severity: "error",
          code: "release-load-hanging",
          stepId: step.id,
          message: `${r.load} still hangs on the hook; set it down before releasing rigging.`,
        });
        return;
      }
      setDiscrete<RiggingState>(rt.keys, motionEnd, { mode: "hook", crane: step.actor });
      return;
    }
  }
}

/**
 * Compile a validated Procedure into a Timeline. Pure: same input gives the same output.
 * Domain problems become Findings; they never throw.
 */
export interface CompileOptions {
  /** A parsed yravgVoiceOver manifest (parseVoiceOver). Shots grow to fit each clip. */
  voiceOver?: VoiceOverManifest;
}

/** A broken link must never produce a playable Timeline with old Actor parameters. */
export function blockedCompile(p: Procedure, code: string, message: string): CompileResult {
  return {
    timeline: {
      procedureId: p.id, title: p.title, libraryVersion: LIBRARY_VERSION, site: structuredClone(p.site),
      duration: 0, procedureDuration: 0, actors: {}, assumed: [], tracks: {}, steps: [], captions: [], narration: [],
    },
    findings: [{ severity: "error", code, message }],
    pacing: [],
  };
}

export function compile(p: Procedure, cfg: Thresholds = DEFAULT_THRESHOLDS, options: CompileOptions = {}): CompileResult {
  if (p.cadManifest !== undefined || p.simManifest !== undefined) {
    return blockedCompile(p, "manifest-unresolved", "Resolve the declared manifests with compileLinked before playback.");
  }
  const ctx: Ctx = { p, tracks: {}, findings: [] };
  const vo = options.voiceOver ? matchVoiceOver(p, options.voiceOver) : undefined;
  if (vo) ctx.findings.push(...vo.findings);

  for (const [id, a] of Object.entries(p.actors)) {
    for (const key of a.assumed) {
      if (!(key in a.params)) {
        ctx.findings.push({
          severity: "warning",
          code: "assumed-unknown-param",
          message: `${id}.assumed names "${key}", which is not a parameter of ${a.asset}.`,
        });
      }
    }
  }

  for (const [id, b] of actorsOf(p, "vessel.cargo-barge")) {
    scalar(ctx, `${id}.x`, "m", b.placement.x);
    scalar(ctx, `${id}.z`, "m", b.placement.z);
  }
  const cranes = actorsOf(p, "vessel.crane-vessel");
  for (const [id, c] of cranes) {
    scalar(ctx, `${id}.slew`, "deg", c.params.crane.initialSlew);
    scalar(ctx, `${id}.hookElevation`, "m", c.params.crane.initialHookElevation);
  }
  for (const [id, j] of actorsOf(p, "structure.jacket")) {
    const carrier = p.actors[j.restsOn];
    if (carrier?.asset !== "vessel.cargo-barge") {
      ctx.findings.push({
        severity: "error",
        code: "rests-on-not-carrier",
        message: `${id}.restsOn "${j.restsOn}" is not a vessel.cargo-barge.`,
      });
      ctx.tracks[`${id}.support`] = {
        kind: "support",
        keys: [{ t: 0, v: { mode: "fixed", x: p.site.target.x, y: -p.site.waterDepth, z: p.site.target.z, yaw: 0 } }],
      };
      continue;
    }
    ctx.tracks[`${id}.support`] = {
      kind: "support",
      keys: [{ t: 0, v: { mode: "carrier", carrier: j.restsOn, dx: 0, dz: 0, y: carrier.params.freeboard, yawOffset: 0 } }],
    };
  }
  const firstCrane = cranes[0]?.[0];
  for (const [id] of actorsOf(p, "rigging.sling-4")) {
    if (!firstCrane) {
      ctx.findings.push({ severity: "error", code: "no-crane", message: `Rigging ${id} needs a crane vessel.` });
      continue;
    }
    ctx.tracks[`${id}.rigging`] = { kind: "rigging", keys: [{ t: 0, v: { mode: "hook", crane: firstCrane } }] };
  }

  const steps: TimedStep[] = [];
  const captions: Timeline["captions"] = [];
  const narration: TimedNarration[] = [];
  let t: Seconds = 0;
  let proc = 0;
  p.steps.forEach((step, index) => {
    const pace = step.pace ?? p.pace;
    const holdMin = step.action === "hoist" ? step.hold : 0;
    const caption = `${index + 1} · ${step.title}`;
    const clip = vo?.clips.get(step.id);
    const speechOffset = clip ? Math.max(cfg.narrationLeadInSeconds, clip.leadIn) : 0;
    const timing = planStepTiming(
      {
        caption,
        motionSeconds: toScreenSeconds(step.duration, pace),
        holdSeconds: toScreenSeconds(holdMin, pace),
        outcome: OUTCOME_ACTIONS.has(step.action),
        ...(clip ? { narrationSeconds: clip.speechSeconds, narrationStart: speechOffset } : {}),
      },
      cfg,
    );
    const motionStart = t + timing.leadIn;
    const motionEnd = motionStart + timing.motionSeconds;
    const end = t + timing.length;
    steps.push({
      id: step.id,
      index,
      title: step.title,
      action: step.action,
      actor: step.actor,
      start: t,
      end,
      motionStart,
      motionEnd,
      holdEnd: motionEnd + toScreenSeconds(holdMin, pace),
      outcome: OUTCOME_ACTIONS.has(step.action),
      procStart: proc,
      procMotionEnd: proc + step.duration,
      procEnd: proc + step.duration + holdMin,
    });
    captions.push({ stepId: step.id, ...captionWindow(t, end, cfg), text: caption });
    if (clip) {
      narration.push({
        stepId: step.id,
        clip: `${clip.id}.mp3`,
        text: clip.text,
        spoken: clip.spoken,
        clipStart: t + speechOffset - clip.leadIn,
        clipSeconds: clip.clipSeconds,
        speechStart: t + speechOffset,
        speechSeconds: clip.speechSeconds,
      });
    }

    const actor = p.actors[step.actor];
    if (!actor) {
      ctx.findings.push({ severity: "error", code: "unknown-actor", stepId: step.id, message: `No actor "${step.actor}".` });
    } else if (!ASSET_ACTIONS[actor.asset].includes(step.action)) {
      ctx.findings.push({
        severity: "error",
        code: "action-not-supported",
        stepId: step.id,
        message: `${actor.asset} does not support "${step.action}".`,
      });
    } else {
      compileStep(ctx, step, motionStart, motionEnd);
    }
    t = end;
    proc += step.duration + holdMin;
  });

  const assumed = Object.entries(p.actors).flatMap(([id, a]) => a.assumed.map((k) => `${id}.${k}`));

  const timeline: Timeline = {
    procedureId: p.id,
    title: p.title,
    libraryVersion: LIBRARY_VERSION,
    duration: t,
    procedureDuration: proc,
    site: structuredClone(p.site),
    actors: structuredClone(p.actors),
    assumed,
    steps,
    captions,
    narration,
    tracks: ctx.tracks,
  };
  return { timeline, findings: ctx.findings, pacing: checkPacing(buildPacingPlan(timeline), cfg) };
}

