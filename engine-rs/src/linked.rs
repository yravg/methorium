//! Resolve only the inputs named by the Procedure. No filesystem or implicit fallback.
use crate::{
    CompileOptions, CompileResult, Finding, Procedure, Severity, Timeline,
    cad::{Cad, Recipe, build_cad},
    compile,
    evaluate::{sample_discrete, sample_scalar},
    fmt::to_fixed,
    pacing::Thresholds,
    schema::{Actor, is_id},
    timeline::{LIBRARY_VERSION, LoadSupport, Track},
};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::Value;
use std::collections::HashSet;

#[derive(Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Settings {
    pub daf: f64,
    pub current: f64,
    pub hook_limit: f64,
    pub sling_limit: f64,
    #[serde(rename = "yieldMPa")]
    pub yield_mpa: f64,
    pub speed_limit: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Sim {
    fictional: bool,
    id: String,
    recipe: Recipe,
    method: String,
    settings: Settings,
    hook_load: f64,
    tensions: [f64; 4],
    #[serde(rename = "stressMPa")]
    stress_mpa: [f64; 4],
    utilization: f64,
    #[serde(rename = "dragKN")]
    drag_kn: f64,
    #[serde(rename = "bearingKPa")]
    bearing_kpa: f64,
}

fn close(a: f64, b: f64) -> bool {
    a.is_finite() && b.is_finite() && (a - b).abs() <= 1e-9 * a
}

fn peak(values: [f64; 4]) -> f64 {
    values.into_iter().fold(0., f64::max)
}

impl Sim {
    fn valid(&self) -> bool {
        let s = &self.settings;
        self.fictional
            && self.method == "analytical"
            && is_id(&self.id)
            && self.recipe.valid()
            && s.daf >= 1.
            && s.current >= 0.
            && [s.hook_limit, s.sling_limit, s.yield_mpa, s.speed_limit]
                .iter()
                .all(|v| *v > 0.)
            && self.drag_kn >= 0.
            && [self.hook_load, self.utilization, self.bearing_kpa]
                .iter()
                .chain(&self.tensions)
                .chain(&self.stress_mpa)
                .all(|v| *v > 0.)
            && close(self.utilization, peak(self.stress_mpa) / s.yield_mpa)
    }
}

fn valid_cad(c: &Cad) -> bool {
    let Ok(expected) = build_cad(&c.recipe) else {
        return false;
    };
    let mut ids = HashSet::new();
    c.fictional
        && is_id(&c.id)
        && c.mass > 0.
        && c.volume > 0.
        && close(c.mass, c.volume * c.recipe.density)
        && c.cog.x == 0.
        && c.cog.z == 0.
        && c.cog.y > 0.
        && c.cog.y < c.recipe.height
        && c.lift_points == expected.lift_points
        && c.bounds.min == expected.bounds.min
        && c.bounds.max == expected.bounds.max
        && c.members.len() == expected.members.len()
        && c.members.iter().all(|m| {
            let section = if m.id.starts_with("leg-") {
                (c.recipe.leg_diameter, c.recipe.leg_wall)
            } else {
                (c.recipe.brace_diameter, c.recipe.brace_wall)
            };
            !m.id.is_empty() && ids.insert(&m.id) && m.a != m.b && (m.diameter, m.wall) == section
        })
}

pub(crate) fn blocked(p: &Procedure, code: &str, reason: &str) -> CompileResult {
    CompileResult {
        timeline: Timeline {
            suspension: None,
            procedure_id: p.id.clone(),
            title: p.title.clone(),
            library_version: LIBRARY_VERSION.into(),
            duration: 0.,
            procedure_duration: 0.,
            site: p.site.clone(),
            actors: Default::default(),
            assumed: vec![],
            steps: vec![],
            captions: vec![],
            narration: vec![],
            tracks: Default::default(),
        },
        findings: vec![Finding::new(Severity::Error, code, None, reason.into())],
    }
}

