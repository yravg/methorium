import type { Suspension } from "./suspension";
import { blockedCompile, compile, type CompileOptions } from "./compile";
import { sampleDiscrete, sampleScalar } from "./evaluate";
import { agrees, Cad, Sim } from "./manifests";
import type { Procedure } from "./schema";
import type { CompileResult } from "./timeline";
import type { Metres } from "./units";

const SPLASH_FLOOR: Metres = -10;

function inherit(p: Procedure, cad: Cad): Procedure {
  const { height, topBay, baseBay, levels, legDiameter, mudmat, slingLength } = cad.recipe;
  const actors = structuredClone(p.actors);
  for (const actor of Object.values(actors)) {
    if (actor.asset === "structure.jacket") {
      const values = { height, topBay, baseBay, levels, legDiameter, mudmat, mass: cad.mass };
      Object.assign(actor.params, values);
      actor.assumed = actor.assumed.filter(key => !Object.hasOwn(values, key));
    } else if (actor.asset === "rigging.sling-4") {
      actor.params.slingLength = slingLength;
      actor.assumed = actor.assumed.filter(key => key !== "slingLength");
    }
  }
  return { ...p, actors, cadManifest: undefined, simManifest: undefined };
}

function checkMotion({ timeline, findings }: CompileResult, jacket: string, sim: Sim): void {
  const support = timeline.tracks[`${jacket}.support`];
  if (support?.kind !== "support") return;
  const { hookLimit, slingLimit, yieldMPa, speedLimit } = sim.settings;
  const tension = Math.max(...sim.tensions);
  const stress = Math.max(...sim.stressMPa);

  for (const step of timeline.steps) {
    const { action, actor, motionStart, motionEnd } = step;
    if (action !== "hoist" && action !== "lower" && action !== "set-down" && action !== "slew") continue;
    // Lift-off takes support at motionStart. Set-down relinquishes it only at motionEnd.
    const held = sampleDiscrete(support.keys, motionStart);
    if (held.mode !== "hook" || held.crane !== actor) continue;
    const track = timeline.tracks[`${actor}.${action === "slew" ? "slew" : "hookElevation"}`];
    if (track?.kind !== "scalar") continue;
    const from = sampleScalar(track, motionStart);
    const to = sampleScalar(track, motionEnd);
    if (from === to) continue;
    const warn = (code: string, message: string) => findings.push({ severity: "warning", stepId: step.id, code, message });
    if (sim.hookLoad > hookLimit) {
      warn("sim-hook-limit", `Advisory hook load ${sim.hookLoad.toFixed(1)} t exceeds ${hookLimit.toFixed(1)} t.`);
    }
    if (tension > slingLimit) {
      warn("sim-sling-limit", `Advisory maximum sling tension ${tension.toFixed(1)} t exceeds ${slingLimit.toFixed(1)} t.`);
    }
    if (stress > yieldMPa) {
      warn("sim-yield", `Advisory maximum leg stress ${stress.toFixed(1)} MPa exceeds ${yieldMPa.toFixed(1)} MPa.`);
    }
    // Intersect the swept jacket, not the hook, with the splash zone. Exclude holds and screen pacing.
    if (action === "slew" || to >= from || to - held.below > 0 ||
        from - held.below + sim.recipe.height < SPLASH_FLOOR) continue;
    const speed = (from - to) / (60 * (step.procMotionEnd - step.procStart));
    if (speed > speedLimit) {
      warn("sim-splash-speed", `Mean lowering rate ${speed.toFixed(4)} m/s exceeds ${speedLimit.toFixed(4)} m/s in the splash zone.`);
    }
  }
}

/** Resolve only declared links. The caller supplies decoded JSON; core never follows a path. */
export function compileLinked(
  procedure: Procedure, cad: unknown, sim: unknown, options: CompileOptions = {},
  verifyParts?: (cad: unknown, sim: unknown) => {cad: Cad; sim: Sim; suspension:Suspension},
): CompileResult {
  const { id, cadManifest, simManifest } = procedure;
  if (cadManifest === undefined && simManifest === undefined) return compile(procedure, undefined, options);
  const fail = (code: string, message: string) => blockedCompile(procedure, code, message);
  if (!cadManifest || cad == null) return fail("cad-missing", `Missing CAD manifest for ${id}.`);
  let pair: {cad: Cad; sim: Sim; suspension:Suspension} | undefined;
  if (typeof cad === "object" && Object.hasOwn(cad,"edits")) {
    if (!simManifest || sim == null) return fail("sim-missing","Part edits require the matching lift simulation.");
    if (!verifyParts) return fail("sim-invalid","Rust verification required for part edits.");
    try { pair = verifyParts(cad,sim); }
    catch { return fail("sim-stale","Recalculate the simulation for these exact part edits."); }
  }
  const model = pair ? {success:true as const,data:pair.cad} : Cad.safeParse(cad);
  if (!model.success) return fail("cad-invalid", `Invalid ${cadManifest}: ${model.error.issues[0]!.message}.`);
  if (cadManifest !== `cad/${id}/manifest.json` || model.data.id !== id || model.data.recipe.id !== id) {
    return fail("cad-mismatch", `CAD path and manifest IDs must match ${id}.`);
  }
  const jackets = Object.keys(procedure.actors).filter(key => procedure.actors[key]!.asset === "structure.jacket");
  if (jackets.length !== 1) return fail("cad-target", "A linked Procedure requires exactly one jacket.");
  const resolved = inherit(procedure, model.data);
  if (simManifest === undefined) return compile(resolved, undefined, options);
  if (sim == null) return fail("sim-missing", `Missing simulation manifest for ${id}.`);
  const analysis = pair ? {success:true as const,data:pair.sim} : Sim.safeParse(sim);
  if (!analysis.success) return fail("sim-invalid", `Invalid ${simManifest}: ${analysis.error.issues[0]!.message}.`);
  const data = analysis.data;
  if (simManifest !== `sim/${id}/manifest.json` || data.id !== id || data.recipe.id !== id) {
    return fail("sim-mismatch", `Simulation path and manifest IDs must match ${id}.`);
  }
  // Both recipes are normalized by the same strict schema before exact comparison.
  if (JSON.stringify(data.recipe) !== JSON.stringify(model.data.recipe) ||
      !agrees(data.hookLoad, model.data.mass * data.settings.daf)) {
    return fail("sim-stale", `Simulation no longer matches ${cadManifest}. Re-run the analysis.`);
  }
  const result = compile(resolved, undefined, options);
  if (pair) result.timeline.suspension=pair.suspension;
  checkMotion(result, jackets[0]!, data);
  return result;
}
