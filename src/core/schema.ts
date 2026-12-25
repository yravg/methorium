import { z } from "zod";

/**
 * Procedure step-file schema, version 0.1.
 * A Procedure is the single editable source; everything else is compiled from it.
 */

export const SCHEMA_VERSION = "0.1" as const;

const metres = z.number().finite();
const positiveMetres = z.number().finite().positive();
const tonnes = z.number().finite().positive();
const minutes = z.number().finite().nonnegative();
const id = z.string().regex(/^[a-z][a-z0-9-]*$/, "lower-case id: letters, digits, hyphens");

export const PlanPoint = z.object({ x: metres, z: metres }).strict();

export const Site = z
  .object({
    kind: z.literal("offshore"),
    waterDepth: positiveMetres,
    seabed: z.enum(["sand", "clay", "rock"]),
    target: z
      .object({ x: metres, z: metres, heading: z.number().finite().default(0) })
      .strict()
      .describe("Centre of the set-down target box on the seabed"),
  })
  .strict();

const Placement = z
  .object({ x: metres, z: metres, heading: z.number().finite().default(0) })
  .strict();

export const CraneVesselActor = z
  .object({
    asset: z.literal("vessel.crane-vessel"),
    label: z.string().min(1),
    placement: Placement,
    params: z
      .object({
        loa: positiveMetres,
        beam: positiveMetres,
        depth: positiveMetres,
        freeboard: positiveMetres,
        crane: z
          .object({
            pedestal: PlanPoint.describe("Slew centre, vessel-local, metres from midship and centreline"),
            pedestalHeight: positiveMetres,
            swl: tonnes,
            workingRadius: positiveMetres,
            boomTipElevation: positiveMetres,
            initialSlew: z.number().finite(),
            initialHookElevation: metres,
          })
          .strict(),
      })
      .strict(),
    assumed: z.array(z.string()).default([]),
  })
  .strict();

export const CargoBargeActor = z
  .object({
    asset: z.literal("vessel.cargo-barge"),
    label: z.string().min(1),
    placement: Placement,
    params: z.object({ loa: positiveMetres, beam: positiveMetres, freeboard: positiveMetres }).strict(),
    assumed: z.array(z.string()).default([]),
  })
  .strict();

export const JacketActor = z
  .object({
    asset: z.literal("structure.jacket"),
    label: z.string().min(1),
    params: z
      .object({
        legs: z.literal(4),
        height: positiveMetres,
        topBay: z.tuple([positiveMetres, positiveMetres]),
        baseBay: z.tuple([positiveMetres, positiveMetres]),
        levels: z.number().int().min(2).max(10),
        legDiameter: positiveMetres,
        mudmat: positiveMetres.describe("Mudmat side length, square"),
        mass: tonnes,
      })
      .strict(),
    restsOn: id.describe("Actor id of the carrier the jacket starts on"),
    assumed: z.array(z.string()).default([]),
  })
  .strict();

export const SlingSetActor = z
  .object({
    asset: z.literal("rigging.sling-4"),
    label: z.string().min(1),
    params: z.object({ slingLength: positiveMetres, mass: tonnes }).strict(),
    assumed: z.array(z.string()).default([]),
  })
  .strict();

export const Actor = z.discriminatedUnion("asset", [
  CraneVesselActor,
  CargoBargeActor,
  JacketActor,
  SlingSetActor,
]);

const stepBase = {
  id,
  title: z.string().min(1),
  actor: id,
  duration: minutes.refine((m) => m > 0, "duration must be > 0 minutes"),
  pace: z.number().positive().optional().describe("Screen seconds per procedure minute for this step"),
  notes: z.string().optional(),
  narration: z.string().min(1).optional().describe("Line spoken over this step; defaults to the title"),
};

export const AttachStep = z
  .object({ ...stepBase, action: z.literal("attach"), load: id, rigging: id })
  .strict();
export const HoistStep = z
  .object({ ...stepBase, action: z.literal("hoist"), by: positiveMetres, hold: minutes.default(0) })
  .strict();
export const SlewStep = z
  .object({ ...stepBase, action: z.literal("slew"), to: z.number().finite() })
  .strict();
export const LowerStep = z
  .object({
    ...stepBase,
    action: z.literal("lower"),
    toElevation: metres.describe("Elevation of the load base if a load hangs on the hook, else of the hook"),
  })
  .strict();
export const SetDownStep = z
  .object({ ...stepBase, action: z.literal("set-down"), load: id, tolerance: positiveMetres })
  .strict();
export const ReleaseStep = z
  .object({ ...stepBase, action: z.literal("release"), rigging: id })
  .strict();
export const SailStep = z
  .object({ ...stepBase, action: z.literal("sail"), to: PlanPoint })
  .strict();

export const Step = z.discriminatedUnion("action", [
  AttachStep,
  HoistStep,
  SlewStep,
  LowerStep,
  SetDownStep,
  ReleaseStep,
  SailStep,
]);

export const Procedure = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id,
    title: z.string().min(1),
    fictional: z.literal(true).describe("Samples in this repo must be fictional"),
    units: z.object({ length: z.literal("m"), mass: z.literal("t"), time: z.literal("min") }).strict(),
    cadManifest: z.string().regex(/^cad\/[a-z][a-z0-9-]*\/manifest\.json$/).optional(),
    simManifest: z.string().regex(/^sim\/[a-z][a-z0-9-]*\/manifest\.json$/).optional(),
    site: Site,
    pace: z.number().positive().describe("Default screen seconds per procedure minute"),
    actors: z.record(id, Actor),
    steps: z.array(Step).min(1),
  })
  .strict()
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.steps.forEach((s, i) => {
      if (seen.has(s.id)) {
        ctx.addIssue({ code: "custom", path: ["steps", i, "id"], message: `duplicate step id "${s.id}"` });
      }
      seen.add(s.id);
    });
  });

export type ProcedureInput = z.input<typeof Procedure>;
export type Procedure = z.output<typeof Procedure>;
export type Step = z.output<typeof Step>;
export type Actor = z.output<typeof Actor>;
export type CraneVesselActor = z.output<typeof CraneVesselActor>;
export type CargoBargeActor = z.output<typeof CargoBargeActor>;
export type JacketActor = z.output<typeof JacketActor>;
export type SlingSetActor = z.output<typeof SlingSetActor>;
export type AssetKind = Actor["asset"];
export type ActionName = Step["action"];

export type ParseResult =
  | { ok: true; procedure: Procedure }
  | { ok: false; issues: { path: string; message: string }[] };

/** Validate unknown JSON as a Procedure. Never throws for bad input. */
export function parseProcedure(input: unknown): ParseResult {
  const r = Procedure.safeParse(input);
  if (r.success) return { ok: true, procedure: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message })),
  };
}