fn decode<T: DeserializeOwned>(
    v: Option<&Value>,
    kind: &str,
    path: &str,
    id: &str,
) -> Result<T, (String, String)> {
    let name = if kind == "cad" { "CAD" } else { "simulation" };
    let value = v.filter(|v| !v.is_null()).ok_or_else(|| {
        (
            format!("{kind}-missing"),
            format!("Missing {name} manifest for {id}."),
        )
    })?;
    // Serde also accepts positional sequences for structs; the JSON contract does not.
    let named = value["recipe"].is_object()
        && if kind == "cad" {
            value["cog"].is_object()
                && value["bounds"]["min"].is_object()
                && value["bounds"]["max"].is_object()
                && value["liftPoints"]
                    .as_array()
                    .is_some_and(|points| points.iter().all(Value::is_object))
                && value["members"].as_array().is_some_and(|members| {
                    members
                        .iter()
                        .all(|m| m["a"].is_object() && m["b"].is_object())
                })
        } else {
            value["settings"].is_object()
        };
    if !named {
        return Err((
            format!("{kind}-invalid"),
            format!("Invalid object in {path}."),
        ));
    }
    T::deserialize(value).map_err(|e| (format!("{kind}-invalid"), format!("Invalid {path}: {e}.")))
}

/// Validate all declared links before applying any of them. Unlinked inputs are ignored.
pub fn compile_linked(
    p: &Procedure,
    cad: Option<&Value>,
    sim: Option<&Value>,
    cfg: &Thresholds,
    options: &CompileOptions,
) -> CompileResult {
    let Some(path) = &p.cad_manifest else {
        return if p.sim_manifest.is_some() {
            blocked(
                p,
                "cad-missing",
                &format!("Missing CAD manifest for {}.", p.id),
            )
        } else {
            compile(p, cfg, options)
        };
    };
    // Accept overrides only as an exact, independently recomputed pair.
    let pair = if let Some(c) = cad.filter(|c| c.get("edits").is_some()) {
        let Some(s) = sim.filter(|_| p.sim_manifest.is_some()) else {
            return blocked(
                p,
                "sim-missing",
                "Part edits require the matching lift simulation.",
            );
        };
        match crate::lift::verify(c, s) {
            Ok(v) => Some(v),
            Err(msg) => return blocked(p, "sim-stale", &msg),
        }
    } else {
        None
    };
    let suspension = if let (Some(c), Some(s), Some(_)) = (cad, sim, &pair) {
        let input =
            serde_json::json!({"recipe":c["recipe"],"edits":c["edits"],"settings":s["settings"]});
        match crate::suspension::profile(&input) {
            Ok(table) => Some(table),
            Err(msg) => return blocked(p, "sim-invalid", &msg),
        }
    } else {
        None
    };
    let (cad, sim) = match &pair {
        Some((c, s)) => (Some(c), Some(s)),
        None => (cad, sim),
    };
    let cad: Cad = match decode(cad, "cad", path, &p.id) {
        Ok(v) => v,
        Err((code, msg)) => return blocked(p, &code, &msg),
    };
    if pair.is_none() && !valid_cad(&cad) {
        return blocked(
            p,
            "cad-invalid",
            &format!("Invalid CAD geometry in {path}."),
        );
    }
    let r = &cad.recipe;
    if cad.id != p.id || r.id != p.id || path != &format!("cad/{}/manifest.json", p.id) {
        return blocked(
            p,
            "cad-mismatch",
            &format!("CAD path and manifest IDs must match {}.", p.id),
        );
    }
    let mut loads = p
        .actors
        .iter()
        .filter(|(_, actor)| matches!(actor, Actor::Jacket { .. }));
    let (Some((load, _)), None) = (loads.next(), loads.next()) else {
        return blocked(
            p,
            "cad-target",
            "A linked Procedure requires exactly one jacket.",
        );
    };
    let sim = if let Some(sim_path) = &p.sim_manifest {
        let s: Sim = match decode(sim, "sim", sim_path, &p.id) {
            Ok(v) => v,
            Err((code, msg)) => return blocked(p, &code, &msg),
        };
        if !s.valid() {
            return blocked(
                p,
                "sim-invalid",
                &format!("Invalid simulation in {sim_path}."),
            );
        }
        if s.id != p.id || s.recipe.id != p.id || sim_path != &format!("sim/{}/manifest.json", p.id)
        {
            return blocked(
                p,
                "sim-mismatch",
                &format!("Simulation path and manifest IDs must match {}.", p.id),
            );
        }
        if &s.recipe != r || !close(s.hook_load, cad.mass * s.settings.daf) {
            return blocked(
                p,
                "sim-stale",
                &format!("Simulation no longer matches {path}. Re-run the analysis."),
            );
        }
        Some(s)
    } else {
        None
    };
    let mut resolved = p.clone();
    resolved.cad_manifest = None;
    resolved.sim_manifest = None;
    for actor in resolved.actors.values_mut() {
        match actor {
            Actor::Jacket {
                params, assumed, ..
            } => {
                params.height = r.height;
                params.top_bay = r.top_bay;
                params.base_bay = r.base_bay;
                params.levels = r.levels;
                params.leg_diameter = r.leg_diameter;
                params.mudmat = r.mudmat;
                params.mass = cad.mass;
                assumed.retain(|k| {
                    !matches!(
                        k.as_str(),
                        "height"
                            | "topBay"
                            | "baseBay"
                            | "levels"
                            | "legDiameter"
                            | "mudmat"
                            | "mass"
                    )
                });
            }
            Actor::SlingSet {
                params, assumed, ..
            } => {
                params.sling_length = r.sling_length;
                assumed.retain(|k| k != "slingLength");
            }
            _ => {}
        }
    }
    let mut out = compile(&resolved, cfg, options);
    out.timeline.suspension = suspension;
    if let Some(sim) = sim {
        advisories(&mut out, load, &sim);
    }
    out
}

