//! Single-part CAD variants are intentionally distinct from linked lift manifests.
use crate::{
    cad::{Cad, Recipe, build_cad},
    geometry::Vec3,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(untagged, deny_unknown_fields)]
enum Edit {
    Tube { diameter: f64, wall: f64 },
    Plate { side: f64, thickness: f64 },
    Frame { edges: Vec<[u32; 2]> },
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Variant {
    format: String,
    recipe: Recipe,
    edits: BTreeMap<String, Edit>,
}
#[derive(Serialize)]
pub(crate) struct Plate {
    id: String,
    pub side: f64,
    pub thickness: f64,
    pub center: Vec3,
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn calculate(input: &str) -> Result<String, String> {
    let (cad, plates, volumes) = resolve(input)?;
    let mut result = serde_json::to_value(cad).map_err(|e| e.to_string())?;
    result["plates"] = serde_json::json!(plates);
    result["volumes"] = serde_json::json!(volumes);
    result["cadOnly"] = true.into();
    Ok(result.to_string())
}

type Resolved = (Cad, Vec<Plate>, BTreeMap<String, f64>);
pub(crate) fn resolve(input: &str) -> Result<Resolved, String> {
    let Variant {
        format,
        recipe: r,
        mut edits,
    } = serde_json::from_str(input).map_err(|e| e.to_string())?;
    if format != "methorium-parts-1" || !r.valid() {
        return Err("Invalid part file or base recipe".into());
    }
    let mut cad = build_cad(&r)?;
    if let Some(frame) = edits.remove("frame") {
        let Edit::Frame { edges } = frame else {
            return Err("Expected frame edges".into());
        };
        draw_frame(&mut cad, edges)?;
    }
    let mut volumes = BTreeMap::new();
    let mut moment = Vec3 {
        x: 0.,
        y: 0.,
        z: 0.,
    };
    let mut volume = 0.;
    let mut add = |id: &str, v: f64, p: Vec3| {
        volumes.insert(id.to_owned(), v);
        volume += v;
        moment.x += v * p.x;
        moment.y += v * p.y;
        moment.z += v * p.z;
    };
    let spacing = r.height / (r.levels - 1) as f64;
    for tube in &mut cad.members {
        if let Some(edit) = edits.remove(&tube.id) {
            let Edit::Tube { diameter, wall } = edit else {
                return Err("Expected tube dimensions".into());
            };
            if !tube.id.starts_with("brace-") {
                return Err("Only diagonal braces and mudmats can be edited".into());
            }
            if wall <= 0.
                || 2. * wall >= diameter
                || diameter >= spacing.min(r.top_bay[0]).min(r.top_bay[1])
            {
                return Err("Check brace diameter and wall. The bore must stay open and the tube must fit the bay.".into());
            }
            tube.diameter = diameter;
            tube.wall = wall;
        }
        let (a, b) = (tube.a, tube.b);
        add(
            &tube.id,
            tube.volume(),
            Vec3 {
                x: (a.x + b.x) / 2.,
                y: (a.y + b.y) / 2.,
                z: (a.z + b.z) / 2.,
            },
        );
    }
    let mut plates = Vec::new();
    cad.bounds.min.x = 0.;
    cad.bounds.min.z = 0.;
    cad.bounds.max.x = 0.;
    cad.bounds.max.z = 0.;
    for (i, leg) in cad.members.iter().take(4).enumerate() {
        let id = format!("plate-{}", i + 1);
        let (side, thickness) = match edits.remove(&id) {
            None => (r.mudmat, r.mat_thickness),
            Some(Edit::Plate { side, thickness }) => (side, thickness),
            _ => return Err("Expected mudmat dimensions".into()),
        };
        if thickness <= 0.
            || thickness >= side.min(spacing)
            || r.base_bay.iter().zip(r.top_bay).any(|(&base, top)| {
                side > base || side < r.leg_diameter * 1_f64.hypot((base - top) / (2. * r.height))
            })
        {
            return Err(
                "Check mudmat size. It must cover the leg footprint and fit inside its bay.".into(),
            );
        }
        let center = Vec3 {
            x: leg.a.x,
            y: thickness / 2.,
            z: leg.a.z,
        };
        add(&id, side * side * thickness, center);
        cad.bounds.min.x = cad.bounds.min.x.min(center.x - side / 2.);
        cad.bounds.min.z = cad.bounds.min.z.min(center.z - side / 2.);
        cad.bounds.max.x = cad.bounds.max.x.max(center.x + side / 2.);
        cad.bounds.max.z = cad.bounds.max.z.max(center.z + side / 2.);
        plates.push(Plate {
            id,
            side,
            thickness,
            center,
        });
    }
    if !edits.is_empty() {
        return Err("Unknown part ID for this jacket".into());
    }
    cad.volume = volume;
    cad.mass = volume * r.density;
    cad.cog = Vec3 {
        x: moment.x / volume,
        y: moment.y / volume,
        z: moment.z / volume,
    };
    if ![cad.mass, cad.cog.x, cad.cog.y, cad.cog.z]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("Part calculation out of range".into());
    }
    Ok((cad, plates, volumes))
}

// Node numbers run from 1 to 4 at the bottom, then 5 to 8, etc.
// IDs follow the endpoints, so deleting a tube cannot retarget another edit.
fn draw_frame(cad: &mut Cad, edges: Vec<[u32; 2]>) -> Result<(), String> {
    use crate::cad::Member;
    use std::collections::BTreeSet;
    let r = &cad.recipe;
    if edges.len() > 128 {
        return Err("A frame supports up to 128 tubes".into());
    }
    let node =
        |n: u32| r.plane(f64::from((n - 1) / 4) / f64::from(r.levels - 1))[(n as usize - 1) % 4];
    cad.members.truncate(4);
    let mut seen = BTreeSet::new();
    let mut component = [0, 1, 2, 3];
    for [a, b] in edges {
        if a == 0 || a >= b || b > r.levels * 4 || a % 4 == b % 4 || !seen.insert((a, b)) {
            return Err(
                "Use distinct ordered frame points on different legs, once per pair".into(),
            );
        }
        let [x, y] = [a, b].map(|i| component[(i as usize - 1) % 4]);
        for c in &mut component {
            if *c == y {
                *c = x;
            }
        }
        cad.members.push(Member {
            id: format!("brace-{a}-{b}"),
            a: node(a),
            b: node(b),
            diameter: r.brace_diameter,
            wall: r.brace_wall,
        });
    }
    if component.iter().any(|c| *c != component[0]) {
        return Err("Connect all four legs with tubes before applying".into());
    }
    Ok(())
}
