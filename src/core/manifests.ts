import { z } from "zod";

// File boundary only: neither CAD construction nor analytical solvers belong in core.
const identity = { fictional: z.literal(true), id: z.string().regex(/^[a-z][a-z0-9-]*$/) };
const positive = z.number().finite().positive();
const bay = z.tuple([positive, positive]);
const point = z.strictObject({ x: z.number(), y: z.number(), z: z.number() });
const recipe = z.strictObject({
  ...identity, height: positive, topBay: bay, baseBay: bay, levels: z.int().min(2).max(10),
  legDiameter: positive, legWall: positive, braceDiameter: positive, braceWall: positive,
  mudmat: positive, matThickness: positive, density: positive, slingLength: positive,
}).refine((r) => {
  const spacing = r.height / (r.levels - 1);
  return 2 * r.legWall < r.legDiameter && 2 * r.braceWall < r.braceDiameter &&
    r.braceDiameter < spacing && r.matThickness < Math.min(r.mudmat, spacing) &&
    r.slingLength > Math.hypot(...r.topBay) / 2 && Number.isFinite(r.slingLength ** 2) &&
    r.topBay.every((top, axis) => {
      const base = r.baseBay[axis]!;
      const footprint = r.legDiameter * Math.hypot(1, (base - top) / (2 * r.height));
      return top <= base && top > Math.max(footprint, r.braceDiameter) &&
        r.mudmat >= footprint && r.mudmat <= base;
    });
}, "Invalid tube, bay, mudmat or sling dimensions");

// Derived values may have crossed a different floating-point implementation.
export function agrees(value: number, expected: number): boolean {
  return Math.abs(value - expected) <= 1e-9 * value;
}

const member = z.strictObject({ id: z.string().min(1), a: point, b: point, diameter: positive, wall: positive })
  .refine(({ a, b, diameter, wall }) => 2 * wall < diameter && (a.x !== b.x || a.y !== b.y || a.z !== b.z),
    "Invalid tube section or zero length");

export const Cad = z.strictObject({
  ...identity, recipe, mass: positive, volume: positive, cog: point, liftPoints: z.array(point).length(4),
  bounds: z.strictObject({ min: point, max: point }), members: z.array(member),
}).refine(({ recipe: r, mass, volume, cog, bounds: { min, max }, liftPoints, members }) => {
  const x = (r.baseBay[0] + r.mudmat) / 2;
  const z = (r.baseBay[1] + r.mudmat) / 2;
  return agrees(mass, volume * r.density) && cog.x === 0 && cog.z === 0 && cog.y > 0 && cog.y < r.height &&
    min.x === -x && min.z === -z && min.y === 0 && max.x === x && max.z === z && max.y === r.height &&
    members.length === 4 + 4 * r.levels + 8 * (r.levels - 1) && new Set(members.map(m => m.id)).size === members.length &&
    members.every(m => m.id.startsWith("leg-")
      ? m.diameter === r.legDiameter && m.wall === r.legWall
      : m.diameter === r.braceDiameter && m.wall === r.braceWall) &&
    liftPoints.every((p, i) => p.y === r.height && p.x === (i === 0 || i === 3 ? -1 : 1) * r.topBay[0] / 2 &&
      p.z === (i < 2 ? -1 : 1) * r.topBay[1] / 2);
}, "CAD mass, geometry or lift points disagree with the recipe");

const fourLegs = z.tuple([positive, positive, positive, positive]);
export const Sim = z.strictObject({
  ...identity, recipe, method: z.literal("analytical"),
  settings: z.strictObject({
    daf: z.number().min(1), current: z.number().nonnegative(), hookLimit: positive, slingLimit: positive,
    yieldMPa: positive, speedLimit: positive,
  }),
  hookLoad: positive, tensions: fourLegs, stressMPa: fourLegs,
  utilization: positive, dragKN: z.number().nonnegative(), bearingKPa: positive,
}).refine((s) => agrees(s.utilization, Math.max(...s.stressMPa) / s.settings.yieldMPa),
  "Utilization disagrees with leg stresses and yield");

export type Cad = z.output<typeof Cad>;
export type Sim = z.output<typeof Sim>;
