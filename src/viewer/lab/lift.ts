import type { Recipe } from "../../../packages/cad-core";
import type { Settings } from "../../../services/solvers";
import type { Design } from "./design";
import type { Cad, Sim } from "../../core/manifests";

import type { CompileResult, CompileOptions, Procedure } from "../../core";
import { buildPacingPlan } from "../../core/pacing/plan";
import { checkPacing } from "../../core/pacing/checks";

export type Frame = { edges: [number,number][] };
export type Edits = Record<string, Frame | { diameter: number; wall: number } | { side: number; thickness: number }>;
import type { Suspension } from "../../core/suspension";
let motion: ((job:string)=>string) | undefined;
let screen: ((job: string) => string) | undefined;
let compiler: ((job:string)=>string) | undefined;
let loading: Promise<void> | undefined;

// Load on demand. Offline and hosted viewers run identical Rust code.
export function loadLift() {
  return loading ??= (async () => {
    const embedded = document.getElementById("lift-kernel");
    const url = embedded ? URL.createObjectURL(new Blob([
      Uint8Array.from(atob(embedded.textContent!), c => c.charCodeAt(0)),
    ], { type: "text/javascript" })) : new URL("part-tools/lift.mjs",document.baseURI).href;
    try {
      const wasm = await import(/* @vite-ignore */ url);
      screen = wasm.screen;
      compiler = wasm.build_procedure;
      motion = wasm.suspension;
      if (!screen || !motion) throw Error("Missing lift solver");
    } catch {
      throw Error("Rust screening unavailable. Prepare the CAD tools and rebuild.");
    } finally {
      if (embedded) URL.revokeObjectURL(url);
    }
  })();
}

export function solveLift(recipe: Recipe, edits: Edits, settings: Settings): Design {
  if (!screen) throw Error("Rust lift solver is unavailable.");
  try {
    return JSON.parse(screen(JSON.stringify({recipe, edits, settings})));
  } catch (e) { throw Error(String(e)); }
}

// Only native vs Wasm round-off is allowed. Use recomputed values for the Procedure.
function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number")
    return Math.abs(a-b) <= 1e-10 * Math.max(1, Math.abs(b));
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b;
  return Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length &&
    Object.entries(b).every(([key,value]) => Object.hasOwn(a,key) && same((a as Record<string,unknown>)[key],value));
}

export function verifyLift(cad: unknown, sim: unknown): {cad: Cad; sim: Sim; suspension:Suspension} {
  const c = cad as Design["cad"], s = sim as Design["sim"];
  const verified = solveLift(c.recipe, c.edits!, s.settings);
  if (!same(cad,verified.cad) || !same(sim,verified.sim)) throw Error("Part geometry or simulation is stale.");
  if (!motion) throw Error("Rust attitude profile unavailable.");
  const suspension = JSON.parse(motion(JSON.stringify({recipe:c.recipe,edits:c.edits,settings:s.settings})));
  return {cad: verified.cad as Cad, sim: verified.sim as Sim, suspension};
}

export function compileFrame(procedure:Procedure, {cad,sim}:Design, options:CompileOptions):CompileResult {
  if (!compiler) throw Error("Rebuild the Rust Procedure tools for Build mode.");
  const {timeline,findings} = JSON.parse(compiler(JSON.stringify({procedure,cad,sim,...options})));
  return { timeline, findings, pacing:timeline.steps.length ? checkPacing(buildPacingPlan(timeline)) : [] };
}
