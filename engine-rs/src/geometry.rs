//! World frame: x east, y up (0 = mean sea level), z south. Headings and slew angles are
//! degrees, counter-clockwise seen from above, 0 along +x (`src/core/geometry.ts`).

use serde::{Deserialize, Serialize};

use crate::schema::{CraneVesselParams, JacketParams, Placement, SlingParams};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Vec3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

pub fn deg_to_rad(d: f64) -> f64 {
    d * (std::f64::consts::PI / 180.0)
}

pub fn plan_direction(angle: f64) -> (f64, f64) {
    let a = deg_to_rad(angle);
    (a.cos(), -a.sin())
}

/// Slew centre of a crane vessel in world plan coordinates.
pub fn slew_centre(placement: &Placement, params: &CraneVesselParams) -> (f64, f64) {
    let p = params.crane.pedestal;
    let fwd = plan_direction(placement.heading);
    let port = plan_direction(placement.heading + 90.0);
    (
        placement.x + fwd.0 * p.x + port.0 * -p.z,
        placement.z + fwd.1 * p.x + port.1 * -p.z,
    )
}

/// Hook position for a slew angle (world, absolute) and hook elevation.
pub fn hook_position(
    placement: &Placement,
    params: &CraneVesselParams,
    slew: f64,
    hook_elevation: f64,
) -> Vec3 {
    let c = slew_centre(placement, params);
    let d = plan_direction(slew);
    let r = params.crane.working_radius;
    Vec3 {
        x: c.0 + d.0 * r,
        y: hook_elevation,
        z: c.1 + d.1 * r,
    }
}

/// Half-diagonal of the jacket top: plan distance from the jacket centre to a lift point.
pub fn lift_point_offset(j: &JacketParams) -> f64 {
    j.top_bay[0].hypot(j.top_bay[1]) / 2.0
}

/// Vertical distance from hook to the lift points for a 4-leg sling set. NaN when slings are too short.
pub fn rigging_drop(s: &SlingParams, j: &JacketParams) -> f64 {
    let l = s.sling_length;
    let d = lift_point_offset(j);
    if l > d {
        (l * l - d * d).sqrt()
    } else {
        f64::NAN
    }
}
