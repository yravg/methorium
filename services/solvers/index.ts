import { z } from "zod";

// Keep the standalone Node entry point independent of the CAD builder and UI.
const positive = z.number().positive();
const point = z.object({ x: z.number(), y: z.number(), z: z.number() });
const bay = z.tuple([positive, positive]);
const identity = { fictional: z.literal(true), id: z.string().regex(/^[a-z][a-z0-9-]*$/) };
const recipeSchema = z.strictObject({
  ...identity, height: positive, topBay: bay, baseBay: bay, levels: z.int().min(2).max(10),
  legDiameter: positive, legWall: positive, braceDiameter: positive, braceWall: positive,
  mudmat: positive, matThickness: positive, density: positive, slingLength: positive,
});
const cadSchema = z.object({
  ...identity, recipe: recipeSchema, mass: positive, volume: positive, cog: point,
  liftPoints: z.array(point).length(4), bounds: z.object({ min: point, max: point }),
  members: z.array(z.object({ id: z.string().min(1), a: point, b: point, diameter: positive, wall: positive })),
});
const settingsSchema = z.strictObject({
  daf: z.number().min(1), current: z.number().nonnegative(), hookLimit: positive,
  slingLimit: positive, yieldMPa: positive, speedLimit: positive,
});

type Cad = z.output<typeof cadSchema>;
export type Settings = z.output<typeof settingsSchema>;
export const defaultSettings: Settings = Object.freeze({
  daf: 1.15, current: 1.2, hookLimit: 2500, slingLimit: 450, yieldMPa: 355, speedLimit: 0.02,
});
export type Sim = {
  fictional: true; id: string; recipe: Cad["recipe"]; method: "analytical"; settings: Settings;
  hookLoad: number; tensions: number[]; stressMPa: number[]; utilization: number;
  dragKN: number; bearingKPa: number;
};

const gravity = 9.80665; // kN per tonne
const seawater = 1.025; // t/m³
const cd = 1.2;
export const assumptions = [
  "Advisory only. Dry hook load = CAD mass × DAF. Four equal, taut slings with a centred hook and CoG; no rigging weight, skew, waves or snatch.",
  "T (t) = hook load / (4 cos θ), θ from vertical. Nominal leg stress (MPa) = 9.80665 T / [1000 π t (D − t)], t = wall (m).",
  "Taking the full sling force bounds its axial component only. Utilization = peak nominal stress / yield. No bending, joint, buckling or code checks.",
  "Steady drag = ½ ρ Cd A U² with ρ = 1.025 t/m³, Cd = 1.2. All members broadside without shielding, plus the widest mat edges. No wave inertia or suspended drift.",
  "Bed moment M = Σ(drag × centroid height). Worst-heading corner reaction change Δ = ½ M √(1/Bx² + 1/Bz²), B = base spans.",
  "Peak mean mat pressure (kPa) = (factored dry weight in kN / 4 + Δ) / mat area. Reject uplift if Δ ≥ unfactored submerged weight / 4.",
  "Tubes assumed fully flooded: buoyancy uses steel volume only. Trapped air can reduce stability.",
  "Rigid frame, four equally stiff supports, full contact. No sliding, settlement, soil capacity or transient landing analysis. Capacity and speed limits are review thresholds, not load inputs.",
] as const;

