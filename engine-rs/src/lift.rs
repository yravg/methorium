//! Dry, freely suspended rigid jacket. Equal axial compliance in the
//! small-extension limit selects the minimum-norm four-line solution.
use crate::{linked::Settings, parts};
use serde_json::{Value, json};
use std::f64::consts::PI;

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn screen(input: &str) -> Result<String, String> {
    let job: Value = serde_json::from_str(input).map_err(|e| e.to_string())?;
    solve(&job).map(|v| v.to_string())
}

fn solve(job: &Value) -> Result<Value, String> {
    let edits = &job["edits"];
    if !job["recipe"].is_object()
        || !job["settings"].is_object()
        || !edits
            .as_object()
            .is_some_and(|m| m.values().all(Value::is_object))
    {
        return Err("Expected recipe, per-ID edits and settings".into());
    }
    let s: Settings = serde_json::from_value(job["settings"].clone()).map_err(|e| e.to_string())?;
    if s.daf < 1.
        || s.current < 0.
        || [s.hook_limit, s.sling_limit, s.yield_mpa, s.speed_limit]
            .iter()
            .any(|v| *v <= 0.)
    {
        return Err("Invalid lift settings".into());
    }
    let variant = json!({"format":"methorium-parts-1","recipe":job["recipe"],"edits":edits});
    let (cad, plates, _) = parts::resolve(&variant.to_string())?;
    let r = &cad.recipe;
    let g = &cad.cog;
    let l = r.sling_length;
    let radius = r.top_bay[0].hypot(r.top_bay[1]) / 2.;
    let rise = ((l - radius) * (l + radius)).sqrt();
    let h = r.height + rise - g.y;
    let tilt = g.x.hypot(g.z).atan2(h);
    let load = cad.mass * s.daf;
    // In the body frame the resultant points from CoG to hook.
    // Its intersection with the lift plane sets the two first moments.
    let total = load * tilt.cos() * l / rise;
    let mut tensions = [0.; 4];
    let mut drag = 0.;
    let mut moment = 0.;
    let q = 0.5 * 1.025 * 1.2 * s.current.powi(2);
    for m in &cad.members {
        let d = q * m.diameter * (m.a.x - m.b.x).hypot(m.a.y - m.b.y).hypot(m.a.z - m.b.z);
        drag += d;
        moment += d * (m.a.y + m.b.y) / 2.;
    }
    for p in &plates {
        let d = q * 2_f64.sqrt() * p.side * p.thickness;
        drag += d;
        moment += d * p.thickness / 2.;
    }
    let [bx, bz] = r.base_bay;
    let shift = moment / 2. * (1. / bx).hypot(1. / bz);
    let wet = (cad.mass - 1.025 * cad.volume) * 9.80665;
    let mut bearing = 0_f64;
    for (i, p) in cad.lift_points.iter().enumerate() {
        let share = (1. + rise / h * (g.x / p.x + g.z / p.z)) / 4.;
        if share <= 0. {
            return Err("A sling goes slack. Four-taut-sling screening is invalid.".into());
        }
        tensions[i] = total * share;
    }
    // Independent landed case, equal vertical support stiffness, full contact.
    for (i, p) in cad.lift_points.iter().enumerate() {
        let fraction = (1. + 2. * p.x.signum() * g.x / bx + 2. * p.z.signum() * g.z / bz) / 4.;
        if wet * fraction <= shift {
            return Err("Potential mudmat uplift. Full-contact screening is invalid.".into());
        }
        bearing = bearing.max((load * 9.80665 * fraction + shift) / plates[i].side.powi(2));
    }
    let area = PI * r.leg_wall * (r.leg_diameter - r.leg_wall);
    let stress = tensions.map(|t| t * 9.80665 / (1000. * area));
    let utilization = stress.into_iter().fold(0., f64::max) / s.yield_mpa;
    if ![load, bearing, utilization, h, rise]
        .iter()
        .chain(&tensions)
        .chain(&stress)
        .all(|v| v.is_finite() && *v > 0.)
        || !drag.is_finite()
    {
        return Err("Lift outside numerical range".into());
    }
    let sim = json!({"fictional":true,"id":cad.id,"recipe":r,"method":"analytical","settings":s,
        "hookLoad":load,"tensions":tensions,"stressMPa":stress,"utilization":utilization,
        "dragKN":drag,"bearingKPa":bearing,"tiltDeg":tilt.to_degrees(),"edits":edits});
    let mut c = json!(cad);
    c["plates"] = json!(plates);
    c["edits"] = edits.clone();
    Ok(json!({"cad":c,"sim":sim}))
}

fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|w| same(v, w)))
        }
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y).all(|(v, w)| same(v, w))
        }
        (Value::Number(x), Value::Number(y)) => match (x.as_f64(), y.as_f64()) {
            (Some(v), Some(w)) => (v - w).abs() <= 1e-10 * w.abs().max(1.),
            _ => false,
        },
        _ => a == b,
    }
}

pub(crate) fn verify(c: &Value, s: &Value) -> Result<(Value, Value), String> {
    let mut expected =
        solve(&json!({"edits":c["edits"],"recipe":c["recipe"],"settings":s["settings"]}))?;
    if !same(c, &expected["cad"]) || !same(s, &expected["sim"]) {
        return Err("Recalculate the simulation for these exact part edits.".into());
    }
    for (key, extra) in [("cad", "plates"), ("sim", "tiltDeg")] {
        let obj = expected[key].as_object_mut().unwrap();
        obj.remove("edits");
        obj.remove(extra);
    }
    Ok((expected["cad"].take(), expected["sim"].take()))
}