fn advisories(out: &mut CompileResult, load: &str, sim: &Sim) {
    let tl = &out.timeline;
    let Some(Track::Support { keys }) = tl.tracks.get(&format!("{load}.support")) else {
        return;
    };
    let s = &sim.settings;
    let tension = peak(sim.tensions);
    let stress = peak(sim.stress_mpa);
    for step in &tl.steps {
        if !matches!(
            step.action.as_str(),
            "hoist" | "lower" | "set-down" | "slew"
        ) {
            continue;
        }
        let LoadSupport::Hook { crane, below, .. } = sample_discrete(keys, step.motion_start)
        else {
            continue;
        };
        if crane != &step.actor {
            continue;
        }
        let slew = step.action == "slew";
        let channel = if slew { "slew" } else { "hookElevation" };
        let Some(Track::Scalar { keys, .. }) = tl.tracks.get(&format!("{crane}.{channel}")) else {
            continue;
        };
        let start = sample_scalar(keys, step.motion_start);
        let end = sample_scalar(keys, step.motion_end);
        if start == end {
            continue;
        }
        let mut warn = |code: &str, message: String| {
            out.findings.push(Finding::new(
                Severity::Warning,
                code,
                Some(&step.id),
                message,
            ))
        };
        if sim.hook_load > s.hook_limit {
            warn(
                "sim-hook-limit",
                format!(
                    "Advisory hook load {} t exceeds {} t.",
                    to_fixed(sim.hook_load, 1),
                    to_fixed(s.hook_limit, 1)
                ),
            );
        }
        if tension > s.sling_limit {
            warn(
                "sim-sling-limit",
                format!(
                    "Advisory maximum sling tension {} t exceeds {} t.",
                    to_fixed(tension, 1),
                    to_fixed(s.sling_limit, 1)
                ),
            );
        }
        if stress > s.yield_mpa {
            warn(
                "sim-yield",
                format!(
                    "Advisory maximum leg stress {} MPa exceeds {} MPa.",
                    to_fixed(stress, 1),
                    to_fixed(s.yield_mpa, 1)
                ),
            );
        }
        // The swept jacket (not just its base) intersects the upper 10 m of water.
        let speed = (start - end) / (60. * (step.proc_motion_end - step.proc_start));
        if !slew
            && end < start
            && end - below <= 0.
            && start - below + sim.recipe.height >= -10.
            && speed > s.speed_limit
            && speed.is_finite()
        {
            warn(
                "sim-splash-speed",
                format!(
                    "Mean lowering rate {} m/s exceeds {} m/s in the splash zone.",
                    to_fixed(speed, 4),
                    to_fixed(s.speed_limit, 4)
                ),
            );
        }
    }
}
