import { sampleDiscrete, type Timeline } from "../../core";
import { readDesign, type Design } from "./design";
import type { Rates } from "./installedCost";

// Fictional planning calibration. The original jacket reproduces the authored
// Procedure at its reference hook load and 2,500 t capacity.
const reference = readDesign(new URLSearchParams());
export const referenceUse = reference.sim.hookLoad / reference.sim.settings.hookLimit;
export const referenceLength = reference.cad.recipe.slingLength;
export class CapacityError extends Error {}

export function installationTime(design: Design, timeline: Timeline, rates: Rates) {
  if (!(rates.workable > 0 && rates.workable <= 24 && rates.crane > 0))
    throw Error("Check crane capacity and weather availability.");
  const jacket = Object.keys(timeline.actors).find(id => timeline.actors[id]!.asset === "structure.jacket");
  const support = timeline.tracks[jacket + ".support"];
  if (!jacket || support?.kind !== "support") throw Error("Missing jacket support history.");
  let rigging = 0, loaded = 0;
  let capacity = Math.min(design.sim.settings.hookLimit, rates.crane);
  for (const step of timeline.steps) {
    const minutes = step.procMotionEnd - step.procStart;
    if (step.action === "attach" || step.action === "release") rigging += minutes;
    if (!["hoist","slew","lower","set-down"].includes(step.action)) continue;
    const state = sampleDiscrete(support.keys, step.motionStart);
    if (state.mode !== "hook" || state.crane !== step.actor) continue;
    const actor = timeline.actors[step.actor];
    if (actor?.asset !== "vessel.crane-vessel") throw Error("Missing linked crane.");
    capacity = Math.min(capacity, actor.params.crane.swl);
    loaded += minutes;
  }
  if (!loaded || !rigging) throw Error("Incomplete linked lift.");
  const use = design.sim.hookLoad / capacity;
  if (use > 1) throw new CapacityError("Crane capacity");
  const procedureMinutes = timeline.procedureDuration;
  const fixedMinutes = procedureMinutes - loaded - rigging;
  const riggingMinutes = rigging * design.cad.recipe.slingLength / referenceLength;
  // Half the loaded-motion time is fixed, half scales with relative hook use.
  const loadedMinutes = loaded * (0.5 + 0.5 * use / referenceUse);
  const minutes = fixedMinutes + riggingMinutes + loadedMinutes;
  const productiveHours = minutes / 60 + rates.extraHours;
  const hours = productiveHours * (24 / rates.workable);
  const weatherHours = hours - productiveHours;
  return { procedureMinutes, fixedMinutes, riggingMinutes, loadedMinutes, minutes, capacity,
    use, productiveHours, weatherHours, hours };
}
export type InstallationTime = ReturnType<typeof installationTime>;
