import type { CraneVesselActor, JacketActor, SlingSetActor } from "./schema";
import { degToRad, type Degrees, type Metres } from "./units";

export interface Vec3 {
  x: Metres;
  y: Metres;
  z: Metres;
}

/**
 * World frame: x east, y up (0 = mean sea level), z south. Headings and slew angles are degrees,
 * counter-clockwise seen from above, 0 along +x.
 */
export function planDirection(angle: Degrees): { x: number; z: number } {
  const a = degToRad(angle);
  return { x: Math.cos(a), z: -Math.sin(a) };
}

/** Slew centre of a crane vessel in world plan coordinates. */
export function slewCentre(vessel: CraneVesselActor): { x: Metres; z: Metres } {
  const { pedestal } = vessel.params.crane;
  const fwd = planDirection(vessel.placement.heading);
  const port = planDirection(vessel.placement.heading + 90);
  return {
    x: vessel.placement.x + fwd.x * pedestal.x + port.x * -pedestal.z,
    z: vessel.placement.z + fwd.z * pedestal.x + port.z * -pedestal.z,
  };
}

/** Hook position for a slew angle (world, absolute) and hook elevation. */
export function hookPosition(vessel: CraneVesselActor, slew: Degrees, hookElevation: Metres): Vec3 {
  const c = slewCentre(vessel);
  const d = planDirection(slew);
  const r = vessel.params.crane.workingRadius;
  return { x: c.x + d.x * r, y: hookElevation, z: c.z + d.z * r };
}

/** Half-diagonal of the jacket top: plan distance from the jacket centre to a lift point. */
export function liftPointOffset(jacket: JacketActor): Metres {
  const [a, b] = jacket.params.topBay;
  return Math.hypot(a, b) / 2;
}

/** Vertical distance from hook to the lift points for a 4-leg sling set. NaN when slings are too short. */
export function riggingDrop(slings: SlingSetActor, jacket: JacketActor): Metres {
  const l = slings.params.slingLength;
  const d = liftPointOffset(jacket);
  return l > d ? Math.sqrt(l * l - d * d) : Number.NaN;
}
