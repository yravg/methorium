import { z } from "zod";
import type { Design } from "./design";
import reference from "../../../samples/jacket-lift.solvers.json";

const positive = z.number().positive();
const fields = z.object({
  fea: z.object({
    fictional: z.literal(true),
    id: z.string(),
    recipe: z.record(z.string(), z.unknown()),
    method: z.literal("gmsh-calculix"),
    loadCase: z.literal("suspended-gravity"),
    daf: positive,
    mesh: z.object({ nodes: z.int().positive(), elements: z.int().positive() }),
    relativeForceImbalance: z.number().nonnegative().max(0.001),
    maxAbsStressMPa: positive,
    maxDisplacementMm: positive,
    members: z
      .array(z.object({ id: z.string(), stressMPa: z.number(), displacementMm: z.number().nonnegative() }))
      .max(120),
  }),
  flow: z.object({
    fictional: z.literal(true),
    id: z.string(),
    memberId: z.string(),
    diameterM: positive,
    currentMps: positive,
    solver: z.literal("simpleFoam"),
    method: z.literal("steady-2d-rans"),
    iterations: z.int().positive(),
    dragNPerM: positive,
    wallPressureMinPa: z.number(),
    wallPressureMaxPa: z.number(),
    cd: positive,
    dragDriftPct: z.number().nonnegative(),
  }),
});
export type External = z.output<typeof fields>;
export function readFields({ cad, sim }: Design, file: unknown): External {
  if (cad.edits) throw Error("Solver results do not include part edits.");
  const parsed = fields.safeParse(file);
  if (!parsed.success) throw new Error("Invalid or incomplete external solver report.");
  const { fea, flow } = parsed.data;
  const tube = cad.members.find((m) => m.id === flow.memberId);
  const stresses = new Map(fea.members.map((m) => [m.id, m.stressMPa]));
  if (
    fea.id !== cad.id ||
    flow.id !== cad.id ||
    fea.daf !== sim.settings.daf ||
    flow.currentMps !== sim.settings.current ||
    !tube ||
    tube.diameter !== flow.diameterM ||
    flow.wallPressureMinPa > flow.wallPressureMaxPa ||
    Object.entries(cad.recipe).some(([k, v]) => JSON.stringify(fea.recipe[k]) !== JSON.stringify(v)) ||
    fea.members.length !== cad.members.length ||
    cad.members.some((m) => !stresses.has(m.id)) ||
    Math.abs(Math.max(...Array.from(stresses.values(), Math.abs)) - fea.maxAbsStressMPa) > 1e-8
  )
    throw new Error("Solver results are stale or belong to a different design.");
  return parsed.data;
}
export function sampleFields(design: Design) {
  try {
    return readFields(design, reference);
  } catch {
    return undefined;
  }
}
