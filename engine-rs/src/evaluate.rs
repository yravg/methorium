//! The scene at time t: pure lookup with interpolation (`src/core/evaluate.ts`).
//! Renderers (three.js, Blender) only apply a SceneState; they hold no procedure logic.

use indexmap::IndexMap;
use serde::Serialize;

use crate::geometry::{Vec3, hook_position, lift_point_offset, plan_direction, rigging_drop};
use crate::schema::{Actor, JacketParams, SlingParams};
use crate::timeline::*;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CraneState {
    pub slew: f64,
    pub hook_elevation: f64,
    pub hook: Vec3,
    pub hook_load: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BargeState {
    pub x: f64,
    pub z: f64,
    pub heading: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadState {
    /// Centre of the load base.
    pub base: Vec3,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pose: Option<crate::suspension::Pose>,
    pub yaw: f64,
    pub support: &'static str,
    pub lift_points: Vec<Vec3>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RiggingSceneState {
    pub mode: &'static str,
    pub hook: Vec3,
    /// Lower end of each sling.
    pub ends: Vec<Vec3>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SceneState<'a> {
    pub t: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub step: Option<&'a TimedStep>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub caption: Option<&'a Caption>,
    pub cranes: IndexMap<String, CraneState>,
    pub barges: IndexMap<String, BargeState>,
    pub loads: IndexMap<String, LoadState>,
    pub rigging: IndexMap<String, RiggingSceneState>,
}

pub fn sample_scalar(keys: &[ScalarKey], t: f64) -> f64 {
    let first = keys.first().expect("scalar track without keys");
    if t <= first.t {
        return first.v;
    }
    for w in keys.windows(2) {
        let (a, b) = (w[0], w[1]);
        if t <= b.t {
            let span = b.t - a.t;
            let u = if span > 0.0 {
                clamp01((t - a.t) / span)
            } else {
                1.0
            };
            return a.v + (b.v - a.v) * b.ease.apply(u);
        }
    }
    keys.last().unwrap().v
}

pub fn sample_discrete<V>(keys: &[DiscreteKey<V>], t: f64) -> &V {
    let mut v = &keys.first().expect("discrete track without keys").v;
    for k in keys {
        if k.t <= t {
            v = &k.v;
        } else {
            break;
        }
    }
    v
}

fn scalar_at(tl: &Timeline, key: &str, t: f64) -> f64 {
    match tl.tracks.get(key) {
        Some(Track::Scalar { keys, .. }) => sample_scalar(keys, t),
        _ => panic!("missing scalar track {key}"),
    }
}

fn lift_points(j: &JacketParams, base: Vec3, yaw: f64) -> Vec<Vec3> {
    let [a, b] = j.top_bay;
    let fwd = plan_direction(yaw);
    let side = plan_direction(yaw + 90.0);
    let y = base.y + j.height;
    [
        (a / 2.0, b / 2.0),
        (-a / 2.0, b / 2.0),
        (-a / 2.0, -b / 2.0),
        (a / 2.0, -b / 2.0),
    ]
    .iter()
    .map(|&(u, v)| Vec3 {
        x: base.x + fwd.0 * u + side.0 * v,
        y,
        z: base.z + fwd.1 * u + side.1 * v,
    })
    .collect()
}

/// Slings hanging free under the hook: spread a little, at the length they would have when rigged.
fn hanging_ends(slings: &SlingParams, tl: &Timeline, hook: Vec3, slew: f64) -> Vec<Vec3> {
    let jacket = tl.actors.values().find_map(|a| match a {
        Actor::Jacket { params, .. } => Some(params),
        _ => None,
    });
    let spread = jacket.map(|j| lift_point_offset(j) * 0.25).unwrap_or(2.0);
    let drop = jacket
        .map(|j| rigging_drop(slings, j))
        .unwrap_or(slings.sling_length);
    let len = if drop.is_nan() {
        slings.sling_length
    } else {
        drop
    };
    [45.0, 135.0, 225.0, 315.0]
        .iter()
        .map(|deg| {
            let d = plan_direction(slew + deg);
            Vec3 {
                x: hook.x + d.0 * spread,
                y: hook.y - len,
                z: hook.z + d.1 * spread,
            }
        })
        .collect()
}

pub fn evaluate(tl: &Timeline, t_in: f64) -> SceneState<'_> {
    let t = t_in.max(0.0).min(tl.duration);
    let mut cranes = IndexMap::new();
    let mut barges = IndexMap::new();
    let mut loads: IndexMap<String, LoadState> = IndexMap::new();
    let mut rigging = IndexMap::new();

    for (id, a) in &tl.actors {
        match a {
            Actor::CargoBarge { placement, .. } => {
                barges.insert(
                    id.clone(),
                    BargeState {
                        x: scalar_at(tl, &format!("{id}.x"), t),
                        z: scalar_at(tl, &format!("{id}.z"), t),
                        heading: placement.heading,
                    },
                );
            }
            Actor::CraneVessel {
                placement, params, ..
            } => {
                let slew = scalar_at(tl, &format!("{id}.slew"), t);
                let hook_elevation = scalar_at(tl, &format!("{id}.hookElevation"), t);
                let hook = hook_position(placement, params, slew, hook_elevation);
                cranes.insert(
                    id.clone(),
                    CraneState {
                        slew,
                        hook_elevation,
                        hook,
                        hook_load: 0.0,
                    },
                );
            }
            _ => {}
        }
    }

    for (id, a) in &tl.actors {
        let Actor::Jacket { params, .. } = a else {
            continue;
        };
        let Some(Track::Support { keys }) = tl.tracks.get(&format!("{id}.support")) else {
            continue;
        };
        let s = sample_discrete(keys, t);
        let (mut base, yaw) = match s {
            LoadSupport::Fixed { x, y, z, yaw } => (
                Vec3 {
                    x: *x,
                    y: *y,
                    z: *z,
                },
                *yaw,
            ),
            LoadSupport::Carrier {
                carrier,
                dx,
                dz,
                y,
                yaw_offset,
            } => {
                let Actor::CargoBarge { placement, .. } = &tl.actors[carrier.as_str()] else {
                    unreachable!()
                };
                let b = barges.get(carrier);
                let bx = b.map(|b: &BargeState| b.x).unwrap_or(placement.x);
                let bz = b.map(|b: &BargeState| b.z).unwrap_or(placement.z);
                (
                    Vec3 {
                        x: bx + dx,
                        y: *y,
                        z: bz + dz,
                    },
                    placement.heading + yaw_offset,
                )
            }
            LoadSupport::Hook {
                crane,
                below,
                yaw_offset,
            } => {
                let c: &mut CraneState = cranes.get_mut(crane).expect("crane");
                c.hook_load += params.mass;
                (
                    Vec3 {
                        x: c.hook.x,
                        y: c.hook_elevation - below,
                        z: c.hook.z,
                    },
                    c.slew + yaw_offset,
                )
            }
        };
        let pose = tl.suspension.as_ref().map(|profile| {
            let mut clearance = base.y + tl.site.water_depth;
            for (name, b) in &barges {
                if let Actor::CargoBarge { params, .. } = &tl.actors[name] {
                    let outside = (base.x - b.x).hypot(base.z - b.z)
                        - params.loa.hypot(params.beam) / 2.
                        - profile.radius;
                    clearance = clearance.min((base.y - params.freeboard).max(outside));
                }
            }
            profile.pose(yaw, base.y, clearance, s.mode() == "hook")
        });
        let points = if let Some(q) = &pose {
            if let LoadSupport::Hook { crane, below, .. } = s {
                let pivot = cranes[crane].hook;
                let v = q.rotate(Vec3 {
                    x: 0.,
                    y: -below,
                    z: 0.,
                });
                base = Vec3 {
                    x: pivot.x + v.x,
                    y: pivot.y + v.y,
                    z: pivot.z + v.z,
                };
            }
            let [x, z] = params.top_bay.map(|v| v / 2.);
            [(-x, -z), (x, -z), (x, z), (-x, z)]
                .into_iter()
                .map(|(x, z)| {
                    let v = q.rotate(Vec3 {
                        x,
                        y: params.height,
                        z,
                    });
                    Vec3 {
                        x: base.x + v.x,
                        y: base.y + v.y,
                        z: base.z + v.z,
                    }
                })
                .collect()
        } else {
            lift_points(params, base, yaw)
        };
        loads.insert(
            id.clone(),
            LoadState {
                base,
                yaw,
                pose,
                support: s.mode(),
                lift_points: points,
            },
        );
    }

    for (id, a) in &tl.actors {
        let Actor::SlingSet { params, .. } = a else {
            continue;
        };
        let Some(Track::Rigging { keys }) = tl.tracks.get(&format!("{id}.rigging")) else {
            continue;
        };
        let r = sample_discrete(keys, t);
        let c: &mut CraneState = cranes.get_mut(r.crane()).expect("crane");
        let hook = c.hook;
        let state = match r {
            RiggingState::Load { load, .. } if loads.contains_key(load) => {
                let l = &loads[load];
                if l.support == "hook" {
                    c.hook_load += params.mass;
                }
                RiggingSceneState {
                    mode: "load",
                    hook,
                    ends: l.lift_points.clone(),
                }
            }
            _ => {
                let slew = c.slew;
                RiggingSceneState {
                    mode: "hook",
                    hook,
                    ends: hanging_ends(params, tl, hook, slew),
                }
            }
        };
        rigging.insert(id.clone(), state);
    }

    let step = tl
        .steps
        .iter()
        .find(|s| t >= s.start && t < s.end)
        .or(if t >= tl.duration {
            tl.steps.last()
        } else {
            None
        });
    let caption = tl
        .captions
        .iter()
        .find(|c| t >= c.start && (t < c.end || (t >= tl.duration && c.end >= tl.duration)));
    SceneState {
        t,
        step,
        caption,
        cranes,
        barges,
        loads,
        rigging,
    }
}

/// Procedure clock at screen time t. It runs during a step's motion and during an author's
/// hold, and stands still during lead-in and settle.
pub fn procedure_minutes_at(tl: &Timeline, t_in: f64) -> f64 {
    let t = t_in.max(0.0).min(tl.duration);
    let Some(s) = tl
        .steps
        .iter()
        .find(|x| t >= x.start && t < x.end)
        .or(tl.steps.last())
    else {
        return 0.0;
    };
    if t <= s.motion_start {
        return s.proc_start;
    }
    if t < s.motion_end {
        return s.proc_start
            + (s.proc_motion_end - s.proc_start) * (t - s.motion_start)
                / (s.motion_end - s.motion_start);
    }
    if t < s.hold_end {
        return s.proc_motion_end
            + (s.proc_end - s.proc_motion_end) * (t - s.motion_end) / (s.hold_end - s.motion_end);
    }
    s.proc_end
}
