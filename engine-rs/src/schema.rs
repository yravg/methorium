//! Procedure step-file schema, version 0.1 (mirror of `src/core/schema.ts`).
//!
//! Input is checked as JSON first, so every problem gets a dotted path like the
//! TypeScript parser gives (`steps.0.duration`); only then is it deserialised.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub const SCHEMA_VERSION: &str = "0.1";

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct PlanPoint {
    pub x: f64,
    pub z: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Placement {
    pub x: f64,
    pub z: f64,
    #[serde(default)]
    pub heading: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Site {
    pub kind: String,
    pub water_depth: f64,
    pub seabed: String,
    pub target: Placement,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Crane {
    pub pedestal: PlanPoint,
    pub pedestal_height: f64,
    pub swl: f64,
    pub working_radius: f64,
    pub boom_tip_elevation: f64,
    pub initial_slew: f64,
    pub initial_hook_elevation: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CraneVesselParams {
    pub loa: f64,
    pub beam: f64,
    pub depth: f64,
    pub freeboard: f64,
    pub crane: Crane,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CargoBargeParams {
    pub loa: f64,
    pub beam: f64,
    pub freeboard: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JacketParams {
    pub legs: u32,
    pub height: f64,
    pub top_bay: [f64; 2],
    pub base_bay: [f64; 2],
    pub levels: u32,
    pub leg_diameter: f64,
    pub mudmat: f64,
    pub mass: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlingParams {
    pub sling_length: f64,
    pub mass: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "asset")]
pub enum Actor {
    #[serde(rename = "vessel.crane-vessel")]
    CraneVessel {
        label: String,
        placement: Placement,
        params: CraneVesselParams,
        #[serde(default)]
        assumed: Vec<String>,
    },
    #[serde(rename = "vessel.cargo-barge")]
    CargoBarge {
        label: String,
        placement: Placement,
        params: CargoBargeParams,
        #[serde(default)]
        assumed: Vec<String>,
    },
    #[serde(rename = "structure.jacket")]
    Jacket {
        label: String,
        params: JacketParams,
        #[serde(rename = "restsOn")]
        rests_on: String,
        #[serde(default)]
        assumed: Vec<String>,
    },
    #[serde(rename = "rigging.sling-4")]
    SlingSet {
        label: String,
        params: SlingParams,
        #[serde(default)]
        assumed: Vec<String>,
    },
}

impl Actor {
    pub fn asset(&self) -> &'static str {
        match self {
            Actor::CraneVessel { .. } => "vessel.crane-vessel",
            Actor::CargoBarge { .. } => "vessel.cargo-barge",
            Actor::Jacket { .. } => "structure.jacket",
            Actor::SlingSet { .. } => "rigging.sling-4",
        }
    }
    pub fn assumed(&self) -> &[String] {
        match self {
            Actor::CraneVessel { assumed, .. }
            | Actor::CargoBarge { assumed, .. }
            | Actor::Jacket { assumed, .. }
            | Actor::SlingSet { assumed, .. } => assumed,
        }
    }
    /// Names of the actor's parameters (for the `assumed` check).
    pub fn param_names(&self) -> &'static [&'static str] {
        match self {
            Actor::CraneVessel { .. } => &["loa", "beam", "depth", "freeboard", "crane"],
            Actor::CargoBarge { .. } => &["loa", "beam", "freeboard"],
            Actor::Jacket { .. } => &[
                "legs",
                "height",
                "topBay",
                "baseBay",
                "levels",
                "legDiameter",
                "mudmat",
                "mass",
            ],
            Actor::SlingSet { .. } => &["slingLength", "mass"],
        }
    }
    /// Which Actions this Asset supports (`src/core/library.ts`).
    pub fn actions(&self) -> &'static [&'static str] {
        match self {
            Actor::CraneVessel { .. } => {
                &["attach", "hoist", "slew", "lower", "set-down", "release"]
            }
            Actor::CargoBarge { .. } => &["sail"],
            _ => &[],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "action")]
pub enum Action {
    #[serde(rename = "attach")]
    Attach { load: String, rigging: String },
    #[serde(rename = "hoist")]
    Hoist {
        by: f64,
        #[serde(default)]
        hold: f64,
    },
    #[serde(rename = "slew")]
    Slew { to: f64 },
    #[serde(rename = "lower")]
    #[serde(rename_all = "camelCase")]
    Lower { to_elevation: f64 },
    #[serde(rename = "set-down")]
    SetDown { load: String, tolerance: f64 },
    #[serde(rename = "release")]
    Release { rigging: String },
    #[serde(rename = "sail")]
    Sail { to: PlanPoint },
}

impl Action {
    pub fn name(&self) -> &'static str {
        match self {
            Action::Attach { .. } => "attach",
            Action::Hoist { .. } => "hoist",
            Action::Slew { .. } => "slew",
            Action::Lower { .. } => "lower",
            Action::SetDown { .. } => "set-down",
            Action::Release { .. } => "release",
            Action::Sail { .. } => "sail",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Step {
    pub id: String,
    pub title: String,
    pub actor: String,
    pub duration: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pace: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub narration: Option<String>,
    #[serde(flatten)]
    pub action: Action,
}

impl Step {
    /// Line spoken over this step; defaults to the title.
    pub fn narration_text(&self) -> &str {
        self.narration.as_deref().unwrap_or(&self.title)
    }
    pub fn hold(&self) -> f64 {
        match self.action {
            Action::Hoist { hold, .. } => hold,
            _ => 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Units {
    pub length: String,
    pub mass: String,
    pub time: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Procedure {
    pub schema_version: String,
    pub id: String,
    pub title: String,
    pub fictional: bool,
    pub units: Units,
    pub site: Site,
    pub pace: f64,
    pub actors: IndexMap<String, Actor>,
    pub steps: Vec<Step>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cad_manifest: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sim_manifest: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Issue {
    pub path: String,
    pub message: String,
}

/// Validate JSON as a Procedure. Never panics on bad input.
pub fn parse_procedure(input: &Value) -> Result<Procedure, Vec<Issue>> {
    let mut v = Check::default();
    v.procedure(input);
    if !v.issues.is_empty() {
        return Err(v.issues);
    }
    serde_json::from_value(input.clone()).map_err(|e| {
        vec![Issue {
            path: String::new(),
            message: e.to_string(),
        }]
    })
}

// ---------------------------------------------------------------------------------------------
// JSON checks with paths

#[derive(Default)]
struct Check {
    path: Vec<String>,
    issues: Vec<Issue>,
}

#[derive(Clone, Copy)]
enum Num {
    Finite,
    Positive,
    NonNegative,
}

impl Check {
    fn issue(&mut self, extra: Option<&str>, message: impl Into<String>) {
        let mut p = self.path.clone();
        if let Some(k) = extra {
            p.push(k.to_string());
        }
        self.issues.push(Issue {
            path: p.join("."),
            message: message.into(),
        });
    }

    fn at<F: FnOnce(&mut Self)>(&mut self, key: &str, f: F) {
        self.path.push(key.to_string());
        f(self);
        self.path.pop();
    }

    /// Object with exactly these keys (`optional` may be absent). Returns the map when it is an object.
    fn object<'a>(
        &mut self,
        v: &'a Value,
        required: &[&str],
        optional: &[&str],
    ) -> Option<&'a Map<String, Value>> {
        let Some(m) = v.as_object() else {
            self.issue(None, "expected object");
            return None;
        };
        for k in required {
            if !m.contains_key(*k) {
                self.issue(Some(k), "required");
            }
        }
        let unknown: Vec<&String> = m
            .keys()
            .filter(|k| !required.contains(&k.as_str()) && !optional.contains(&k.as_str()))
            .collect();
        if !unknown.is_empty() {
            let names: Vec<String> = unknown.iter().map(|k| format!("\"{k}\"")).collect();
            self.issue(
                None,
                format!("Unrecognized key(s) in object: {}", names.join(", ")),
            );
        }
        Some(m)
    }

    fn num(&mut self, m: &Map<String, Value>, key: &str, kind: Num) {
        let Some(v) = m.get(key) else { return };
        self.at(key, |c| match v.as_f64() {
            None => c.issue(None, "expected number"),
            Some(n) if !n.is_finite() => c.issue(None, "expected finite number"),
            Some(n) => match kind {
                Num::Positive if n <= 0.0 => c.issue(None, "Too small: expected number to be >0"),
                Num::NonNegative if n < 0.0 => {
                    c.issue(None, "Too small: expected number to be >=0")
                }
                _ => {}
            },
        });
    }

    fn string(&mut self, m: &Map<String, Value>, key: &str, min1: bool) {
        let Some(v) = m.get(key) else { return };
        self.at(key, |c| match v.as_str() {
            None => c.issue(None, "expected string"),
            Some("") if min1 => c.issue(None, "Too small: expected string to have >=1 characters"),
            _ => {}
        });
    }

    fn id(&mut self, m: &Map<String, Value>, key: &str) {
        let Some(v) = m.get(key) else { return };
        self.at(key, |c| match v.as_str() {
            Some(s) if is_id(s) => {}
            Some(_) => c.issue(None, "lower-case id: letters, digits, hyphens"),
            None => c.issue(None, "expected string"),
        });
    }

    fn literal(&mut self, m: &Map<String, Value>, key: &str, want: &Value) {
        let Some(v) = m.get(key) else { return };
        if v != want {
            self.issue(Some(key), format!("Invalid input: expected {want}"));
        }
    }

    fn one_of(&mut self, m: &Map<String, Value>, key: &str, options: &[&str]) {
        let Some(v) = m.get(key) else { return };
        if !v.as_str().is_some_and(|s| options.contains(&s)) {
            self.issue(
                Some(key),
                format!("Invalid option: expected one of {}", options.join("|")),
            );
        }
    }

    fn assumed(&mut self, m: &Map<String, Value>) {
        let Some(v) = m.get("assumed") else { return };
        self.at("assumed", |c| match v.as_array() {
            None => c.issue(None, "expected array"),
            Some(a) => {
                for (i, x) in a.iter().enumerate() {
                    if !x.is_string() {
                        c.issue(Some(&i.to_string()), "expected string");
                    }
                }
            }
        });
    }

    fn plan_point(&mut self, v: &Value, heading: bool) {
        let opt: &[&str] = if heading { &["heading"] } else { &[] };
        if let Some(m) = self.object(v, &["x", "z"], opt) {
            self.num(m, "x", Num::Finite);
            self.num(m, "z", Num::Finite);
            self.num(m, "heading", Num::Finite);
        }
    }

    fn sub<F: FnOnce(&mut Self, &Value)>(&mut self, m: &Map<String, Value>, key: &str, f: F) {
        if let Some(v) = m.get(key) {
            self.at(key, |c| f(c, v));
        }
    }

    fn procedure(&mut self, v: &Value) {
        let req = [
            "schemaVersion",
            "id",
            "title",
            "fictional",
            "units",
            "site",
            "pace",
            "actors",
            "steps",
        ];
        let Some(m) = self.object(v, &req, &["cadManifest", "simManifest"]) else {
            return;
        };
        for (key, kind) in [("cadManifest", "cad"), ("simManifest", "sim")] {
            self.sub(m, key, |c, v| {
                let id = v
                    .as_str()
                    .and_then(|s| s.strip_prefix(&format!("{kind}/")))
                    .and_then(|s| s.strip_suffix("/manifest.json"));
                if !id.is_some_and(is_id) {
                    c.issue(None, format!("expected {kind}/<id>/manifest.json"));
                }
            });
        }
        self.literal(m, "schemaVersion", &Value::from(SCHEMA_VERSION));
        self.id(m, "id");
        self.string(m, "title", true);
        self.literal(m, "fictional", &Value::Bool(true));
        self.sub(m, "units", |c, u| {
            if let Some(u) = c.object(u, &["length", "mass", "time"], &[]) {
                c.literal(u, "length", &Value::from("m"));
                c.literal(u, "mass", &Value::from("t"));
                c.literal(u, "time", &Value::from("min"));
            }
        });
        self.sub(m, "site", |c, s| {
            if let Some(s) = c.object(s, &["kind", "waterDepth", "seabed", "target"], &[]) {
                c.literal(s, "kind", &Value::from("offshore"));
                c.num(s, "waterDepth", Num::Positive);
                c.one_of(s, "seabed", &["sand", "clay", "rock"]);
                c.sub(s, "target", |c, t| c.plan_point(t, true));
            }
        });
        self.num(m, "pace", Num::Positive);
        self.sub(m, "actors", |c, a| match a.as_object() {
            None => c.issue(None, "expected record"),
            Some(a) => {
                for (k, actor) in a {
                    if !is_id(k) {
                        c.issue(Some(k), "lower-case id: letters, digits, hyphens");
                    }
                    c.at(k, |c| c.actor(actor));
                }
            }
        });
        self.sub(m, "steps", |c, s| match s.as_array() {
            None => c.issue(None, "expected array"),
            Some(a) if a.is_empty() => c.issue(None, "Too small: expected array to have >=1 items"),
            Some(a) => {
                for (i, st) in a.iter().enumerate() {
                    c.at(&i.to_string(), |c| c.step(st));
                }
            }
        });
        if self.issues.is_empty() {
            let mut seen = std::collections::HashSet::new();
            for (i, s) in m["steps"].as_array().into_iter().flatten().enumerate() {
                let id = s["id"].as_str().unwrap_or_default();
                if !seen.insert(id.to_string()) {
                    self.issues.push(Issue {
                        path: format!("steps.{i}.id"),
                        message: format!("duplicate step id \"{id}\""),
                    });
                }
            }
        }
    }

    fn actor(&mut self, v: &Value) {
        let asset = v.get("asset").and_then(Value::as_str);
        let base = ["asset", "label", "params"];
        match asset {
            Some("vessel.crane-vessel") => {
                let Some(m) = self.object(v, &[&base[..], &["placement"]].concat(), &["assumed"])
                else {
                    return;
                };
                self.string(m, "label", true);
                self.sub(m, "placement", |c, p| c.plan_point(p, true));
                self.sub(m, "params", |c, p| {
                    let Some(p) = c.object(p, &["loa", "beam", "depth", "freeboard", "crane"], &[])
                    else {
                        return;
                    };
                    for k in ["loa", "beam", "depth", "freeboard"] {
                        c.num(p, k, Num::Positive);
                    }
                    c.sub(p, "crane", |c, cr| {
                        let req = [
                            "pedestal",
                            "pedestalHeight",
                            "swl",
                            "workingRadius",
                            "boomTipElevation",
                            "initialSlew",
                            "initialHookElevation",
                        ];
                        let Some(cr) = c.object(cr, &req, &[]) else {
                            return;
                        };
                        c.sub(cr, "pedestal", |c, p| c.plan_point(p, false));
                        for k in ["pedestalHeight", "swl", "workingRadius", "boomTipElevation"] {
                            c.num(cr, k, Num::Positive);
                        }
                        c.num(cr, "initialSlew", Num::Finite);
                        c.num(cr, "initialHookElevation", Num::Finite);
                    });
                });
                self.assumed(m);
            }
            Some("vessel.cargo-barge") => {
                let Some(m) = self.object(v, &[&base[..], &["placement"]].concat(), &["assumed"])
                else {
                    return;
                };
                self.string(m, "label", true);
                self.sub(m, "placement", |c, p| c.plan_point(p, true));
                self.sub(m, "params", |c, p| {
                    let Some(p) = c.object(p, &["loa", "beam", "freeboard"], &[]) else {
                        return;
                    };
                    for k in ["loa", "beam", "freeboard"] {
                        c.num(p, k, Num::Positive);
                    }
                });
                self.assumed(m);
            }
            Some("structure.jacket") => {
                let Some(m) = self.object(v, &[&base[..], &["restsOn"]].concat(), &["assumed"])
                else {
                    return;
                };
                self.string(m, "label", true);
                self.id(m, "restsOn");
                self.sub(m, "params", |c, p| {
                    let req = [
                        "legs",
                        "height",
                        "topBay",
                        "baseBay",
                        "levels",
                        "legDiameter",
                        "mudmat",
                        "mass",
                    ];
                    let Some(p) = c.object(p, &req, &[]) else {
                        return;
                    };
                    c.literal(p, "legs", &Value::from(4));
                    for k in ["height", "legDiameter", "mudmat", "mass"] {
                        c.num(p, k, Num::Positive);
                    }
                    for k in ["topBay", "baseBay"] {
                        c.sub(p, k, |c, b| match b.as_array() {
                            Some(a) if a.len() == 2 => {
                                for (i, x) in a.iter().enumerate() {
                                    if !x.as_f64().is_some_and(|n| n.is_finite() && n > 0.0) {
                                        c.issue(Some(&i.to_string()), "expected positive number");
                                    }
                                }
                            }
                            _ => c.issue(None, "expected tuple of 2"),
                        });
                    }
                    c.sub(p, "levels", |c, l| match l.as_f64() {
                        Some(n) if n.fract() == 0.0 && (2.0..=10.0).contains(&n) => {}
                        _ => c.issue(None, "expected integer 2..10"),
                    });
                });
                self.assumed(m);
            }
            Some("rigging.sling-4") => {
                let Some(m) = self.object(v, &base, &["assumed"]) else {
                    return;
                };
                self.string(m, "label", true);
                self.sub(m, "params", |c, p| {
                    let Some(p) = c.object(p, &["slingLength", "mass"], &[]) else {
                        return;
                    };
                    c.num(p, "slingLength", Num::Positive);
                    c.num(p, "mass", Num::Positive);
                });
                self.assumed(m);
            }
            _ => self.issue(Some("asset"), "Invalid input: unknown asset"),
        }
    }

    fn step(&mut self, v: &Value) {
        let action = v.get("action").and_then(Value::as_str);
        let base = ["id", "title", "actor", "duration", "action"];
        let opt_base = ["pace", "notes", "narration"];
        let (req, opt): (&[&str], &[&str]) = match action {
            Some("attach") => (&["load", "rigging"], &[]),
            Some("hoist") => (&["by"], &["hold"]),
            Some("slew") => (&["to"], &[]),
            Some("lower") => (&["toElevation"], &[]),
            Some("set-down") => (&["load", "tolerance"], &[]),
            Some("release") => (&["rigging"], &[]),
            Some("sail") => (&["to"], &[]),
            _ => {
                self.issue(Some("action"), "Invalid input: unknown action");
                return;
            }
        };
        let Some(m) = self.object(
            v,
            &[&base[..], req].concat(),
            &[&opt_base[..], opt].concat(),
        ) else {
            return;
        };
        self.id(m, "id");
        self.string(m, "title", true);
        self.id(m, "actor");
        self.num(m, "duration", Num::NonNegative);
        if m.get("duration")
            .and_then(Value::as_f64)
            .is_some_and(|d| d == 0.0)
        {
            self.issue(Some("duration"), "duration must be > 0 minutes");
        }
        self.num(m, "pace", Num::Positive);
        self.string(m, "notes", false);
        self.string(m, "narration", true);
        match action {
            Some("attach") => {
                self.id(m, "load");
                self.id(m, "rigging");
            }
            Some("hoist") => {
                self.num(m, "by", Num::Positive);
                self.num(m, "hold", Num::NonNegative);
            }
            Some("slew") => self.num(m, "to", Num::Finite),
            Some("lower") => self.num(m, "toElevation", Num::Finite),
            Some("set-down") => {
                self.id(m, "load");
                self.num(m, "tolerance", Num::Positive);
            }
            Some("release") => self.id(m, "rigging"),
            Some("sail") => self.sub(m, "to", |c, p| c.plan_point(p, false)),
            _ => {}
        }
    }
}

pub fn is_id(s: &str) -> bool {
    let mut ch = s.chars();
    matches!(ch.next(), Some('a'..='z'))
        && ch.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}
