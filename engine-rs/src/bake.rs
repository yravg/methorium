//! Bake a compiled Timeline into frames for an offline renderer (Blender). The bundle carries
//! every value a renderer needs at every frame, so the Blender script holds no procedure
//! logic: it builds meshes from actor params and keys the poses it is given (ADR 0010).

use indexmap::IndexMap;
use serde::Serialize;

use crate::evaluate::evaluate;
use crate::geometry::{Vec3, slew_centre};
use crate::schema::{Actor, Site};
use crate::timeline::{Caption, Finding, TimedNarration, TimedStep, Timeline};

pub const BAKE_FORMAT: &str = "methorium-bake/1";

#[derive(Serialize)]
pub struct BakedCrane {
    pub slew: f64,
    pub hook: Vec3,
    #[serde(rename = "hookLoad")]
    pub hook_load: f64,
}

#[derive(Serialize)]
pub struct BakedLoad {
    pub base: Vec3,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pose: Option<crate::suspension::Pose>,
    pub yaw: f64,
    pub support: &'static str,
}

#[derive(Serialize)]
pub struct BakedRigging {
    pub hook: Vec3,
    pub ends: Vec<Vec3>,
}

#[derive(Serialize)]
pub struct Frame {
    pub cranes: IndexMap<String, BakedCrane>,
    pub barges: IndexMap<String, [f64; 3]>,
    pub loads: IndexMap<String, BakedLoad>,
    pub rigging: IndexMap<String, BakedRigging>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub step: Option<usize>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bundle<'a> {
    pub format: &'static str,
    pub procedure_id: &'a str,
    pub title: &'a str,
    pub fps: u32,
    pub duration: f64,
    pub frame_count: usize,
    pub site: &'a Site,
    pub actors: &'a IndexMap<String, Actor>,
    /// Fixed geometry the renderer needs per crane: the slew centre in world plan [x, z].
    pub cranes: IndexMap<String, [f64; 2]>,
    pub assumed: &'a [String],
    pub steps: &'a [TimedStep],
    pub captions: &'a [Caption],
    pub narration: &'a [TimedNarration],
    /// Folder holding the narration clips, if any (renderer mixes them with ffmpeg).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clip_dir: Option<String>,
    pub findings: &'a [Finding],
    pub frames: Vec<Frame>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub jacket_geometry: Option<&'a serde_json::Value>,
}

/// One frame per 1/fps from 0 to the end of the film inclusive.
pub fn bake<'a>(
    tl: &'a Timeline,
    findings: &'a [Finding],
    fps: u32,
    clip_dir: Option<String>,
) -> Bundle<'a> {
    let frame_count = (tl.duration * fps as f64).ceil() as usize + 1;
    let frames = (0..frame_count)
        .map(|i| {
            let s = evaluate(tl, i as f64 / fps as f64);
            Frame {
                cranes: s
                    .cranes
                    .into_iter()
                    .map(|(k, c)| {
                        (
                            k,
                            BakedCrane {
                                slew: c.slew,
                                hook: c.hook,
                                hook_load: c.hook_load,
                            },
                        )
                    })
                    .collect(),
                barges: s
                    .barges
                    .into_iter()
                    .map(|(k, b)| (k, [b.x, b.z, b.heading]))
                    .collect(),
                loads: s
                    .loads
                    .into_iter()
                    .map(|(k, l)| {
                        (
                            k,
                            BakedLoad {
                                base: l.base,
                                pose: l.pose,
                                yaw: l.yaw,
                                support: l.support,
                            },
                        )
                    })
                    .collect(),
                rigging: s
                    .rigging
                    .into_iter()
                    .map(|(k, r)| {
                        (
                            k,
                            BakedRigging {
                                hook: r.hook,
                                ends: r.ends,
                            },
                        )
                    })
                    .collect(),
                step: s.step.map(|st| st.index),
            }
        })
        .collect();
    Bundle {
        format: BAKE_FORMAT,
        procedure_id: &tl.procedure_id,
        title: &tl.title,
        fps,
        duration: tl.duration,
        frame_count,
        site: &tl.site,
        actors: &tl.actors,
        cranes: tl
            .actors
            .iter()
            .filter_map(|(id, a)| match a {
                Actor::CraneVessel {
                    placement, params, ..
                } => {
                    let c = slew_centre(placement, params);
                    Some((id.clone(), [c.0, c.1]))
                }
                _ => None,
            })
            .collect(),
        assumed: &tl.assumed,
        steps: &tl.steps,
        captions: &tl.captions,
        narration: &tl.narration,
        clip_dir,
        findings,
        frames,
        jacket_geometry: None,
    }
}
