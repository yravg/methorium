//! Compile Methorium `.seq.json` installation procedure steps into scaled 2D
//! AutoCAD/ZWCAD Method-Statement drawings (`.dxf`) on an ISO A3 (`420 x 297 mm`)
//! grid, sharing 100% of `methorium-engine`'s kinematics and domain Findings.

use std::fs;
use std::path::{Path, PathBuf};

use methorium::geometry::{lift_point_offset, plan_direction, rigging_drop, slew_centre};
use methorium::pacing::Thresholds;
use methorium::schema::{Actor, CraneVesselParams, JacketParams, Placement, SlingParams};
use methorium::timeline::TimedStep;
use methorium::{
    CompileOptions, CompileResult, Finding, Procedure, SceneState, Severity, compile, evaluate,
    parse_procedure,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::dxf_io::{DxfWriteOptions, save_dxf_with_options};
use crate::model::{BuildPhase, CadEntity, Geometry, Pt};

const STANDARD_SCALES: &[f32] = &[
    25.0, 50.0, 75.0, 100.0, 125.0, 150.0, 200.0, 250.0, 300.0, 400.0, 500.0, 600.0, 750.0, 1000.0,
    1250.0, 1500.0, 2000.0, 2500.0,
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SheetKind {
    Elevation,
    DeckPlan,
    Combined,
}

impl SheetKind {
    pub fn parse(s: &str) -> Result<Self, String> {
        match s.trim().to_ascii_lowercase().as_str() {
            "elevation" | "elev" => Ok(Self::Elevation),
            "deck-plan" | "deck" | "plan" => Ok(Self::DeckPlan),
            "combined" | "comb" | "both" => Ok(Self::Combined),
            other => Err(format!(
                "unknown sheet kind '{other}' (expected elevation, deck-plan, or combined)"
            )),
        }
    }

    pub fn slug(self) -> &'static str {
        match self {
            Self::Elevation => "elevation",
            Self::DeckPlan => "deck-plan",
            Self::Combined => "combined",
        }
    }

    pub fn title_label(self) -> &'static str {
        match self {
            Self::Elevation => "LIFT ELEVATION",
            Self::DeckPlan => "BARGE DECK & SEA-FASTENING PLAN",
            Self::Combined => "METHOD STATEMENT - ELEVATION & PLAN",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CoordSpace {
    SheetMm,
    ModelMm,
}

impl CoordSpace {
    pub fn parse(s: &str) -> Result<Self, String> {
        match s.trim().to_ascii_lowercase().as_str() {
            "sheet-mm" | "sheet" | "paper" => Ok(Self::SheetMm),
            "model-mm" | "model" | "1:1" => Ok(Self::ModelMm),
            other => Err(format!(
                "unknown coordinate space '{other}' (expected sheet-mm or model-mm)"
            )),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StopperBox {
    pub x_m: f64,
    pub z_m: f64,
    pub length_m: f64,
    pub width_m: f64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrillageBeam {
    pub x1_m: f64,
    pub z1_m: f64,
    pub x2_m: f64,
    pub z2_m: f64,
    #[serde(default = "default_beam_width")]
    pub width_m: f64,
}

fn default_beam_width() -> f64 {
    0.8
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrillageSpec {
    #[serde(default)]
    pub frame_spacing_m: Option<f64>,
    #[serde(default)]
    pub beam_height_m: Option<f64>,
    #[serde(default)]
    pub beams: Vec<GrillageBeam>,
    #[serde(default)]
    pub stoppers: Vec<StopperBox>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevisionRow {
    pub rev: String,
    pub date: String,
    pub description: String,
    pub by: String,
    pub chk: String,
    pub app: String,
}

/// Optional `<stem>.cad.json` sidecar for non-jacket cargo shapes (stingers,
/// anchors, skids), custom CoG envelopes, grillage layouts, and title blocks.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CadSidecar {
    pub drawing_no: Option<String>,
    pub revision: Option<String>,
    pub project_label: Option<String>,
    pub client_label: Option<String>,
    pub date: Option<String>,
    pub daf: Option<f64>,
    pub cog_offset_m: Option<[f64; 3]>,
    pub cog_envelope_m: Option<[f64; 3]>,
    pub boom_pivot_local_m: Option<[f64; 3]>,
    pub spreader_bar_m: Option<f64>,
    /// Optional 2D elevation outline `[[u_along_m, y_above_base_m], ...]`
    pub custom_elevation_profile: Option<Vec<[f64; 2]>>,
    /// Optional 2D plan outline `[[u_fwd_m, v_port_m], ...]`
    pub custom_plan_profile: Option<Vec<[f64; 2]>>,
    /// Optional explicit sling lift points in load-local `[x, y, z]` metres
    pub custom_lift_points_m: Option<Vec<[f64; 3]>>,
    pub grillage: Option<GrillageSpec>,
    #[serde(default)]
    pub revisions: Vec<RevisionRow>,
}

#[derive(Debug, Clone)]
pub struct SeqCompileRequest {
    pub seq_path: PathBuf,
    pub sidecar_path: Option<PathBuf>,
    pub step_filter: Option<String>,
    pub sheet: SheetKind,
    pub space: CoordSpace,
    pub fixed_scale: Option<f32>,
    pub allow_local_non_fictional: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LiftMetrics {
    pub step_id: String,
    pub step_number: usize,
    pub step_title: String,
    pub action: String,
    pub scale_denom: f32,
    pub working_radius_m: f64,
    pub slew_deg: f64,
    pub boom_length_m: f64,
    pub boom_angle_deg: f64,
    pub boom_tip_elev_m: f64,
    pub hook_elev_m: f64,
    pub two_block_margin_m: f64,
    pub load_base_elev_m: f64,
    pub sling_length_m: f64,
    pub rigging_drop_m: f64,
    pub sling_angle_deg: f64,
    pub load_mass_t: f64,
    pub rigging_mass_t: f64,
    pub daf: f64,
    pub static_hook_load_t: f64,
    pub dynamic_hook_load_t: f64,
    pub crane_swl_t: f64,
    pub swl_utilisation_pct: f64,
    pub per_leg_tension_t: f64,
    pub active_hook_load_t: f64,
    pub findings_status: String,
}

#[derive(Debug, Clone)]
pub struct CompiledSheet {
    pub title: String,
    pub suggested_filename: String,
    pub entities: Vec<CadEntity>,
    pub write_options: DxfWriteOptions,
    pub metrics: LiftMetrics,
}

pub struct LoadedProcedure {
    pub procedure: Procedure,
    pub compiled: CompileResult,
    pub is_fictional: bool,
    pub sidecar: CadSidecar,
}

impl LoadedProcedure {
    pub fn load(
        seq_path: &Path,
        sidecar_override: Option<&Path>,
        allow_local_non_fictional: bool,
    ) -> Result<Self, String> {
        let raw = fs::read_to_string(seq_path)
            .map_err(|e| format!("failed to read {}: {e}", seq_path.display()))?;
        let mut json: Value = serde_json::from_str(&raw)
            .map_err(|e| format!("invalid JSON in {}: {e}", seq_path.display()))?;

        let is_fictional = json
            .get("fictional")
            .and_then(Value::as_bool)
            .unwrap_or(false);

        if !is_fictional {
            if is_inside_methorium_repo(seq_path) {
                return Err(format!(
                    "data-policy violation: non-fictional procedure {} cannot reside inside the Methorium repository",
                    seq_path.display()
                ));
            }
            if !allow_local_non_fictional {
                return Err(
                    "procedure has fictional=false; pass --allow-local-non-fictional for untracked local files"
                        .into(),
                );
            }
            if let Some(obj) = json.as_object_mut() {
                obj.insert("fictional".into(), Value::Bool(true));
            }
        }

        let procedure = parse_procedure(&json).map_err(|issues| {
            let joined: Vec<String> = issues
                .iter()
                .map(|i| format!("{}: {}", i.path, i.message))
                .collect();
            format!("schema validation failed: {}", joined.join("; "))
        })?;

        let sidecar = load_sidecar(seq_path, sidecar_override)?;
        let compiled = compile(
            &procedure,
            &Thresholds::default(),
            &CompileOptions::default(),
        );

        Ok(Self {
            procedure,
            compiled,
            is_fictional,
            sidecar,
        })
    }

    pub fn step_ids(&self) -> Vec<String> {
        self.compiled
            .timeline
            .steps
            .iter()
            .map(|s| s.id.clone())
            .collect()
    }

    pub fn compile_step_sheet(
        &self,
        step_id: &str,
        sheet: SheetKind,
        space: CoordSpace,
        fixed_scale: Option<f32>,
    ) -> Result<CompiledSheet, String> {
        let step = self
            .compiled
            .timeline
            .steps
            .iter()
            .find(|s| s.id == step_id)
            .ok_or_else(|| format!("step '{step_id}' not found in procedure"))?;

        let state = evaluate(&self.compiled.timeline, step.hold_end);
        build_sheet(self, step, &state, sheet, space, fixed_scale)
    }
}

pub fn compile_seq_sheets(req: &SeqCompileRequest) -> Result<Vec<CompiledSheet>, String> {
    let loaded = LoadedProcedure::load(
        &req.seq_path,
        req.sidecar_path.as_deref(),
        req.allow_local_non_fictional,
    )?;

    let target_ids: Vec<String> = match req.step_filter.as_deref() {
        None => vec![default_highlight_step(&loaded.compiled.timeline.steps)],
        Some("all") => loaded.step_ids(),
        Some(list) => list
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
    };

    let mut out = Vec::with_capacity(target_ids.len());
    for sid in target_ids {
        out.push(loaded.compile_step_sheet(&sid, req.sheet, req.space, req.fixed_scale)?);
    }
    Ok(out)
}

pub fn write_compiled_sheet(dir: &Path, sheet: &CompiledSheet) -> Result<PathBuf, String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("failed to create output directory {}: {e}", dir.display()))?;
    let out_path = dir.join(&sheet.suggested_filename);
    save_dxf_with_options(&out_path, &sheet.entities, sheet.write_options)
        .map_err(|e| format!("failed to save {}: {e}", out_path.display()))?;
    Ok(out_path)
}

fn default_highlight_step(steps: &[TimedStep]) -> String {
    steps
        .iter()
        .find(|s| s.action == "hoist")
        .or_else(|| steps.iter().find(|s| s.action == "set-down"))
        .or_else(|| steps.first())
        .map(|s| s.id.clone())
        .unwrap_or_else(|| "s1".into())
}

fn is_inside_methorium_repo(path: &Path) -> bool {
    let abs = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let mut cur = abs.parent();
    while let Some(dir) = cur {
        if dir.join(".git").exists() {
            let s = dir.to_string_lossy();
            if s.contains("Methorium") || s.contains("methorium") {
                return true;
            }
        }
        cur = dir.parent();
    }
    false
}

fn load_sidecar(seq_path: &Path, explicit: Option<&Path>) -> Result<CadSidecar, String> {
    let candidate = if let Some(p) = explicit {
        Some(p.to_path_buf())
    } else {
        let stem_str = seq_path.to_string_lossy();
        let side = if let Some(base) = stem_str.strip_suffix(".seq.json") {
            PathBuf::from(format!("{base}.cad.json"))
        } else {
            seq_path.with_extension("cad.json")
        };
        side.exists().then_some(side)
    };

    let Some(path) = candidate else {
        return Ok(CadSidecar::default());
    };
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("failed to read CAD sidecar {}: {e}", path.display()))?;
    serde_json::from_str(&raw)
        .map_err(|e| format!("invalid CAD sidecar JSON in {}: {e}", path.display()))
}

// ---------------------------------------------------------------------------
// Viewport mapping & sheet builder
// ---------------------------------------------------------------------------

#[derive(Clone, Copy)]
struct Viewport {
    /// Viewport bounds on the 420x297 mm A3 sheet
    sx0: f32,
    sy0: f32,
    sx1: f32,
    sy1: f32,
    /// World centre (metres)
    wcx: f64,
    wcy: f64,
    /// Engineering scale denominator S (e.g. 500 -> 1:500)
    scale_denom: f32,
}

impl Viewport {
    fn fit(
        sx0: f32,
        sy0: f32,
        sx1: f32,
        sy1: f32,
        w_min: (f64, f64),
        w_max: (f64, f64),
        fixed_scale: Option<f32>,
    ) -> Self {
        let pad_mm = 16.0_f32;
        let avail_w = (sx1 - sx0 - 2.0 * pad_mm).max(20.0);
        let avail_h = (sy1 - sy0 - 2.0 * pad_mm).max(20.0);
        let span_w_mm = ((w_max.0 - w_min.0).max(10.0) * 1000.0) as f32;
        let span_h_mm = ((w_max.1 - w_min.1).max(10.0) * 1000.0) as f32;

        let scale_denom = if let Some(s) = fixed_scale {
            s.max(1.0)
        } else {
            let needed = (span_w_mm / avail_w).max(span_h_mm / avail_h);
            STANDARD_SCALES
                .iter()
                .copied()
                .find(|&s| s >= needed)
                .unwrap_or_else(|| (needed / 500.0).ceil() * 500.0)
        };

        Self {
            sx0,
            sy0,
            sx1,
            sy1,
            wcx: (w_min.0 + w_max.0) * 0.5,
            wcy: (w_min.1 + w_max.1) * 0.5,
            scale_denom,
        }
    }

    fn map(&self, u_m: f64, v_m: f64) -> Pt {
        let factor = 1000.0 / self.scale_denom;
        let cx = (self.sx0 + self.sx1) * 0.5;
        let cy = (self.sy0 + self.sy1) * 0.5;
        Pt::new(
            cx + ((u_m - self.wcx) as f32) * factor,
            cy + ((v_m - self.wcy) as f32) * factor,
        )
    }

    fn len_mm(&self, metres: f64) -> f32 {
        (metres as f32) * (1000.0 / self.scale_denom)
    }
}

struct SheetCanvas {
    entities: Vec<CadEntity>,
}

impl SheetCanvas {
    fn new() -> Self {
        Self {
            entities: Vec::with_capacity(640),
        }
    }

    fn line(&mut self, layer: &str, a: Pt, b: Pt, dashed: bool, ltype: Option<&str>, width: f32) {
        let geom = Geometry::Line {
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            dashed,
        };
        let phase = BuildPhase::infer(layer, &geom);
        self.entities.push(CadEntity {
            layer: layer.into(),
            phase,
            stroke_width: width,
            geometry: geom,
            linetype: ltype.map(Into::into),
            agent_hint: None,
        });
    }

    #[allow(clippy::too_many_arguments)]
    fn rect(&mut self, layer: &str, x: f32, y: f32, w: f32, h: f32, dashed: bool, width: f32) {
        let pts = vec![
            Pt::new(x, y),
            Pt::new(x + w, y),
            Pt::new(x + w, y + h),
            Pt::new(x, y + h),
        ];
        self.polyline(layer, pts, true, dashed, None, width);
    }

    fn polyline(
        &mut self,
        layer: &str,
        points: Vec<Pt>,
        closed: bool,
        dashed: bool,
        ltype: Option<&str>,
        width: f32,
    ) {
        if points.len() < 2 {
            return;
        }
        let geom = Geometry::Polyline {
            points,
            closed,
            dashed,
        };
        let phase = BuildPhase::infer(layer, &geom);
        self.entities.push(CadEntity {
            layer: layer.into(),
            phase,
            stroke_width: width,
            geometry: geom,
            linetype: ltype.map(Into::into),
            agent_hint: None,
        });
    }

    fn circle(&mut self, layer: &str, c: Pt, r: f32, ltype: Option<&str>, width: f32) {
        let geom = Geometry::Circle {
            cx: c.x,
            cy: c.y,
            r: r.max(0.1),
        };
        let phase = BuildPhase::infer(layer, &geom);
        self.entities.push(CadEntity {
            layer: layer.into(),
            phase,
            stroke_width: width,
            geometry: geom,
            linetype: ltype.map(Into::into),
            agent_hint: None,
        });
    }

    fn arc(&mut self, layer: &str, c: Pt, r: f32, start_deg: f32, end_deg: f32, width: f32) {
        let geom = Geometry::Arc {
            cx: c.x,
            cy: c.y,
            r: r.max(0.1),
            start_deg,
            end_deg,
        };
        let phase = BuildPhase::infer(layer, &geom);
        self.entities.push(CadEntity {
            layer: layer.into(),
            phase,
            stroke_width: width,
            geometry: geom,
            linetype: None,
            agent_hint: None,
        });
    }

    fn text(&mut self, layer: &str, x: f32, y: f32, height: f32, content: impl Into<String>) {
        let geom = Geometry::Text {
            x,
            y,
            height,
            content: content.into(),
        };
        let phase = BuildPhase::infer(layer, &geom);
        self.entities.push(CadEntity {
            layer: layer.into(),
            phase,
            stroke_width: 1.0,
            geometry: geom,
            linetype: None,
            agent_hint: None,
        });
    }

    fn hatch_rect(&mut self, x: f32, y: f32, w: f32, h: f32, step: f32) {
        if w <= 0.2 || h <= 0.2 {
            return;
        }
        let mut d = -h;
        while d < w + h {
            let sx = (x + d).clamp(x, x + w);
            let sy = y + (sx - (x + d)).clamp(0.0, h);
            let ex = (x + d + h).clamp(x, x + w);
            let ey = y + (ex - (x + d)).clamp(0.0, h);
            if (ex - sx).hypot(ey - sy) > 0.35 {
                self.line("HATCH", Pt::new(sx, sy), Pt::new(ex, ey), false, None, 0.55);
            }
            d += step;
        }
    }

    fn cog_symbol(&mut self, c: Pt, r: f32) {
        self.circle("TARGET_BOX", c, r, Some("CONTINUOUS"), 1.0);
        self.line(
            "AXES",
            Pt::new(c.x - r * 1.6, c.y),
            Pt::new(c.x + r * 1.6, c.y),
            true,
            None,
            0.75,
        );
        self.line(
            "AXES",
            Pt::new(c.x, c.y - r * 1.6),
            Pt::new(c.x, c.y + r * 1.6),
            true,
            None,
            0.75,
        );
        // Quarter-fill top-right and bottom-left quadrants with radial hatch strokes
        for q in [0_usize, 2] {
            let base_deg = (q as f32) * 90.0;
            for k in 1..=4 {
                let a = (base_deg + (k as f32) * 18.0).to_radians();
                let tip = Pt::new(c.x + r * a.cos(), c.y + r * a.sin());
                self.line("HATCH", c, tip, false, None, 0.65);
            }
        }
    }

    fn dim_h(&mut self, a: Pt, b: Pt, dim_y: f32, label: &str, text_h: f32) {
        let tick = (text_h * 0.45).max(0.9);
        self.line("DIM", a, Pt::new(a.x, dim_y), false, None, 0.70);
        self.line("DIM", b, Pt::new(b.x, dim_y), false, None, 0.70);
        self.line(
            "DIM",
            Pt::new(a.x, dim_y),
            Pt::new(b.x, dim_y),
            false,
            None,
            0.85,
        );
        for x in [a.x, b.x] {
            self.line(
                "DIM",
                Pt::new(x - tick, dim_y - tick),
                Pt::new(x + tick, dim_y + tick),
                false,
                None,
                0.85,
            );
        }
        let approx_w = (label.chars().count() as f32) * text_h * 0.56;
        let tx = (a.x + b.x) * 0.5 - approx_w * 0.5;
        self.text("DIM", tx, dim_y + text_h * 0.35, text_h, label);
    }

    fn dim_v(&mut self, a: Pt, b: Pt, dim_x: f32, label: &str, text_h: f32) {
        let tick = (text_h * 0.45).max(0.9);
        self.line("DIM", a, Pt::new(dim_x, a.y), false, None, 0.70);
        self.line("DIM", b, Pt::new(dim_x, b.y), false, None, 0.70);
        self.line(
            "DIM",
            Pt::new(dim_x, a.y),
            Pt::new(dim_x, b.y),
            false,
            None,
            0.85,
        );
        for y in [a.y, b.y] {
            self.line(
                "DIM",
                Pt::new(dim_x - tick, y - tick),
                Pt::new(dim_x + tick, y + tick),
                false,
                None,
                0.85,
            );
        }
        self.text(
            "DIM",
            dim_x + text_h * 0.45,
            (a.y + b.y) * 0.5 - text_h * 0.4,
            text_h,
            label,
        );
    }

    fn scale_all(&mut self, factor: f32) {
        if (factor - 1.0).abs() < 1e-5 {
            return;
        }
        for ent in &mut self.entities {
            match &mut ent.geometry {
                Geometry::Line { x1, y1, x2, y2, .. } => {
                    *x1 *= factor;
                    *y1 *= factor;
                    *x2 *= factor;
                    *y2 *= factor;
                }
                Geometry::Circle { cx, cy, r } | Geometry::Arc { cx, cy, r, .. } => {
                    *cx *= factor;
                    *cy *= factor;
                    *r *= factor;
                }
                Geometry::Polyline { points, .. } => {
                    for p in points {
                        p.x *= factor;
                        p.y *= factor;
                    }
                }
                Geometry::Text { x, y, height, .. } => {
                    *x *= factor;
                    *y *= factor;
                    *height *= factor;
                }
            }
        }
    }
}

struct ExtractedActors<'a> {
    crane_id: &'a str,
    crane_label: &'a str,
    crane_pl: &'a Placement,
    crane_p: &'a CraneVesselParams,
    barge_opt: Option<(
        &'a str,
        &'a str,
        &'a Placement,
        &'a methorium::schema::CargoBargeParams,
    )>,
    jacket_id: &'a str,
    jacket_label: &'a str,
    jacket_p: &'a JacketParams,
    sling_opt: Option<(&'a str, &'a SlingParams)>,
}

fn extract_actors(proc: &Procedure) -> Result<ExtractedActors<'_>, String> {
    let (crane_id, crane_label, crane_pl, crane_p) = proc
        .actors
        .iter()
        .find_map(|(id, a)| match a {
            Actor::CraneVessel {
                label,
                placement,
                params,
                ..
            } => Some((id.as_str(), label.as_str(), placement, params)),
            _ => None,
        })
        .ok_or_else(|| "procedure has no vessel.crane-vessel actor".to_string())?;

    let barge_opt = proc.actors.iter().find_map(|(id, a)| match a {
        Actor::CargoBarge {
            label,
            placement,
            params,
            ..
        } => Some((id.as_str(), label.as_str(), placement, params)),
        _ => None,
    });

    let (jacket_id, jacket_label, jacket_p) = proc
        .actors
        .iter()
        .find_map(|(id, a)| match a {
            Actor::Jacket { label, params, .. } => Some((id.as_str(), label.as_str(), params)),
            _ => None,
        })
        .ok_or_else(|| "procedure has no structure.jacket actor".to_string())?;

    let sling_opt = proc.actors.iter().find_map(|(_, a)| match a {
        Actor::SlingSet { label, params, .. } => Some((label.as_str(), params)),
        _ => None,
    });

    Ok(ExtractedActors {
        crane_id,
        crane_label,
        crane_pl,
        crane_p,
        barge_opt,
        jacket_id,
        jacket_label,
        jacket_p,
        sling_opt,
    })
}

fn build_sheet(
    loaded: &LoadedProcedure,
    step: &TimedStep,
    state: &SceneState<'_>,
    sheet: SheetKind,
    space: CoordSpace,
    fixed_scale: Option<f32>,
) -> Result<CompiledSheet, String> {
    let proc = &loaded.procedure;
    let side = &loaded.sidecar;
    let actors = extract_actors(proc)?;
    let crane_st = state
        .cranes
        .get(actors.crane_id)
        .ok_or_else(|| "missing crane state".to_string())?;
    let load_st = state
        .loads
        .get(actors.jacket_id)
        .ok_or_else(|| "missing load state".to_string())?;

    // Compute exact kinematics & engineering metrics
    let r_work = actors.crane_p.crane.working_radius;
    let piv_local = side.boom_pivot_local_m.unwrap_or([
        5.0,
        actors.crane_p.freeboard + actors.crane_p.crane.pedestal_height + 6.0,
        0.0,
    ]);
    let tip_y = actors.crane_p.crane.boom_tip_elevation;
    let boom_dx = r_work - piv_local[0];
    let boom_dy = tip_y - piv_local[1];
    let boom_len = boom_dx.hypot(boom_dy);
    let boom_ang_deg = boom_dy.atan2(boom_dx).to_degrees();
    let two_block_limit = tip_y - methorium::compile::TWO_BLOCK_GAP;
    let two_block_margin = two_block_limit - crane_st.hook_elevation;

    let (sling_len, rig_mass, rig_drop, sling_ang_deg) = if let Some((_, sp)) = actors.sling_opt {
        let d_lp = if let Some(custom_lps) = &side.custom_lift_points_m {
            custom_lps
                .iter()
                .map(|p| p[0].hypot(p[2]))
                .fold(0.0_f64, f64::max)
        } else {
            lift_point_offset(actors.jacket_p)
        };
        let drop = if let Some(custom_lps) = &side.custom_lift_points_m {
            let _ = custom_lps;
            if sp.sling_length > d_lp {
                (sp.sling_length * sp.sling_length - d_lp * d_lp).sqrt()
            } else {
                0.0
            }
        } else {
            let dr = rigging_drop(sp, actors.jacket_p);
            if dr.is_nan() { 0.0 } else { dr }
        };
        let cos_a = (d_lp / sp.sling_length.max(0.001)).clamp(0.0, 1.0);
        (sp.sling_length, sp.mass, drop, cos_a.acos().to_degrees())
    } else {
        (0.0, 0.0, 0.0, 90.0)
    };

    let daf = side.daf.unwrap_or(1.10);
    let load_mass = actors.jacket_p.mass;
    let static_hook = load_mass + rig_mass;
    let dyn_hook = static_hook * daf;
    let swl = actors.crane_p.crane.swl;
    let swl_util_pct = (dyn_hook / swl.max(1e-6)) * 100.0;
    let sin_a = sling_ang_deg.to_radians().sin().max(0.1);
    let per_leg_tension = (load_mass * daf) / (4.0 * sin_a);

    let findings_status = summarize_findings(&loaded.compiled.findings, &step.id);

    let mut canvas = SheetCanvas::new();
    draw_a3_frame(&mut canvas);

    let primary_scale = match sheet {
        SheetKind::Elevation => {
            let vp = draw_elevation_view(
                &mut canvas,
                (15.0, 10.0, 295.0, 287.0),
                loaded,
                &actors,
                step,
                state,
                piv_local,
                fixed_scale,
            );
            vp.scale_denom
        }
        SheetKind::DeckPlan => {
            let vp = draw_deck_plan_view(
                &mut canvas,
                (15.0, 10.0, 295.0, 287.0),
                loaded,
                &actors,
                step,
                state,
                fixed_scale,
            );
            vp.scale_denom
        }
        SheetKind::Combined => {
            // Horizontal viewport divider between Elevation (top) and Deck/Slew Plan (bottom)
            canvas.line(
                "BORDER",
                Pt::new(15.0, 115.0),
                Pt::new(295.0, 115.0),
                false,
                None,
                0.95,
            );
            let vp_elev = draw_elevation_view(
                &mut canvas,
                (15.0, 115.0, 295.0, 287.0),
                loaded,
                &actors,
                step,
                state,
                piv_local,
                fixed_scale,
            );
            let _vp_plan = draw_deck_plan_view(
                &mut canvas,
                (15.0, 10.0, 295.0, 115.0),
                loaded,
                &actors,
                step,
                state,
                fixed_scale,
            );
            vp_elev.scale_denom
        }
    };

    let metrics = LiftMetrics {
        step_id: step.id.clone(),
        step_number: step.index + 1,
        step_title: step.title.clone(),
        action: step.action.clone(),
        scale_denom: primary_scale,
        working_radius_m: r_work,
        slew_deg: crane_st.slew,
        boom_length_m: boom_len,
        boom_angle_deg: boom_ang_deg,
        boom_tip_elev_m: tip_y,
        hook_elev_m: crane_st.hook_elevation,
        two_block_margin_m: two_block_margin,
        load_base_elev_m: load_st.base.y,
        sling_length_m: sling_len,
        rigging_drop_m: rig_drop,
        sling_angle_deg: sling_ang_deg,
        load_mass_t: load_mass,
        rigging_mass_t: rig_mass,
        daf,
        static_hook_load_t: static_hook,
        dynamic_hook_load_t: dyn_hook,
        crane_swl_t: swl,
        swl_utilisation_pct: swl_util_pct,
        per_leg_tension_t: per_leg_tension,
        active_hook_load_t: crane_st.hook_load,
        findings_status,
    };

    draw_engineering_sidebar(&mut canvas, loaded, &actors, sheet, &metrics);

    let write_options = match space {
        CoordSpace::SheetMm => DxfWriteOptions {
            ltscale: 1.0,
            lim_min: Pt::new(0.0, 0.0),
            lim_max: Pt::new(420.0, 297.0),
        },
        CoordSpace::ModelMm => {
            canvas.scale_all(primary_scale);
            DxfWriteOptions {
                ltscale: primary_scale,
                lim_min: Pt::new(0.0, 0.0),
                lim_max: Pt::new(420.0 * primary_scale, 297.0 * primary_scale),
            }
        }
    };

    let suggested_filename = format!("{}-{}-{}.dxf", proc.id, step.id, sheet.slug());
    let title = format!(
        "{} — Step {} ({})",
        proc.id,
        step.id.to_ascii_uppercase(),
        sheet.title_label()
    );

    Ok(CompiledSheet {
        title,
        suggested_filename,
        entities: canvas.entities,
        write_options,
        metrics,
    })
}

fn summarize_findings(findings: &[Finding], step_id: &str) -> String {
    let mut errs = 0_usize;
    let mut warns = 0_usize;
    for f in findings {
        if f.step_id.as_deref() == Some(step_id) || f.step_id.is_none() {
            match f.severity {
                Severity::Error => errs += 1,
                Severity::Warning => warns += 1,
                Severity::Info => {}
            }
        }
    }
    if errs > 0 {
        format!("BLOCKED ({errs} ERR, {warns} WARN)")
    } else if warns > 0 {
        format!("REVIEW ({warns} WARN)")
    } else {
        "PASS (0 ERR)".to_string()
    }
}

fn draw_a3_frame(c: &mut SheetCanvas) {
    // Outer A3 trim (420 x 297 mm) on DEFPOINTS
    c.rect("DEFPOINTS", 0.0, 0.0, 420.0, 297.0, false, 0.60);
    // Inner filing border (15 mm left margin, 10 mm top/right/bottom)
    c.rect("BORDER", 15.0, 10.0, 395.0, 277.0, false, 1.35);
    // Outer double border ring (2 mm outside inner border)
    c.rect("BORDER", 13.0, 8.0, 399.0, 281.0, false, 0.75);
    // Main viewport vs sidebar vertical divider at x = 295
    c.line(
        "BORDER",
        Pt::new(295.0, 10.0),
        Pt::new(295.0, 287.0),
        false,
        None,
        1.15,
    );

    // Horizontal alphanumeric grid zones 1..8
    for idx in 0..8 {
        let x0 = 15.0 + (idx as f32) * (395.0 / 8.0);
        if idx > 0 {
            c.line(
                "BORDER",
                Pt::new(x0, 287.0),
                Pt::new(x0, 289.0),
                false,
                None,
                0.65,
            );
            c.line(
                "BORDER",
                Pt::new(x0, 8.0),
                Pt::new(x0, 10.0),
                false,
                None,
                0.65,
            );
        }
        let label = format!("{}", idx + 1);
        c.text("BORDER", x0 + 23.0, 289.8, 2.0, &label);
        c.text("BORDER", x0 + 23.0, 5.2, 2.0, &label);
    }

    // Vertical grid zones A..F (top to bottom)
    let rows = ["A", "B", "C", "D", "E", "F"];
    for (idx, r) in rows.iter().enumerate() {
        let y_top = 287.0 - (idx as f32) * (277.0 / 6.0);
        if idx > 0 {
            c.line(
                "BORDER",
                Pt::new(13.0, y_top),
                Pt::new(15.0, y_top),
                false,
                None,
                0.65,
            );
            c.line(
                "BORDER",
                Pt::new(410.0, y_top),
                Pt::new(412.0, y_top),
                false,
                None,
                0.65,
            );
        }
        c.text("BORDER", 9.6, y_top - 24.0, 2.0, *r);
        c.text("BORDER", 413.2, y_top - 24.0, 2.0, *r);
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_elevation_view(
    c: &mut SheetCanvas,
    rect_mm: (f32, f32, f32, f32),
    loaded: &LoadedProcedure,
    actors: &ExtractedActors<'_>,
    step: &TimedStep,
    state: &SceneState<'_>,
    piv_local: [f64; 3],
    fixed_scale: Option<f32>,
) -> Viewport {
    let proc = &loaded.procedure;
    let side = &loaded.sidecar;
    let crane_st = &state.cranes[actors.crane_id];
    let load_st = &state.loads[actors.jacket_id];
    let sc = slew_centre(actors.crane_pl, actors.crane_p);
    let slew_dir = plan_direction(crane_st.slew);

    let project_u =
        |wx: f64, wz: f64| -> f64 { (wx - sc.0) * slew_dir.0 + (wz - sc.1) * slew_dir.1 };

    let r_work = actors.crane_p.crane.working_radius;
    let depth = proc.site.water_depth;
    let tip_y = actors.crane_p.crane.boom_tip_elevation;

    // Project vessel hull span onto cutting plane
    let hlv_fwd = plan_direction(actors.crane_pl.heading);
    let hlv_port = plan_direction(actors.crane_pl.heading + 90.0);
    let mut hlv_u_min = f64::INFINITY;
    let mut hlv_u_max = f64::NEG_INFINITY;
    for sx in [-0.5, 0.5] {
        for sz in [-0.5, 0.5] {
            let wx = actors.crane_pl.x
                + hlv_fwd.0 * sx * actors.crane_p.loa
                + hlv_port.0 * sz * actors.crane_p.beam;
            let wz = actors.crane_pl.z
                + hlv_fwd.1 * sx * actors.crane_p.loa
                + hlv_port.1 * sz * actors.crane_p.beam;
            let u = project_u(wx, wz);
            hlv_u_min = hlv_u_min.min(u);
            hlv_u_max = hlv_u_max.max(u);
        }
    }
    // Clamp displayed hull extent behind pedestal so the crane + load fill the sheet cleanly
    let hull_left = hlv_u_min.max(-32.0);
    let hull_right = hlv_u_max.min(28.0);

    let load_u = project_u(load_st.base.x, load_st.base.z);
    let half_base = actors.jacket_p.base_bay[0].max(actors.jacket_p.base_bay[1]) * 0.5
        + actors.jacket_p.mudmat * 0.5;

    let mut u_min = hull_left.min(-24.0).min(load_u - half_base - 10.0);
    let mut u_max = (r_work + half_base + 14.0).max(load_u + half_base + 12.0);

    // Check if barge is near the lift zone (within 85 m of slew centre)
    let mut barge_u_span: Option<(f64, f64, f64)> = None;
    if let Some((bid, _, _, bp)) = actors.barge_opt
        && let Some(bst) = state.barges.get(bid)
    {
        let dist_plan = (bst.x - sc.0).hypot(bst.z - sc.1);
        if dist_plan <= 95.0 || load_st.support == "carrier" {
            let bfwd = plan_direction(bst.heading);
            let bport = plan_direction(bst.heading + 90.0);
            let mut bmin = f64::INFINITY;
            let mut bmax = f64::NEG_INFINITY;
            for sx in [-0.5, 0.5] {
                for sz in [-0.5, 0.5] {
                    let wx = bst.x + bfwd.0 * sx * bp.loa + bport.0 * sz * bp.beam;
                    let wz = bst.z + bfwd.1 * sx * bp.loa + bport.1 * sz * bp.beam;
                    let u = project_u(wx, wz);
                    bmin = bmin.min(u);
                    bmax = bmax.max(u);
                }
            }
            u_min = u_min.min(bmin - 6.0);
            u_max = u_max.max(bmax + 6.0);
            barge_u_span = Some((bmin, bmax, bp.freeboard));
        }
    }

    let v_min = (-depth - 8.0).min(load_st.base.y - 6.0);
    let v_max = (tip_y + 10.0).max(crane_st.hook_elevation + 8.0);

    let vp = Viewport::fit(
        rect_mm.0,
        rect_mm.1,
        rect_mm.2,
        rect_mm.3,
        (u_min, v_min),
        (u_max, v_max),
        fixed_scale,
    );

    // Viewport title banner
    c.text(
        "TITLE_BOM",
        rect_mm.0 + 4.0,
        rect_mm.3 - 6.0,
        3.2,
        format!(
            "01 / CUTTING-PLANE LIFT ELEVATION (SLEW {:.1}°) - SCALE 1:{:.0}",
            crane_st.slew, vp.scale_denom
        ),
    );

    // 1. Waterline (EL. 0.00 m) and Seabed (EL. -depth)
    let wl_l = vp.map(u_min, 0.0);
    let wl_r = vp.map(u_max, 0.0);
    c.line("WATER_SEABED", wl_l, wl_r, false, None, 1.0);
    c.text(
        "WATER_SEABED",
        wl_r.x - 32.0,
        wl_r.y + 1.4,
        2.2,
        "WL EL. +0.00m (MSL)",
    );

    let sb_l = vp.map(u_min, -depth);
    let sb_r = vp.map(u_max, -depth);
    c.line("WATER_SEABED", sb_l, sb_r, false, None, 1.2);
    c.hatch_rect(
        sb_l.x,
        (sb_l.y - 3.2).max(rect_mm.1 + 1.5),
        sb_r.x - sb_l.x,
        3.2,
        3.5,
    );
    c.text(
        "WATER_SEABED",
        sb_r.x - 42.0,
        sb_r.y + 1.4,
        2.2,
        format!(
            "SEABED EL. -{depth:.2}m ({})",
            proc.site.seabed.to_uppercase()
        ),
    );

    // Seabed target box (projected along slew plane if within viewport)
    let tgt_u = project_u(proc.site.target.x, proc.site.target.z);
    if tgt_u >= u_min && tgt_u <= u_max {
        let tol = step_tolerance(&proc.steps);
        let tb_l = vp.map(tgt_u - half_base - tol, -depth);
        let tb_r = vp.map(tgt_u + half_base + tol, -depth + 2.2);
        c.rect(
            "TARGET_BOX",
            tb_l.x,
            tb_l.y,
            (tb_r.x - tb_l.x).max(2.0),
            (tb_r.y - tb_l.y).max(1.8),
            true,
            0.95,
        );
    }

    // 2. Crane Slew Axis & Hook Plumbing Axis
    let ped_bot = vp.map(0.0, -actors.crane_p.depth + actors.crane_p.freeboard);
    let ped_top_axis = vp.map(0.0, tip_y + 4.0);
    c.line("AXES", ped_bot, ped_top_axis, true, None, 0.80);

    let hook_u = project_u(crane_st.hook.x, crane_st.hook.z);
    c.line(
        "AXES",
        vp.map(hook_u, -depth),
        vp.map(hook_u, tip_y + 3.0),
        true,
        None,
        0.75,
    );

    // 3. HLV Hull, Pedestal, Revolving Cab, Lattice Boom & A-Frame
    let hlv_keel = actors.crane_p.freeboard - actors.crane_p.depth;
    let h_bl = vp.map(hull_left, hlv_keel);
    let h_tr = vp.map(hull_right, actors.crane_p.freeboard);
    c.rect(
        "VESSEL_HLV",
        h_bl.x,
        h_bl.y,
        h_tr.x - h_bl.x,
        h_tr.y - h_bl.y,
        false,
        1.35,
    );
    c.text(
        "VESSEL_HLV",
        h_bl.x + 2.0,
        h_tr.y - 3.6,
        2.3,
        actors.crane_label.to_uppercase(),
    );

    // Pedestal cylinder + revolving cab
    let ped_top_y = actors.crane_p.freeboard + actors.crane_p.crane.pedestal_height;
    let p_bl = vp.map(-6.0, actors.crane_p.freeboard);
    let p_tr = vp.map(6.0, ped_top_y);
    c.rect(
        "VESSEL_HLV",
        p_bl.x,
        p_bl.y,
        p_tr.x - p_bl.x,
        p_tr.y - p_bl.y,
        false,
        1.25,
    );
    let cab_bl = vp.map(-11.0, ped_top_y);
    let cab_tr = vp.map(5.0, ped_top_y + 10.0);
    c.rect(
        "VESSEL_HLV",
        cab_bl.x,
        cab_bl.y,
        cab_tr.x - cab_bl.x,
        cab_tr.y - cab_bl.y,
        false,
        1.15,
    );

    // Boom pivot, upper/lower lattice chords & web lacing, A-frame + backstay
    let piv_pt = vp.map(piv_local[0], piv_local[1]);
    let tip_pt = vp.map(r_work, tip_y);
    c.circle("VESSEL_HLV", piv_pt, 1.1, None, 1.1);
    c.circle("VESSEL_HLV", tip_pt, 1.0, None, 1.1);
    let boom_deg = (tip_y - piv_local[1])
        .atan2(r_work - piv_local[0])
        .to_degrees() as f32;
    c.line(
        "DIM",
        piv_pt,
        Pt::new(piv_pt.x + 8.0, piv_pt.y),
        true,
        None,
        0.65,
    );
    c.arc("DIM", piv_pt, 6.5, 0.0, boom_deg.max(5.0), 0.75);

    let boom_vec = Pt::new(tip_pt.x - piv_pt.x, tip_pt.y - piv_pt.y);
    let b_len_px = (boom_vec.x.hypot(boom_vec.y)).max(1.0);
    let nx = -boom_vec.y / b_len_px;
    let ny = boom_vec.x / b_len_px;
    let chord_off_root = vp.len_mm(1.8).max(1.0);
    let chord_off_tip = vp.len_mm(0.8).max(0.5);

    let root_up = Pt::new(
        piv_pt.x + nx * chord_off_root,
        piv_pt.y + ny * chord_off_root,
    );
    let root_lo = Pt::new(
        piv_pt.x - nx * chord_off_root,
        piv_pt.y - ny * chord_off_root,
    );
    let tip_up = Pt::new(tip_pt.x + nx * chord_off_tip, tip_pt.y + ny * chord_off_tip);
    let tip_lo = Pt::new(tip_pt.x - nx * chord_off_tip, tip_pt.y - ny * chord_off_tip);
    c.line("VESSEL_HLV", root_up, tip_up, false, None, 1.35);
    c.line("VESSEL_HLV", root_lo, tip_lo, false, None, 1.35);
    let bays = 10_usize;
    for k in 0..bays {
        let t0 = k as f32 / bays as f32;
        let t1 = (k + 1) as f32 / bays as f32;
        let a = if k % 2 == 0 {
            root_lo.lerp(tip_lo, t0)
        } else {
            root_up.lerp(tip_up, t0)
        };
        let b = if k % 2 == 0 {
            root_up.lerp(tip_up, t1)
        } else {
            root_lo.lerp(tip_lo, t1)
        };
        c.line("VESSEL_HLV", a, b, false, None, 0.70);
    }

    let aframe_top = vp.map(-6.0, ped_top_y + 22.0);
    c.line(
        "VESSEL_HLV",
        vp.map(-8.0, ped_top_y + 10.0),
        aframe_top,
        false,
        None,
        1.1,
    );
    c.line("RIGGING", aframe_top, tip_pt, false, None, 0.85);

    // Two-block limit line
    let tb_y = tip_y - methorium::compile::TWO_BLOCK_GAP;
    c.line(
        "TARGET_BOX",
        vp.map(hook_u - 8.0, tb_y),
        vp.map(hook_u + 8.0, tb_y),
        true,
        Some("PHANTOM"),
        0.85,
    );
    c.text(
        "DIM",
        vp.map(hook_u + 8.5, tb_y).x,
        vp.map(hook_u + 8.5, tb_y).y - 0.8,
        1.9,
        format!("2-BLOCK LIMIT EL. +{tb_y:.1}m"),
    );

    // 4. Cargo Barge (if alongside / in frame)
    if let Some((bmin, bmax, b_freeboard)) = barge_u_span {
        let b_bl = vp.map(bmin, -3.0);
        let b_tr = vp.map(bmax, b_freeboard);
        c.rect(
            "VESSEL_BARGE",
            b_bl.x,
            b_bl.y,
            b_tr.x - b_bl.x,
            b_tr.y - b_bl.y,
            false,
            1.25,
        );
        c.text(
            "VESSEL_BARGE",
            b_bl.x + 2.0,
            b_tr.y - 3.2,
            2.1,
            "CARGO BARGE",
        );
        // Grillage & sea-fastening sills on barge deck
        let g_h = side
            .grillage
            .as_ref()
            .and_then(|g| g.beam_height_m)
            .unwrap_or(0.9);
        let g_center = if load_st.support == "carrier" {
            load_u
        } else {
            (bmin + bmax) * 0.5
        };
        for sign in [-1.0, 1.0] {
            let gu = g_center + sign * actors.jacket_p.base_bay[0] * 0.5;
            let g_bl = vp.map(gu - 0.9, b_freeboard);
            let g_tr = vp.map(gu + 0.9, b_freeboard + g_h);
            c.rect(
                "GRILLAGE_SF",
                g_bl.x,
                g_bl.y,
                (g_tr.x - g_bl.x).max(1.2),
                (g_tr.y - g_bl.y).max(0.8),
                false,
                1.0,
            );
        }
    }

    // 5. Hoist Wire, Hook Block & 4-Leg Sling Set
    let hook_pt = vp.map(hook_u, crane_st.hook_elevation);
    c.line("RIGGING", tip_pt, hook_pt, false, None, 1.15);
    c.rect(
        "RIGGING",
        hook_pt.x - 1.2,
        hook_pt.y - 1.6,
        2.4,
        3.2,
        false,
        1.2,
    );

    if let Some((_, r_st)) = state.rigging.iter().next() {
        if let Some(spreader_m) = side.spreader_bar_m {
            let sp_y = crane_st.hook_elevation - (crane_st.hook_elevation - r_st.ends[0].y) * 0.45;
            let sp_l = vp.map(hook_u - spreader_m * 0.5, sp_y);
            let sp_r = vp.map(hook_u + spreader_m * 0.5, sp_y);
            c.line("RIGGING", hook_pt, sp_l, false, None, 1.05);
            c.line("RIGGING", hook_pt, sp_r, false, None, 1.05);
            c.line("RIGGING", sp_l, sp_r, false, None, 1.45);
            for end in &r_st.ends {
                let ep = vp.map(project_u(end.x, end.z), end.y);
                let anchor = if ep.x <= hook_pt.x { sp_l } else { sp_r };
                c.line("RIGGING", anchor, ep, false, None, 1.05);
            }
        } else {
            for end in &r_st.ends {
                let ep = vp.map(project_u(end.x, end.z), end.y);
                c.line("RIGGING", hook_pt, ep, false, None, 1.05);
            }
        }
    }

    // 6. Load Structure (Custom Sidecar Profile OR Battered 4-Leg Jacket) + CoG Envelope
    let base_y = load_st.base.y;
    let h_j = actors.jacket_p.height;
    if let Some(profile) = &side.custom_elevation_profile {
        let pts: Vec<Pt> = profile
            .iter()
            .map(|p| vp.map(load_u + p[0], base_y + p[1]))
            .collect();
        c.polyline("LOAD_STRUCT", pts, true, false, None, 1.50);
    } else {
        let hb = actors.jacket_p.base_bay[0] * 0.5;
        let ht = actors.jacket_p.top_bay[0] * 0.5;
        let levels = actors.jacket_p.levels.max(2) as usize;
        let leg_l0 = vp.map(load_u - hb, base_y);
        let leg_l1 = vp.map(load_u - ht, base_y + h_j);
        let leg_r0 = vp.map(load_u + hb, base_y);
        let leg_r1 = vp.map(load_u + ht, base_y + h_j);
        c.line("LOAD_STRUCT", leg_l0, leg_l1, false, None, 1.55);
        c.line("LOAD_STRUCT", leg_r0, leg_r1, false, None, 1.55);

        for k in 0..levels {
            let frac = k as f64 / (levels - 1) as f64;
            let yk = base_y + h_j * frac;
            let hk = hb * (1.0 - frac) + ht * frac;
            let pl = vp.map(load_u - hk, yk);
            let pr = vp.map(load_u + hk, yk);
            c.line("LOAD_STRUCT", pl, pr, false, None, 1.15);
            if k + 1 < levels {
                let frac2 = (k + 1) as f64 / (levels - 1) as f64;
                let yk2 = base_y + h_j * frac2;
                let hk2 = hb * (1.0 - frac2) + ht * frac2;
                let pl2 = vp.map(load_u - hk2, yk2);
                let pr2 = vp.map(load_u + hk2, yk2);
                c.line("LOAD_STRUCT", pl, pr2, false, None, 0.85);
                c.line("LOAD_STRUCT", pr, pl2, false, None, 0.85);
            }
        }
        // Mudmats at base corners
        let mm = actors.jacket_p.mudmat;
        for sign in [-1.0, 1.0] {
            let m_bl = vp.map(load_u + sign * hb - mm * 0.5, base_y);
            let m_tr = vp.map(load_u + sign * hb + mm * 0.5, base_y + 0.9);
            let mw = (m_tr.x - m_bl.x).max(1.5);
            let mh = (m_tr.y - m_bl.y).max(0.8);
            c.rect("LOAD_STRUCT", m_bl.x, m_bl.y, mw, mh, false, 1.2);
            c.hatch_rect(m_bl.x, m_bl.y, mw, mh, 1.4);
        }
    }

    // CoG Quartered Symbol + CoG Shift Envelope
    let default_cog_y = h_j * (actors.jacket_p.base_bay[0] + 2.0 * actors.jacket_p.top_bay[0])
        / (3.0 * (actors.jacket_p.base_bay[0] + actors.jacket_p.top_bay[0]));
    let cog_off = side.cog_offset_m.unwrap_or([0.0, default_cog_y, 0.0]);
    let cog_env = side.cog_envelope_m.unwrap_or([0.75, 0.75, 0.75]);
    let cog_pt = vp.map(load_u + cog_off[0], base_y + cog_off[1]);
    c.cog_symbol(cog_pt, 2.1);
    let env_bl = vp.map(
        load_u + cog_off[0] - cog_env[0],
        base_y + cog_off[1] - cog_env[1],
    );
    let env_tr = vp.map(
        load_u + cog_off[0] + cog_env[0],
        base_y + cog_off[1] + cog_env[1],
    );
    c.rect(
        "TARGET_BOX",
        env_bl.x,
        env_bl.y,
        (env_tr.x - env_bl.x).max(2.6),
        (env_tr.y - env_bl.y).max(2.6),
        true,
        0.85,
    );
    c.text(
        "DIM",
        cog_pt.x + 3.2,
        cog_pt.y - 0.8,
        2.0,
        format!("CoG (+{:.1}m)", cog_off[1]),
    );

    // 7. Key Engineering Dimensions (Radius R, Hook Elev, Load Base Elev / Clearance, Sling Angle)
    let dim_top_y = (tip_pt.y + 7.5).min(rect_mm.3 - 10.0);
    c.dim_h(
        vp.map(0.0, tip_y),
        tip_pt,
        dim_top_y,
        &format!("R = {r_work:.2} m"),
        2.2,
    );

    let dim_right_x = (vp.map(hook_u + half_base, base_y).x + 11.0).min(rect_mm.2 - 22.0);
    c.dim_v(
        vp.map(hook_u, 0.0),
        hook_pt,
        dim_right_x,
        &format!("HOOK EL. {:+.2}m", crane_st.hook_elevation),
        2.1,
    );

    // Load base clearance dimension (to barge deck during hoist/attach, else to seabed/WL)
    if let Some((_, _, b_fb)) = barge_u_span
        && base_y >= b_fb - 0.1
    {
        let clr = base_y - b_fb;
        if clr > 0.15 {
            c.dim_v(
                vp.map(load_u - half_base, b_fb),
                vp.map(load_u - half_base, base_y),
                (vp.map(load_u - half_base, base_y).x - 10.0).max(rect_mm.0 + 6.0),
                &format!("CLR {clr:.2}m"),
                2.0,
            );
        }
    } else if (base_y - (-depth)).abs() > 0.25 {
        c.dim_v(
            vp.map(load_u, -depth),
            vp.map(load_u, base_y),
            dim_right_x,
            &format!("SEABED CLR {:.2}m", base_y + depth),
            2.0,
        );
    }

    let _ = step;
    vp
}

fn step_tolerance(steps: &[methorium::schema::Step]) -> f64 {
    steps
        .iter()
        .find_map(|s| match &s.action {
            methorium::schema::Action::SetDown { tolerance, .. } => Some(*tolerance),
            _ => None,
        })
        .unwrap_or(0.5)
}

#[allow(clippy::too_many_arguments)]
fn draw_deck_plan_view(
    c: &mut SheetCanvas,
    rect_mm: (f32, f32, f32, f32),
    loaded: &LoadedProcedure,
    actors: &ExtractedActors<'_>,
    step: &TimedStep,
    state: &SceneState<'_>,
    fixed_scale: Option<f32>,
) -> Viewport {
    let proc = &loaded.procedure;
    let side = &loaded.sidecar;
    let crane_st = &state.cranes[actors.crane_id];
    let load_st = &state.loads[actors.jacket_id];
    let sc = slew_centre(actors.crane_pl, actors.crane_p);
    let r_work = actors.crane_p.crane.working_radius;

    // Plan coordinate convention: World X -> right (+X East), World -Z -> up (+North)
    let to_plan = |wx: f64, wz: f64| -> (f64, f64) { (wx, -wz) };

    let mut x_min = (sc.0 - r_work - 12.0).min(load_st.base.x - 20.0);
    let mut x_max = (sc.0 + r_work + 12.0).max(load_st.base.x + 20.0);
    let mut y_min = (-sc.1 - r_work - 12.0).min(-load_st.base.z - 20.0);
    let mut y_max = (-sc.1 + r_work + 12.0).max(-load_st.base.z + 20.0);

    // Include HLV hull & Barge hull in bounds
    x_min = x_min.min(actors.crane_pl.x - actors.crane_p.loa * 0.55);
    x_max = x_max.max(actors.crane_pl.x + actors.crane_p.loa * 0.55);
    y_min = y_min.min(-actors.crane_pl.z - actors.crane_p.beam * 0.65);
    y_max = y_max.max(-actors.crane_pl.z + actors.crane_p.beam * 0.65);

    if let Some((bid, _, _, bp)) = actors.barge_opt
        && let Some(bst) = state.barges.get(bid)
    {
        let dist = (bst.x - sc.0).hypot(bst.z - sc.1);
        if dist <= 130.0 || step.action == "sail" || load_st.support == "carrier" {
            x_min = x_min.min(bst.x - bp.loa * 0.58);
            x_max = x_max.max(bst.x + bp.loa * 0.58);
            y_min = y_min.min(-bst.z - bp.beam * 0.65);
            y_max = y_max.max(-bst.z + bp.beam * 0.65);
        }
    }

    // Also include seabed target box
    let (tx_p, ty_p) = to_plan(proc.site.target.x, proc.site.target.z);
    x_min = x_min.min(tx_p - 18.0);
    x_max = x_max.max(tx_p + 18.0);
    y_min = y_min.min(ty_p - 18.0);
    y_max = y_max.max(ty_p + 18.0);

    let vp = Viewport::fit(
        rect_mm.0,
        rect_mm.1,
        rect_mm.2,
        rect_mm.3,
        (x_min, y_min),
        (x_max, y_max),
        fixed_scale,
    );

    c.text(
        "TITLE_BOM",
        rect_mm.0 + 4.0,
        rect_mm.3 - 6.0,
        3.0,
        format!(
            "02 / BARGE DECK, GRILLAGE & SLEW PLAN - SCALE 1:{:.0}",
            vp.scale_denom
        ),
    );

    // 1. HLV Hull Outline, Centerline & Crane Pedestal + Working-Radius Circle
    draw_oriented_box(
        c,
        &vp,
        "VESSEL_HLV",
        (actors.crane_pl.x, actors.crane_pl.z),
        actors.crane_pl.heading,
        actors.crane_p.loa,
        actors.crane_p.beam,
        false,
        1.30,
    );
    let hlv_c = vp.map(actors.crane_pl.x, -actors.crane_pl.z);
    c.text(
        "VESSEL_HLV",
        hlv_c.x + 4.0,
        hlv_c.y - 2.0,
        2.3,
        format!(
            "{} ({:.0}x{:.0}m)",
            actors.crane_label.to_uppercase(),
            actors.crane_p.loa,
            actors.crane_p.beam
        ),
    );

    let sc_pt = vp.map(sc.0, -sc.1);
    c.circle("VESSEL_HLV", sc_pt, vp.len_mm(6.5).max(1.4), None, 1.2);
    c.circle("AXES", sc_pt, vp.len_mm(r_work), Some("CENTER"), 0.75);
    let hook_pt = vp.map(crane_st.hook.x, -crane_st.hook.z);
    c.line("VESSEL_HLV", sc_pt, hook_pt, false, None, 1.35);

    // 2. Cargo Barge Deck, Frame Grid, Grillage & Sea-Fastening Stoppers
    if let Some((bid, blabel, _, bp)) = actors.barge_opt
        && let Some(bst) = state.barges.get(bid)
    {
        let dist = (bst.x - sc.0).hypot(bst.z - sc.1);
        if dist <= 130.0 || step.action == "sail" || load_st.support == "carrier" {
            draw_oriented_box(
                c,
                &vp,
                "VESSEL_BARGE",
                (bst.x, bst.z),
                bst.heading,
                bp.loa,
                bp.beam,
                false,
                1.30,
            );
            let fwd = plan_direction(bst.heading);
            let port = plan_direction(bst.heading + 90.0);
            // Barge CL and Midship axes
            let stern = vp.map(
                bst.x - fwd.0 * bp.loa * 0.54,
                -(bst.z - fwd.1 * bp.loa * 0.54),
            );
            let bow = vp.map(
                bst.x + fwd.0 * bp.loa * 0.54,
                -(bst.z + fwd.1 * bp.loa * 0.54),
            );
            c.line("AXES", stern, bow, true, None, 0.75);

            // Transverse frame grid ticks
            let spacing = side
                .grillage
                .as_ref()
                .and_then(|g| g.frame_spacing_m)
                .unwrap_or(10.0);
            let mut fx = -bp.loa * 0.5 + spacing;
            while fx < bp.loa * 0.5 - 0.5 {
                let p_stbd = vp.map(
                    bst.x + fwd.0 * fx - port.0 * bp.beam * 0.5,
                    -(bst.z + fwd.1 * fx - port.1 * bp.beam * 0.5),
                );
                let p_port = vp.map(
                    bst.x + fwd.0 * fx + port.0 * bp.beam * 0.5,
                    -(bst.z + fwd.1 * fx + port.1 * bp.beam * 0.5),
                );
                c.line("HATCH", p_stbd, p_port, false, None, 0.45);
                fx += spacing;
            }

            // Grillage beams & 8 sea-fastening stoppers on barge deck
            draw_barge_grillage(c, &vp, (bst.x, bst.z), bst.heading, actors.jacket_p, side);

            let bc_pt = vp.map(bst.x, -bst.z);
            c.text(
                "VESSEL_BARGE",
                bc_pt.x - bp.loa as f32 * (500.0 / vp.scale_denom) + 2.0,
                bc_pt.y + bp.beam as f32 * (500.0 / vp.scale_denom) + 1.2,
                2.1,
                format!(
                    "{} ({:.0}x{:.0}m) - GRILLAGE & SEA-FASTENING",
                    blabel.to_uppercase(),
                    bp.loa,
                    bp.beam
                ),
            );
        }
    }

    // 3. Seabed Set-Down Target Box
    let tol = step_tolerance(&proc.steps);
    let tb_w = actors.jacket_p.base_bay[0] + actors.jacket_p.mudmat + 2.0 * tol;
    let tb_d = actors.jacket_p.base_bay[1] + actors.jacket_p.mudmat + 2.0 * tol;
    draw_oriented_box(
        c,
        &vp,
        "TARGET_BOX",
        (proc.site.target.x, proc.site.target.z),
        proc.site.target.heading,
        tb_w,
        tb_d,
        true,
        0.95,
    );
    let tgt_pt = vp.map(proc.site.target.x, -proc.site.target.z);
    c.text(
        "TARGET_BOX",
        tgt_pt.x - 10.0,
        tgt_pt.y - vp.len_mm(tb_d * 0.5) - 3.2,
        2.0,
        format!("TARGET BOX (±{tol:.2}m)"),
    );

    // 4. Load Plan Footprint, Slings & CoG Envelope
    if let Some(custom_plan) = &side.custom_plan_profile {
        let lfwd = plan_direction(load_st.yaw);
        let lport = plan_direction(load_st.yaw + 90.0);
        let pts: Vec<Pt> = custom_plan
            .iter()
            .map(|uv| {
                let wx = load_st.base.x + lfwd.0 * uv[0] + lport.0 * uv[1];
                let wz = load_st.base.z + lfwd.1 * uv[0] + lport.1 * uv[1];
                vp.map(wx, -wz)
            })
            .collect();
        c.polyline("LOAD_STRUCT", pts, true, false, None, 1.45);
    } else {
        draw_oriented_box(
            c,
            &vp,
            "LOAD_STRUCT",
            (load_st.base.x, load_st.base.z),
            load_st.yaw,
            actors.jacket_p.base_bay[0],
            actors.jacket_p.base_bay[1],
            false,
            1.45,
        );
        draw_oriented_box(
            c,
            &vp,
            "LOAD_STRUCT",
            (load_st.base.x, load_st.base.z),
            load_st.yaw,
            actors.jacket_p.top_bay[0],
            actors.jacket_p.top_bay[1],
            false,
            1.15,
        );
    }
    for lp in &load_st.lift_points {
        let p_lp = vp.map(lp.x, -lp.z);
        c.line("RIGGING", hook_pt, p_lp, false, None, 0.95);
    }
    let load_c = vp.map(load_st.base.x, -load_st.base.z);
    c.cog_symbol(load_c, 1.8);

    vp
}

#[allow(clippy::too_many_arguments)]
fn draw_oriented_box(
    c: &mut SheetCanvas,
    vp: &Viewport,
    layer: &str,
    center_xz: (f64, f64),
    heading_deg: f64,
    len_x: f64,
    wid_z: f64,
    dashed: bool,
    stroke: f32,
) {
    let fwd = plan_direction(heading_deg);
    let port = plan_direction(heading_deg + 90.0);
    let hx = len_x * 0.5;
    let hz = wid_z * 0.5;
    let corners = [(hx, hz), (-hx, hz), (-hx, -hz), (hx, -hz)];
    let pts: Vec<Pt> = corners
        .iter()
        .map(|&(u, v)| {
            let wx = center_xz.0 + fwd.0 * u + port.0 * v;
            let wz = center_xz.1 + fwd.1 * u + port.1 * v;
            vp.map(wx, -wz)
        })
        .collect();
    let ltype = if dashed { Some("PHANTOM") } else { None };
    c.polyline(layer, pts, true, dashed, ltype, stroke);
}

fn draw_barge_grillage(
    c: &mut SheetCanvas,
    vp: &Viewport,
    barge_xz: (f64, f64),
    heading_deg: f64,
    jacket: &JacketParams,
    side: &CadSidecar,
) {
    let fwd = plan_direction(heading_deg);
    let port = plan_direction(heading_deg + 90.0);
    let to_world = |u: f64, v: f64| -> (f64, f64) {
        (
            barge_xz.0 + fwd.0 * u + port.0 * v,
            barge_xz.1 + fwd.1 * u + port.1 * v,
        )
    };

    if let Some(g) = &side.grillage
        && (!g.beams.is_empty() || !g.stoppers.is_empty())
    {
        for b in &g.beams {
            let w0 = to_world(b.x1_m, b.z1_m);
            let w1 = to_world(b.x2_m, b.z2_m);
            c.line(
                "GRILLAGE_SF",
                vp.map(w0.0, -w0.1),
                vp.map(w1.0, -w1.1),
                false,
                None,
                1.1,
            );
        }
        for st in &g.stoppers {
            let wc = to_world(st.x_m, st.z_m);
            draw_oriented_box(
                c,
                vp,
                "GRILLAGE_SF",
                wc,
                heading_deg,
                st.length_m,
                st.width_m,
                false,
                1.0,
            );
        }
        return;
    }

    // Default parametric grillage skid beams + 8 corner sea-fastening stoppers
    let hx = jacket.base_bay[0] * 0.5;
    let hz = jacket.base_bay[1] * 0.5;
    let span_x = hx + jacket.mudmat * 0.85;
    for s in [-1.0, 1.0] {
        let a = to_world(-span_x, s * hz);
        let b = to_world(span_x, s * hz);
        c.line(
            "GRILLAGE_SF",
            vp.map(a.0, -a.1),
            vp.map(b.0, -b.1),
            false,
            None,
            1.15,
        );
    }
    // 8 shear/uplift stoppers around the 4 mudmat corners
    let off = jacket.mudmat * 0.5 + 0.7;
    for sx in [-1.0, 1.0] {
        for sz in [-1.0, 1.0] {
            let w1 = to_world(sx * (hx + off), sz * hz);
            let w2 = to_world(sx * hx, sz * (hz + off));
            draw_oriented_box(c, vp, "GRILLAGE_SF", w1, heading_deg, 1.2, 1.8, false, 0.95);
            draw_oriented_box(c, vp, "GRILLAGE_SF", w2, heading_deg, 1.8, 1.2, false, 0.95);
        }
    }
}

fn draw_engineering_sidebar(
    c: &mut SheetCanvas,
    loaded: &LoadedProcedure,
    actors: &ExtractedActors<'_>,
    sheet: SheetKind,
    m: &LiftMetrics,
) {
    let proc = &loaded.procedure;
    let side = &loaded.sidecar;

    // Sidebar section horizontal dividers (x = 295..410)
    for &y in &[222.0_f32, 172.0, 92.0, 56.0] {
        c.line(
            "BORDER",
            Pt::new(295.0, y),
            Pt::new(410.0, y),
            false,
            None,
            0.95,
        );
    }

    // 1. Lift & SWL Utilisation Callout Schedule (y = 222..287)
    c.text(
        "TITLE_BOM",
        298.0,
        282.0,
        2.6,
        format!(
            "STEP {:02} ({}) - LIFT & SWL CHECK",
            m.step_number,
            m.step_id.to_uppercase()
        ),
    );
    let rows_swl = [
        format!(
            "ACTION: {}  |  SLEW: {:.1}°",
            m.action.to_uppercase(),
            m.slew_deg
        ),
        format!(
            "RADIUS R: {:.2} m  |  BOOM: {:.1}m @ {:.1}°",
            m.working_radius_m, m.boom_length_m, m.boom_angle_deg
        ),
        format!(
            "HOOK EL: {:+.2} m  |  2-BLK CLR: {:.2} m",
            m.hook_elev_m, m.two_block_margin_m
        ),
        format!(
            "LOAD BASE EL: {:+.2} m  |  DROP: {:.2} m",
            m.load_base_elev_m, m.rigging_drop_m
        ),
        format!(
            "SLINGS: 4 x {:.2} m  |  ANGLE: {:.1}° HORIZ",
            m.sling_length_m, m.sling_angle_deg
        ),
        format!(
            "STATIC HOOK: {:.1} t  |  DAF {:.2}: {:.1} t",
            m.static_hook_load_t, m.daf, m.dynamic_hook_load_t
        ),
        format!(
            "CRANE SWL: {:.1} t  |  UTIL: {:.1}% (LEG {:.1}t)",
            m.crane_swl_t, m.swl_utilisation_pct, m.per_leg_tension_t
        ),
        format!("ENGINE CHECK: {}", m.findings_status),
    ];
    for (i, line) in rows_swl.iter().enumerate() {
        c.text("TITLE_BOM", 298.0, 275.2 - (i as f32) * 6.4, 2.05, line);
    }

    // 2. General Notes, Datum & Assumed-Values Legend (y = 172..222)
    c.text("TITLE_BOM", 298.0, 217.0, 2.5, "NOTES, DATUM & ASSUMPTIONS");
    let assumed_note = if loaded.compiled.timeline.assumed.is_empty() {
        "ASSUMED PARAMS: NONE (ALL VERIFIED)".to_string()
    } else {
        let joined = loaded.compiled.timeline.assumed.join(", ");
        let clipped: String = joined.chars().take(44).collect();
        format!("*ASSUMED: {clipped}")
    };
    let notes: [String; 6] = [
        "1. ELEVATIONS IN METRES RELATIVE TO MSL (EL. 0.00m).".into(),
        format!(
            "2. WATER DEPTH {:.1}m ({}); TARGET TOL ±{:.2}m.",
            proc.site.water_depth,
            proc.site.seabed.to_uppercase(),
            step_tolerance(&proc.steps)
        ),
        "3. ALL 4-LEG SLING ANGLES MEASURED TO HORIZONTAL.".into(),
        "4. CoG ENVELOPE & TARGET BOX SHOWN IN PHANTOM.".into(),
        assumed_note,
        if loaded.is_fictional {
            "6. FICTIONAL SAMPLE - ILLUSTRATIVE SEQUENCE ONLY.".into()
        } else {
            "6. LOCAL VALIDATION PILOT - UNTRACKED WORKSPACE.".into()
        },
    ];
    for (i, n) in notes.iter().enumerate() {
        c.text("TITLE_BOM", 298.0, 210.5 - (i as f32) * 6.0, 1.9, n);
    }

    // 3. Equipment & Rigging BOM Table (y = 92..172)
    c.text(
        "TITLE_BOM",
        298.0,
        167.0,
        2.5,
        "EQUIPMENT & RIGGING SCHEDULE (BOM)",
    );
    let bom_cols = [295.0_f32, 305.0, 349.0, 381.0, 398.0, 410.0];
    for &cx in &bom_cols[1..5] {
        c.line(
            "TITLE_BOM",
            Pt::new(cx, 92.0),
            Pt::new(cx, 164.0),
            false,
            None,
            0.65,
        );
    }
    let barge_row = if let Some((_, bl, _, bp)) = actors.barge_opt {
        (
            "02",
            bl.to_uppercase(),
            format!("{:.0}x{:.0}x{:.1}m", bp.loa, bp.beam, bp.freeboard),
            "-".to_string(),
            "1",
        )
    } else {
        ("02", "CARGO BARGE".into(), "N/A".into(), "-".into(), "0")
    };
    let sling_row = if let Some((sl, sp)) = actors.sling_opt {
        (
            "04",
            sl.to_uppercase(),
            format!("L={:.1}m", sp.sling_length),
            format!("{:.1}", sp.mass),
            "1 SET",
        )
    } else {
        ("04", "RIGGING SET".into(), "-".into(), "0.0".into(), "0")
    };

    let bom_rows = [
        (
            "NO",
            "DESCRIPTION".to_string(),
            "SPEC / DIM".to_string(),
            "MASS(t)".to_string(),
            "QTY",
        ),
        (
            "01",
            actors.crane_label.to_uppercase(),
            format!(
                "SWL {:.0}t@{:.0}m",
                actors.crane_p.crane.swl, actors.crane_p.crane.working_radius
            ),
            "-".into(),
            "1",
        ),
        barge_row,
        (
            "03",
            actors.jacket_label.to_uppercase(),
            format!(
                "{:.0}x{:.0}x{:.0}m",
                actors.jacket_p.base_bay[0], actors.jacket_p.base_bay[1], actors.jacket_p.height
            ),
            format!("{:.1}", actors.jacket_p.mass),
            "1",
        ),
        sling_row,
        (
            "05",
            "GRILLAGE & STOPPERS".into(),
            "DECK SEA-FAST".into(),
            "INCL".into(),
            "1 LOT",
        ),
    ];
    for (idx, (no, desc, spec, mass, qty)) in bom_rows.iter().enumerate() {
        let y_row = 158.0 - (idx as f32) * 10.5;
        c.line(
            "TITLE_BOM",
            Pt::new(295.0, y_row - 2.5),
            Pt::new(410.0, y_row - 2.5),
            false,
            None,
            0.65,
        );
        let d_clip: String = desc.chars().take(19).collect();
        let s_clip: String = spec.chars().take(14).collect();
        c.text("TITLE_BOM", 296.5, y_row, 1.9, *no);
        c.text("TITLE_BOM", 306.5, y_row, 1.9, d_clip);
        c.text("TITLE_BOM", 350.2, y_row, 1.85, s_clip);
        c.text("TITLE_BOM", 382.2, y_row, 1.9, mass);
        c.text("TITLE_BOM", 399.2, y_row, 1.85, *qty);
    }

    // 4. Revision Block (y = 56..92, AutoCAD bottom-up rows)
    let rev_cols = [295.0_f32, 305.0, 323.0, 377.0, 388.0, 399.0, 410.0];
    for &cx in &rev_cols[1..6] {
        c.line(
            "TITLE_BOM",
            Pt::new(cx, 56.0),
            Pt::new(cx, 92.0),
            false,
            None,
            0.60,
        );
    }
    c.line(
        "TITLE_BOM",
        Pt::new(295.0, 84.0),
        Pt::new(410.0, 84.0),
        false,
        None,
        0.65,
    );
    c.text("TITLE_BOM", 296.2, 86.2, 1.8, "REV");
    c.text("TITLE_BOM", 307.0, 86.2, 1.8, "DATE");
    c.text("TITLE_BOM", 325.0, 86.2, 1.8, "DESCRIPTION");
    c.text("TITLE_BOM", 379.0, 86.2, 1.8, "BY");
    c.text("TITLE_BOM", 389.5, 86.2, 1.8, "CHK");
    c.text("TITLE_BOM", 400.5, 86.2, 1.8, "APP");

    let rev_code = side.revision.as_deref().unwrap_or("0");
    let rev_date = side.date.as_deref().unwrap_or("2026-12-22");
    let default_revs = vec![RevisionRow {
        rev: rev_code.into(),
        date: rev_date.into(),
        description: "ISSUED FOR METHOD STATEMENT REVIEW".into(),
        by: "MTH".into(),
        chk: "ENG".into(),
        app: "PM".into(),
    }];
    let revs = if side.revisions.is_empty() {
        &default_revs
    } else {
        &side.revisions
    };
    for (i, r) in revs.iter().take(3).enumerate() {
        let ry = 59.0 + (i as f32) * 8.0;
        c.line(
            "TITLE_BOM",
            Pt::new(295.0, ry + 5.5),
            Pt::new(410.0, ry + 5.5),
            false,
            None,
            0.55,
        );
        let desc_clip: String = r.description.chars().take(24).collect();
        c.text("TITLE_BOM", 297.2, ry, 1.8, &r.rev);
        c.text("TITLE_BOM", 306.0, ry, 1.75, &r.date);
        c.text("TITLE_BOM", 324.2, ry, 1.75, desc_clip);
        c.text("TITLE_BOM", 378.8, ry, 1.8, &r.by);
        c.text("TITLE_BOM", 389.5, ry, 1.8, &r.chk);
        c.text("TITLE_BOM", 400.5, ry, 1.8, &r.app);
    }

    // 5. Title Block (y = 10..56)
    c.line(
        "TITLE_BOM",
        Pt::new(295.0, 43.0),
        Pt::new(410.0, 43.0),
        false,
        None,
        0.70,
    );
    c.line(
        "TITLE_BOM",
        Pt::new(295.0, 25.0),
        Pt::new(410.0, 25.0),
        false,
        None,
        0.70,
    );
    c.line(
        "TITLE_BOM",
        Pt::new(365.0, 10.0),
        Pt::new(365.0, 25.0),
        false,
        None,
        0.70,
    );
    c.line(
        "TITLE_BOM",
        Pt::new(392.0, 10.0),
        Pt::new(392.0, 25.0),
        false,
        None,
        0.70,
    );

    let proj_banner = if loaded.is_fictional {
        "METHORIUM // FICTIONAL SAMPLE PROCEDURE".to_string()
    } else {
        side.project_label
            .clone()
            .unwrap_or_else(|| "OFFSHORE INSTALLATION METHOD STATEMENT".into())
    };
    c.text("TITLE_BOM", 298.0, 49.5, 2.5, proj_banner);
    if let Some(client) = &side.client_label
        && !loaded.is_fictional
    {
        c.text("TITLE_BOM", 298.0, 44.8, 1.9, client);
    } else {
        c.text(
            "TITLE_BOM",
            298.0,
            44.8,
            1.9,
            format!("SITE: OFFSHORE ({:.0}m WATER DEPTH)", proc.site.water_depth),
        );
    }

    let p_title: String = proc.title.to_uppercase().chars().take(42).collect();
    let s_title: String = format!("{} - {}", sheet.title_label(), m.step_title.to_uppercase())
        .chars()
        .take(44)
        .collect();
    c.text("TITLE_BOM", 298.0, 36.8, 2.3, p_title);
    c.text("TITLE_BOM", 298.0, 31.2, 2.1, s_title);
    c.text(
        "TITLE_BOM",
        298.0,
        26.8,
        1.85,
        format!(
            "STEP {:02} ({})  |  UNITS: m / t",
            m.step_number,
            m.step_id.to_uppercase()
        ),
    );

    let dwg_no = side.drawing_no.clone().unwrap_or_else(|| {
        format!(
            "MTH-{}-{}-{}",
            proc.id.to_uppercase(),
            m.step_id.to_uppercase(),
            match sheet {
                SheetKind::Elevation => "ELV",
                SheetKind::DeckPlan => "PLN",
                SheetKind::Combined => "CMB",
            }
        )
    });
    let dwg_clip: String = dwg_no.chars().take(26).collect();
    c.text("TITLE_BOM", 298.0, 20.5, 1.7, "DRAWING NO.");
    c.text("TITLE_BOM", 298.0, 13.5, 2.3, dwg_clip);

    c.text("TITLE_BOM", 367.0, 20.5, 1.7, "SCALE (A3)");
    c.text(
        "TITLE_BOM",
        367.0,
        13.5,
        2.3,
        format!("1:{:.0}", m.scale_denom),
    );

    c.text("TITLE_BOM", 394.0, 20.5, 1.7, "REV");
    c.text("TITLE_BOM", 395.0, 13.5, 2.4, rev_code);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dxf_io::{format_dxf_string, parse_dxf_str};

    fn sample_seq_path() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("repo root")
            .join("samples")
            .join("jacket-lift.seq.json")
    }

    #[test]
    fn compiles_sample_jacket_lift_elevation_and_deck_plan() {
        let loaded = LoadedProcedure::load(&sample_seq_path(), None, false)
            .expect("load sample-jacket-lift");
        assert!(loaded.is_fictional);
        assert_eq!(loaded.step_ids().len(), 10);

        // Step s3: Lift off barge, hold 5 m clear for load check
        let s3_elev = loaded
            .compile_step_sheet("s3", SheetKind::Elevation, CoordSpace::SheetMm, None)
            .expect("compile s3 elevation");
        assert!((s3_elev.metrics.working_radius_m - 40.0).abs() < 1e-6);
        assert!((s3_elev.metrics.load_base_elev_m - 10.0).abs() < 1e-6);
        // topBay = [12, 12] -> half-diagonal = 8.48528137 m; L = 24 m -> drop = sqrt(504) = 22.449944 m
        assert!((s3_elev.metrics.rigging_drop_m - 504.0_f64.sqrt()).abs() < 1e-4);
        let expected_ang = (8.48528137423857_f64 / 24.0).acos().to_degrees();
        assert!((s3_elev.metrics.sling_angle_deg - expected_ang).abs() < 1e-3);
        assert!((s3_elev.metrics.static_hook_load_t - 1175.0).abs() < 1e-6);
        assert_eq!(s3_elev.metrics.findings_status, "PASS (0 ERR)");

        // Verify all key offshore engineering layers appear in the generated sheet
        for required_layer in [
            "BORDER",
            "AXES",
            "WATER_SEABED",
            "TARGET_BOX",
            "VESSEL_HLV",
            "VESSEL_BARGE",
            "GRILLAGE_SF",
            "LOAD_STRUCT",
            "RIGGING",
            "HATCH",
            "DIM",
            "TITLE_BOM",
        ] {
            assert!(
                s3_elev.entities.iter().any(|e| e.layer == required_layer),
                "missing layer {required_layer} in s3 elevation sheet"
            );
        }

        // Round-trip DXF formatting and parsing
        let raw_dxf = format_dxf_string(&s3_elev.entities, s3_elev.write_options);
        assert!(raw_dxf.contains("FICTIONAL SAMPLE"));
        let reparsed = parse_dxf_str(&raw_dxf);
        assert_eq!(reparsed.len(), s3_elev.entities.len());

        // Step s8: Seabed set-down combined sheet in ModelMm (1:1 mm) space
        let s8_comb = loaded
            .compile_step_sheet("s8", SheetKind::Combined, CoordSpace::ModelMm, Some(500.0))
            .expect("compile s8 combined model-mm");
        assert!((s8_comb.metrics.load_base_elev_m - (-38.0)).abs() < 1e-6);
        assert!((s8_comb.write_options.lim_max.x - 420.0 * 500.0).abs() < 1e-2);
    }
}
