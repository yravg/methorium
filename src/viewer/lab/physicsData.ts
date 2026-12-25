import { z } from "zod";
import {
  checkSeries,
  integrate,
  matchesRecipe,
  levels,
  type PhysicsCase,
} from "../../../services/solvers/study";
import type { Recipe } from "./design";

const n = z.number(),
  positive = n.positive(),
  zero = n.nonnegative(),
  vector = z.tuple([n, n, n]);
const base = z.object({
  fictional: z.literal(true),
  id: z.literal("sample-jacket-lift"),
  recipe: z.record(z.string(), z.unknown()),
  level: z.enum(levels),
  method: z.string().min(1).max(150),
  limitations: z.array(z.string().max(1000)).max(24),
});
const summary = base.extend({
  cells: z.int().positive(),
  peakTime: zero,
  impulse: z.object({ x: n, y: n }),
  firstContactTime: zero.nullable(),
  firstHalfCellTime: zero.nullable().optional(),
  controls: z.object({ co: positive, dt: positive }).optional(),
  maxDeltaT: positive.optional(),
  maxCo: positive.optional(),
  diagnostics: z
    .object({
      observedMaxCo: zero.lt(1),
      minAlpha: n.gte(-1e-5),
      maxAlpha: n.lte(1.00001),
      maxPressureClosureN: zero.lt(0.01),
      maxSplitErrorN: zero.lt(0.01),
    })
    .optional(),
  minAlpha: n.gte(-1e-4).optional(),
  maxAlpha: n.lte(1.0001).optional(),
  maxCourant: zero.optional(),
  maxAlphaCourant: zero.optional(),
  conservation: z.object({
    maxRelativeError: zero.optional(),
    initialWaterM3: positive.optional(),
    admittedM3: positive.optional(),
    relativeError: zero.optional(),
    maxWaterErrorM3: zero.optional(),
    initial: positive.optional(),
    final: positive.optional(),
  }),
  tube: z.object({ x: n, y: n, diameter: positive }).optional(),
  plate: z.object({ xMin: n, xMax: n, yMin: n, yMax: n }).optional(),
  wave: z.object({ amplitudeM: zero, wavelengthM: positive }).optional(),
  speedMps: positive.optional(),
  observed: z.object({ peak: positive, peakTime: zero, pressure: n, pressureTime: zero }).optional(),
  peakForceN: n.optional(),
  peakForce: positive.optional(),
  sampleCount: z.int().positive().optional(),
});
const caseSchema = z.object({
  id: z.enum(["axial", "bending"]),
  appliedN: vector,
  appliedNm: vector,
  reactionN: vector,
  reactionNm: vector,
  forceResidualN: zero,
  momentResidualNm: zero,
  maxMisesMPa: positive,
  maxDisplacementMm: positive,
  nominalMPa: positive,
  scf: positive,
  strainEnergyJ: positive,
  externalWorkJ: positive,
  path: z
    .array(z.object({ distanceMm: positive, misesMPa: zero, scf: zero }))
    .min(3)
    .max(200),
});
const solid = base.extend({
  method: z.literal("structured-solid-calculix"),
  mesh: z.object({
    minScaledCornerJacobian: positive.max(1),
    chordLayers: z.int().positive(),
    braceLayers: z.int().positive(),
    nodes: z.int().positive(),
    elements: z.int().positive(),
    type: z.string().max(32),
  }),
  geometry: z.object({
    angleDeg: positive,
    chordLengthM: positive,
    braceLengthM: positive,
    weldLegM: positive,
  }),
  cases: z.array(caseSchema).length(2),
});
const channel = z.object({
  misesMPa: z.array(zero).min(3).max(300000),
  displacementMm: z.array(vector).min(3).max(300000),
});
const surface = z.object({
  vertices: z.array(vector).min(3).max(300000),
  triangles: z
    .array(z.tuple([z.int().nonnegative(), z.int().nonnegative(), z.int().nonnegative()]))
    .min(1)
    .max(500000),
  regions: z.array(z.enum(["chord", "brace", "weld"])).max(500000),
  fields: z.object({ axial: channel, bending: channel }),
});
const frame = z.object({
  t: zero,
  nx: z.int().min(2).max(1024),
  ny: z.int().min(2).max(1024),
  xMin: n,
  xMax: n,
  yMin: n,
  yMax: n,
  alpha: z.array(n.nullable()).max(1048576),
  p: z.array(n.nullable()).max(1048576),
});
const trace = z.object({
  t: zero,
  fx: n,
  fy: n,
  pMax: n,
  maxUnderAlpha: n.optional(),
  wetFraction: n.optional(),
  immersionM: n.optional(),
  meanOverPressurePa: n.optional(),
  pressureForceN: vector.optional(),
  viscousForceN: vector.optional(),
  meanUnderPressurePa: n.optional(),
  waterVolumeM3: n.optional(),
  forceN: vector.optional(),
  impulseNs: n.optional(),
});
const transient = summary.extend({
  history: z.array(trace).min(2).max(500000),
  frames: z.array(frame).min(2).max(500),
});
const header = z.object({ schema: z.literal("methorium-physics/1"), fictional: z.literal(true) }).strict();
const report = z.discriminatedUnion("kind", [
  header.extend({
    kind: z.literal("joint"),
    result: solid,
    surface,
    convergence: z.array(solid).min(1).max(3),
  }),
  header.extend({
    kind: z.enum(["impact", "offshore"]),
    result: transient,
    convergence: z.array(summary).min(1).max(3),
  }),
]);
export type Report = z.output<typeof report>;
export type SolidCase = z.output<typeof caseSchema>;
export type SolidReport = Extract<Report, { kind: "joint" }>;
export type FluidReport = Exclude<Report, SolidReport>;
function requireValid(valid: unknown, message: string): asserts valid {
  if (!valid) throw new Error(message);
}
const close = (a: number, b: number, eps = 1e-5) =>
  Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