function checkFrame({ recipe: r, id, mass, volume, cog, liftPoints, members }: Cad) {
  if (id !== r.id || Math.abs(mass - volume * r.density) > 1e-8 * mass) {
    throw new Error("CAD id or mass does not match the recipe and steel volume");
  }
  if (r.legWall >= r.legDiameter / 2 || r.braceWall >= r.braceDiameter / 2 ||
      r.mudmat < r.legDiameter || r.mudmat > Math.min(...r.baseBay) || r.matThickness >= r.height) {
    throw new Error("Invalid tube wall or mudmat dimensions");
  }
  if (members.length !== 4 + 4 * r.levels + 8 * (r.levels - 1) ||
      new Set(members.map(m => m.id)).size !== members.length) {
    throw new Error("Missing or duplicate CAD members");
  }
  const [x, z] = r.topBay;
  if (Math.abs(cog.x) > 1e-8 * x || Math.abs(cog.z) > 1e-8 * z || cog.y < 0 || cog.y >= r.height) {
    throw new Error("Equal sharing requires a centred CoG below the lift plane");
  }
  liftPoints.forEach((p, i) => {
    const sx = i === 0 || i === 3 ? -1 : 1;
    const sz = i < 2 ? -1 : 1;
    if (Math.abs(p.x - sx * x / 2) > 1e-8 * x || Math.abs(p.z - sz * z / 2) > 1e-8 * z ||
        Math.abs(p.y - r.height) > 1e-8 * r.height) throw new Error(`Invalid lift point ${i + 1}`);
  });
}

/** Two independent load cases: dry lift and landed current. No time history or solver results. */
export function simulate(cad: Cad, settings: Settings): Sim {
  const frame = cadSchema.parse(cad);
  const inputs = settingsSchema.parse(settings);
  checkFrame(frame);
  const { recipe, mass, volume, liftPoints, members, id } = frame;
  const { slingLength, legDiameter, legWall, matThickness, mudmat, baseBay } = recipe;
  const hookLoad = mass * inputs.daf;
  const tensions = liftPoints.map(p => {
    const radius = Math.hypot(p.x, p.z);
    if (slingLength <= radius) throw new Error("Sling length must exceed the lift-point radius");
    // Factored difference avoids subtracting two nearly equal squared lengths.
    const cosine = Math.sqrt((slingLength - radius) / slingLength * (1 + radius / slingLength));
    return hookLoad / (4 * cosine);
  });
  const steelArea = Math.PI * legWall * (legDiameter - legWall);
  const stressMPa = tensions.map(t => t * gravity / (1000 * steelArea));
  const utilization = Math.max(...stressMPa) / inputs.yieldMPa;

  const pressure = 0.5 * seawater * cd * inputs.current ** 2; // kN/m²
  let dragKN = pressure * 4 * Math.SQRT2 * mudmat * matThickness;
  let moment = dragKN * matThickness / 2; // kN·m about the bed
  let steelVolume = 4 * mudmat ** 2 * matThickness;
  for (const { id: memberId, a, b, diameter, wall } of members) {
    const leg = memberId.startsWith("leg-");
    if (diameter !== (leg ? legDiameter : recipe.braceDiameter) || wall !== (leg ? legWall : recipe.braceWall)) {
      throw new Error(`Section of ${memberId} does not match the recipe`);
    }
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (!length || wall >= diameter / 2 || Math.min(a.y, b.y) < 0 || Math.max(a.y, b.y) > recipe.height) {
      throw new Error("Invalid CAD member length, elevation or wall");
    }
    steelVolume += Math.PI * wall * (diameter - wall) * length;
    const force = pressure * diameter * length;
    dragKN += force;
    moment += force * (a.y + b.y) / 2;
  }
  if (Math.abs(steelVolume - volume) > 1e-8 * volume) throw new Error("Inconsistent CAD steel volume");
  // Corner reaction shift = ±Mx/(2 Bz) ±Mz/(2 Bx); maximize over current heading.
  const shift = moment / 2 * Math.hypot(1 / baseBay[0], 1 / baseBay[1]);
  const wetWeight = (mass - seawater * volume) * gravity;
  if (wetWeight / 4 <= shift) throw new Error("Potential mudmat uplift: full-contact stability model invalid");
  const bearingKPa = (hookLoad * gravity / 4 + shift) / mudmat ** 2;
  const results = [hookLoad, ...tensions, ...stressMPa, utilization, bearingKPa];
  if (!results.every(v => Number.isFinite(v) && v > 0) || !Number.isFinite(dragKN)) {
    throw new Error("Screening result outside numerical range");
  }
  return { fictional: true, id, recipe, method: "analytical", settings: inputs,
    hookLoad, tensions, stressMPa, utilization, dragKN, bearingKPa };
}