function imbalance(a: number[], b: number[]) {
  return Math.hypot(...a.map((v, i) => v + b[i]!));
}
export function parsePhysics(input: unknown, recipe: Recipe, kind?: PhysicsCase): Report {
  const parsed = report.safeParse(input);
  if (!parsed.success)
    throw new Error("Incomplete physics report: " + parsed.error.issues[0]!.path.join("."));
  const job = parsed.data;
  requireValid(!kind || kind === job.kind, "Wrong solver case.");
  const { result: r, convergence: runs } = job;
  requireValid(
    runs.every(
      (v, i) =>
        v.method === r.method &&
        matchesRecipe(recipe, v.recipe) &&
        (i === 0 || levels.indexOf(v.level) > levels.indexOf(runs[i - 1]!.level)),
    ) &&
      matchesRecipe(recipe, r.recipe) &&
      runs.some((v) => v.level === r.level),
    "Stale geometry, inconsistent case or missing mesh. Load the matching recipe.",
  );
  if (job.kind === "joint") {
    const { surface: s, result: solid } = job;
    const size = s.vertices.length;
    requireValid(
      size <= solid.mesh.nodes &&
        s.triangles.length === s.regions.length &&
        new Set(s.regions).size === 3 &&
        s.triangles.every((t) => Math.max(...t) < size && new Set(t).size === 3),
      "Invalid joint connectivity.",
    );
    const [x, y] = recipe.baseBay,
      [a, b] = recipe.topBay;
    const length = recipe.levels - 1;
    const leg = [(x - a) / 2, (y - b) / 2, recipe.height] as const;
    const brace = [x - leg[0] / length, leg[1] / length, leg[2] / length] as const;
    const angle = Math.acos(
      leg.reduce((sum, d, i) => sum + d * brace[i]!, 0) / (Math.hypot(...leg) * Math.hypot(...brace)),
    );
    const area = Math.PI * recipe.braceWall * (recipe.braceDiameter - recipe.braceWall);
    const modulus =
      (Math.PI * (recipe.braceDiameter ** 4 - (recipe.braceDiameter - 2 * recipe.braceWall) ** 4)) /
      (32 * recipe.braceDiameter);
    for (const run of [solid, ...job.convergence]) {
      requireValid(
        run.cases[0]!.id === "axial" &&
          run.cases[1]!.id === "bending" &&
          close(run.geometry.weldLegM, recipe.braceWall) &&
          close(run.geometry.angleDeg, (angle * 180) / Math.PI),
        "Joint configuration mismatch.",
      );
      for (const c of run.cases) {
        requireValid(close(c.strainEnergyJ, c.externalWorkJ, 1e-4), "Elastic work mismatch.");
        requireValid(
          close(imbalance(c.appliedN, c.reactionN), c.forceResidualN) &&
            close(imbalance(c.appliedNm, c.reactionNm), c.momentResidualNm),
          "Inconsistent residual.",
        );
        const axial = c.id === "axial";
        requireValid(
          axial
            ? imbalance(c.appliedN, [-1e6 * Math.sin(angle), 0, -1e6 * Math.cos(angle)]) < 0.01
            : imbalance(c.appliedNm, [0, -1e5, 0]) < 0.01,
          "Unexpected load direction.",
        );
        requireValid(
          close(Math.hypot(...c.appliedN), axial ? 1e6 : 0) &&
            close(Math.hypot(...c.appliedNm), axial ? 0 : 1e5) &&
            close(c.nominalMPa, axial ? 1 / area : 0.1 / modulus),
          "Unexpected joint load or section stress.",
        );
        requireValid(
          imbalance(c.appliedN, c.reactionN) < 10 &&
            imbalance(c.appliedNm, c.reactionNm) < 10 &&
            c.forceResidualN < 10 &&
            c.momentResidualNm < 10,
          "Joint reactions do not balance.",
        );
        requireValid(
          c.path.every(
            (p, i) =>
              close(p.distanceMm, [0.4, 1, 2][i]! * recipe.legWall * 1000) &&
              close(p.scf, p.misesMPa / c.nominalMPa) &&
              (!i || p.distanceMm > c.path[i - 1]!.distanceMm),
          ) && close(c.path[0]!.scf, c.scf),
          "Inconsistent stress path.",
        );
      }
    }
    for (const c of solid.cases) {
      const f = s.fields[c.id];
      requireValid(
        f.misesMPa.length === size &&
          f.displacementMm.length === size &&
          f.misesMPa.every((v) => v <= c.maxMisesMPa + 0.001) &&
          f.displacementMm.every((v) => Math.hypot(...v) <= c.maxDisplacementMm + 0.001),
        "Invalid joint field.",
      );
    }
    requireValid(
      JSON.stringify(job.convergence.find((v) => v.level === solid.level)?.cases) ===
        JSON.stringify(solid.cases),
      "Inconsistent selected joint run.",
    );
  } else {
    const result = job.result;
    const isTube = job.kind === "impact";
    for (const v of [result, ...job.convergence]) {
      requireValid(
        v.method ===
          (isTube
            ? "OpenFOAM interFoam | 2D dam-break bore on a horizontal tube"
            : "OpenFOAM interFoam 3D two-phase mudmat entry") &&
          (isTube
            ? v.tube && close(v.tube.diameter, recipe.braceDiameter) && !v.plate
            : v.plate &&
              close(v.plate.xMax - v.plate.xMin, recipe.mudmat) &&
              close(v.plate.yMax - v.plate.yMin, recipe.matThickness) &&
              !v.tube &&
              v.wave &&
              v.speedMps),
        "Wrong VOF geometry or case.",
      );
      const b = v.conservation;
      const d = recipe.braceDiameter;
      requireValid(
        isTube
          ? v.tube &&
              close(v.tube.x, 4 * d) &&
              close(v.tube.y, 1.5 * d) &&
              b.initial &&
              close(b.initial, 8 * d * d) &&
              v.controls &&
              v.controls.co === result.controls?.co &&
              v.controls.dt === result.controls?.dt
          : v.plate &&
              close(v.plate.xMin, -recipe.mudmat / 2) &&
              v.plate.yMin === 0 &&
              v.maxCo !== undefined &&
              v.maxCo === result.maxCo &&
              v.maxDeltaT !== undefined &&
              v.maxDeltaT === result.maxDeltaT &&
              b.admittedM3 &&
              close(b.admittedM3, 324 * v.speedMps! * 0.55),
        "Geometry or time controls differ across meshes.",
      );
      requireValid(
        isTube
          ? b.initial &&
              b.final &&
              b.relativeError !== undefined &&
              b.maxRelativeError !== undefined &&
              b.maxRelativeError < 0.001 &&
              b.relativeError <= b.maxRelativeError &&
              close(Math.abs(b.initial - b.final) / b.initial, b.relativeError, 1e-8) &&
              v.maxCourant !== undefined &&
              v.maxCourant < 1 &&
              v.maxAlphaCourant !== undefined &&
              v.maxAlphaCourant < 1 &&
              v.minAlpha !== undefined &&
              v.maxAlpha !== undefined
          : b.initialWaterM3 &&
              b.admittedM3 &&
              b.maxWaterErrorM3 !== undefined &&
              b.maxWaterErrorM3 < 0.0001 * b.admittedM3 &&
              v.diagnostics &&
              v.speedMps === result.speedMps &&
              v.wave!.amplitudeM === result.wave!.amplitudeM &&
              v.wave!.wavelengthM === result.wave!.wavelengthM,
        "Water balance, flow controls or stability check failed.",
      );
      if (v !== result)
        requireValid(
          v.observed &&
            v.sampleCount &&
            v.sampleCount > 1 &&
            (isTube ? v.peakForce && close(v.peakForce, v.observed.peak) : v.peakForceN !== undefined),
          "Incomplete mesh comparison.",
        );
    }
    const values = checkSeries(result.history);
    const end = result.history.at(-1)!.t;
    requireValid(
      close(end, isTube ? 0.72 * Math.sqrt(recipe.braceDiameter / 0.6) : 0.55) &&
        close(result.frames.at(-1)!.t, end) &&
        result.frames.length === (isTube ? 24 : 11),
      "Incomplete solver window.",
    );
    if (isTube)
      requireValid(
        result.peakForce && close(result.peakForce, values.peak) && close(result.peakTime, values.peakTime),
        "Tube force mismatch.",
      );
    else {
      const high = result.history.reduce((a, b) => (a.fy >= b.fy ? a : b));
      const wet = result.history.find((x) => x.wetFraction !== undefined && x.wetFraction >= 0.005);
      requireValid(
        result.peakForceN !== undefined &&
          close(high.fy, result.peakForceN) &&
          close(high.t, result.peakTime) &&
          wet &&
          wet.t === result.firstContactTime,
        "Plate peak or wetting mismatch.",
      );
      requireValid(
        (result.history.find((x) => x.maxUnderAlpha !== undefined && x.maxUnderAlpha >= 0.5)?.t ?? null) ===
          result.firstHalfCellTime,
        "Inconsistent local wetting time.",
      );
      const budget = result.conservation;
      for (const h of result.history)
        requireValid(
          h.pressureForceN &&
            h.viscousForceN &&
            h.forceN &&
            h.meanUnderPressurePa !== undefined &&
            h.meanOverPressurePa !== undefined &&
            h.waterVolumeM3 !== undefined &&
            Math.abs(h.waterVolumeM3 - budget.initialWaterM3! - (budget.admittedM3! * h.t) / end) <
              0.0001 * budget.admittedM3! &&
            Math.abs(
              h.pressureForceN[2] - (h.meanUnderPressurePa - h.meanOverPressurePa) * recipe.mudmat ** 2,
            ) < 0.01 &&
            Math.abs(h.pressureForceN[2] + h.viscousForceN[2] - h.fy) < 0.01 &&
            h.fy === h.forceN[2] &&
            h.fx === h.forceN[0],
          "Plate pressure, load or inflow mismatch.",
        );
    }
    const current = job.convergence.find((v) => v.level === result.level)!;
    requireValid(
      current.cells === result.cells &&
        current.peakForceN === result.peakForceN &&
        current.peakTime === result.peakTime &&
        current.observed &&
        close(values.pressureTime, current.observed.pressureTime) &&
        current.sampleCount === result.history.length &&
        close(values.peak, current.observed.peak) &&
        close(values.pressure, current.observed.pressure) &&
        close(values.peakTime, current.observed.peakTime),
      "Force or pressure summary mismatch.",
    );
    for (const [i, f] of result.frames.entries()) {
      requireValid(
        f.alpha.length === f.nx * f.ny &&
          f.p.length === f.alpha.length &&
          f.xMax > f.xMin &&
          f.yMax > f.yMin &&
          (!i || f.t > result.frames[i - 1]!.t) &&
          f.t <= result.history.at(-1)!.t + 1e-5,
        "Invalid time or dimensions in a saved field.",
      );
      requireValid(
        f.alpha.some((a) => a !== null) &&
          f.alpha.every((a, j) =>
            a === null ? f.p[j] === null : a >= -1e-5 && a <= 1.00001 && f.p[j] !== null,
          ),
        "Invalid water fraction or pressure mask.",
      );
    }
    requireValid(
      result.firstContactTime !== null && result.firstContactTime <= result.history.at(-1)!.t,
      "No resolved wet contact.",
    );
    for (const channel of ["x", "y"] as const) {
      const total = integrate(result.history, channel === "x" ? "fx" : "fy");
      requireValid(
        close(total, result.impulse[channel], 1e-6),
        "Integrated force does not match saved impulse.",
      );
    }
  }
  return job;
}
