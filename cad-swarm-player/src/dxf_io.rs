use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::Path;

use crate::model::{BuildPhase, CadEntity, Geometry, Pt};

/// Standard 12-layer AutoCAD/ZWCAD specification for Methorium 2D Method-Statement sheets.
/// `(layer_name, aci_color, default_linetype)`
pub const STANDARD_LAYERS: &[(&str, i32, &str)] = &[
    ("0", 7, "CONTINUOUS"),
    ("DEFPOINTS", 8, "CONTINUOUS"),
    ("BORDER", 7, "CONTINUOUS"),
    ("AXES", 1, "CENTER"),
    ("WATER_SEABED", 5, "CONTINUOUS"),
    ("TARGET_BOX", 6, "PHANTOM"),
    ("VESSEL_HLV", 4, "CONTINUOUS"),
    ("VESSEL_BARGE", 30, "CONTINUOUS"),
    ("GRILLAGE_SF", 2, "CONTINUOUS"),
    ("LOAD_STRUCT", 7, "CONTINUOUS"),
    ("RIGGING", 3, "CONTINUOUS"),
    ("HATCH", 8, "CONTINUOUS"),
    ("DIM", 3, "CONTINUOUS"),
    ("TITLE_BOM", 7, "CONTINUOUS"),
];

#[derive(Debug, Clone, Copy)]
pub struct DxfWriteOptions {
    pub ltscale: f32,
    pub lim_min: Pt,
    pub lim_max: Pt,
}

impl Default for DxfWriteOptions {
    fn default() -> Self {
        Self {
            ltscale: 1.0,
            lim_min: Pt::new(0.0, 0.0),
            lim_max: Pt::new(420.0, 297.0),
        }
    }
}

/// Read an ASCII DXF file (R12 through 2018+) into CadEntity primitives.
/// Handles LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE/VERTEX, TEXT, and MTEXT.
pub fn load_dxf_file(path: &Path) -> io::Result<Vec<CadEntity>> {
    let raw = fs::read_to_string(path)?;
    Ok(parse_dxf_str(&raw))
}

pub fn parse_dxf_str(raw: &str) -> Vec<CadEntity> {
    let mut pairs: Vec<(i32, String)> = Vec::new();
    let mut lines = raw.lines();
    while let (Some(code_line), Some(val_line)) = (lines.next(), lines.next()) {
        if let Ok(code) = code_line.trim().parse::<i32>() {
            pairs.push((code, val_line.trim().to_string()));
        }
    }

    let mut layer_ltypes: Vec<(String, String)> = Vec::new();
    let mut entities = Vec::new();
    let mut section_name = String::new();
    let mut i = 0;

    while i < pairs.len() {
        let (code, ref val) = pairs[i];
        if code == 0 && val == "SECTION" && i + 1 < pairs.len() && pairs[i + 1].0 == 2 {
            section_name = pairs[i + 1].1.clone();
            i += 2;
            continue;
        }
        if code == 0 && val == "ENDSEC" {
            if section_name == "ENTITIES" {
                break;
            }
            section_name.clear();
            i += 1;
            continue;
        }

        if section_name == "TABLES" && code == 0 && val == "LAYER" {
            let start = i + 1;
            let mut end = start;
            while end < pairs.len() && pairs[end].0 != 0 {
                end += 1;
            }
            let slice = &pairs[start..end];
            if let (Some(name), Some(lt)) = (get_str(slice, 2), get_str(slice, 6)) {
                layer_ltypes.push((name, lt.to_ascii_uppercase()));
            }
            i = end;
            continue;
        }

        if section_name != "ENTITIES" {
            i += 1;
            continue;
        }

        if code == 0 {
            let etype = val.as_str();
            let start = i + 1;
            let mut end = start;
            while end < pairs.len() && pairs[end].0 != 0 {
                end += 1;
            }
            let slice = &pairs[start..end];
            let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
            let raw_lt = get_str(slice, 6);
            let eff_lt = effective_linetype(&layer, raw_lt.as_deref(), &layer_ltypes);
            let dashed = is_dashed_ltype(&eff_lt);
            let opt_lt = raw_lt.filter(|s| !s.eq_ignore_ascii_case("BYLAYER"));

            match etype {
                "LINE" => {
                    let x1 = get_f32(slice, 10, 0.0);
                    let y1 = get_f32(slice, 20, 0.0);
                    let x2 = get_f32(slice, 11, 0.0);
                    let y2 = get_f32(slice, 21, 0.0);
                    let geom = Geometry::Line {
                        x1,
                        y1,
                        x2,
                        y2,
                        dashed,
                    };
                    let phase = BuildPhase::infer(&layer, &geom);
                    entities.push(CadEntity {
                        layer,
                        phase,
                        stroke_width: default_width(phase),
                        geometry: geom,
                        linetype: opt_lt,
                        agent_hint: None,
                    });
                }
                "CIRCLE" => {
                    let cx = get_f32(slice, 10, 0.0);
                    let cy = get_f32(slice, 20, 0.0);
                    let r = get_f32(slice, 40, 1.0);
                    let geom = Geometry::Circle { cx, cy, r };
                    let phase = BuildPhase::infer(&layer, &geom);
                    entities.push(CadEntity {
                        layer,
                        phase,
                        stroke_width: default_width(phase),
                        geometry: geom,
                        linetype: opt_lt,
                        agent_hint: None,
                    });
                }
                "ARC" => {
                    let cx = get_f32(slice, 10, 0.0);
                    let cy = get_f32(slice, 20, 0.0);
                    let r = get_f32(slice, 40, 1.0);
                    let start_deg = get_f32(slice, 50, 0.0);
                    let end_deg = get_f32(slice, 51, 90.0);
                    let geom = Geometry::Arc {
                        cx,
                        cy,
                        r,
                        start_deg,
                        end_deg,
                    };
                    let phase = BuildPhase::infer(&layer, &geom);
                    entities.push(CadEntity {
                        layer,
                        phase,
                        stroke_width: default_width(phase),
                        geometry: geom,
                        linetype: opt_lt,
                        agent_hint: None,
                    });
                }
                "LWPOLYLINE" => {
                    let flags = get_i32(slice, 70, 0);
                    let closed = (flags & 1) != 0;
                    let mut pts = Vec::new();
                    let mut pending_x: Option<f32> = None;
                    for (c, v) in slice {
                        if *c == 10 {
                            if let Ok(x) = v.parse::<f32>() {
                                pending_x = Some(x);
                            }
                        } else if *c == 20
                            && let (Some(x), Ok(y)) = (pending_x.take(), v.parse::<f32>())
                        {
                            pts.push(Pt::new(x, y));
                        }
                    }
                    if pts.len() >= 2 {
                        let geom = Geometry::Polyline {
                            points: pts,
                            closed,
                            dashed,
                        };
                        let phase = BuildPhase::infer(&layer, &geom);
                        entities.push(CadEntity {
                            layer,
                            phase,
                            stroke_width: default_width(phase),
                            geometry: geom,
                            linetype: opt_lt,
                            agent_hint: None,
                        });
                    }
                }
                "POLYLINE" => {
                    let flags = get_i32(slice, 70, 0);
                    let closed = (flags & 1) != 0;
                    let mut pts = Vec::new();
                    let mut cursor = end;
                    while cursor < pairs.len() {
                        if pairs[cursor].0 == 0 && pairs[cursor].1 == "SEQEND" {
                            cursor += 1;
                            while cursor < pairs.len() && pairs[cursor].0 != 0 {
                                cursor += 1;
                            }
                            break;
                        }
                        if pairs[cursor].0 == 0 && pairs[cursor].1 == "VERTEX" {
                            let v_start = cursor + 1;
                            let mut v_end = v_start;
                            while v_end < pairs.len() && pairs[v_end].0 != 0 {
                                v_end += 1;
                            }
                            let v_slice = &pairs[v_start..v_end];
                            let x = get_f32(v_slice, 10, 0.0);
                            let y = get_f32(v_slice, 20, 0.0);
                            pts.push(Pt::new(x, y));
                            cursor = v_end;
                        } else {
                            cursor += 1;
                        }
                    }
                    if pts.len() >= 2 {
                        let geom = Geometry::Polyline {
                            points: pts,
                            closed,
                            dashed,
                        };
                        let phase = BuildPhase::infer(&layer, &geom);
                        entities.push(CadEntity {
                            layer,
                            phase,
                            stroke_width: default_width(phase),
                            geometry: geom,
                            linetype: opt_lt,
                            agent_hint: None,
                        });
                    }
                    i = cursor;
                    continue;
                }
                "TEXT" | "MTEXT" => {
                    let x = get_f32(slice, 10, 0.0);
                    let y = get_f32(slice, 20, 0.0);
                    let height = get_f32(slice, 40, 4.0);
                    let content = get_str(slice, 1)
                        .unwrap_or_default()
                        .replace("\\P", " ")
                        .replace("%%C", "Ø")
                        .replace("%%P", "±")
                        .replace("%%D", "°");
                    if !content.is_empty() {
                        let geom = Geometry::Text {
                            x,
                            y,
                            height,
                            content,
                        };
                        let phase = BuildPhase::infer(&layer, &geom);
                        entities.push(CadEntity {
                            layer,
                            phase,
                            stroke_width: 1.0,
                            geometry: geom,
                            linetype: None,
                            agent_hint: None,
                        });
                    }
                }
                _ => {}
            }

            i = end;
        } else {
            i += 1;
        }
    }

    entities
}

/// Write CadEntity primitives to an AutoCAD/ZWCAD-grade ASCII DXF (AC1009) with
/// full HEADER, TABLES (LTYPE, LAYER with ACI colors, STYLE), and ENTITIES.
pub fn save_dxf_file(path: &Path, entities: &[CadEntity]) -> io::Result<()> {
    let opts = infer_write_options(entities);
    save_dxf_with_options(path, entities, opts)
}

pub fn save_dxf_with_options(
    path: &Path,
    entities: &[CadEntity],
    opts: DxfWriteOptions,
) -> io::Result<()> {
    let dxf = format_dxf_string(entities, opts);
    fs::write(path, dxf)
}

pub fn format_dxf_string(entities: &[CadEntity], opts: DxfWriteOptions) -> String {
    let (ext_min, ext_max) = compute_extents(entities, opts.lim_min, opts.lim_max);
    let mut out = String::with_capacity(4096 + entities.len() * 112);

    // 1. HEADER section (strict AC1009 variables so AutoCAD/ZWCAD open with zero warnings)
    out.push_str("0\nSECTION\n2\nHEADER\n");
    out.push_str("9\n$ACADVER\n1\nAC1009\n");
    out.push_str("9\n$INSBASE\n10\n0.0\n20\n0.0\n30\n0.0\n");
    out.push_str(&format!(
        "9\n$EXTMIN\n10\n{:.4}\n20\n{:.4}\n30\n0.0\n",
        ext_min.x, ext_min.y
    ));
    out.push_str(&format!(
        "9\n$EXTMAX\n10\n{:.4}\n20\n{:.4}\n30\n0.0\n",
        ext_max.x, ext_max.y
    ));
    out.push_str(&format!(
        "9\n$LIMMIN\n10\n{:.4}\n20\n{:.4}\n",
        opts.lim_min.x, opts.lim_min.y
    ));
    out.push_str(&format!(
        "9\n$LIMMAX\n10\n{:.4}\n20\n{:.4}\n",
        opts.lim_max.x, opts.lim_max.y
    ));
    out.push_str(&format!("9\n$LTSCALE\n40\n{:.4}\n", opts.ltscale.max(0.01)));
    out.push_str("9\n$TEXTSTYLE\n7\nENGINEERING\n");
    out.push_str("0\nENDSEC\n");

    // 2. TABLES section: LTYPE, LAYER, STYLE
    out.push_str("0\nSECTION\n2\nTABLES\n");

    // 2a. LTYPE table
    out.push_str("0\nTABLE\n2\nLTYPE\n70\n4\n");
    write_ltype(&mut out, "CONTINUOUS", "Solid line", &[]);
    write_ltype(
        &mut out,
        "CENTER",
        "Center ____ _ ____ _",
        &[12.0, -3.0, 3.0, -3.0],
    );
    write_ltype(&mut out, "HIDDEN", "Hidden __ __ __ __", &[6.0, -3.0]);
    write_ltype(
        &mut out,
        "PHANTOM",
        "Phantom ______ _ _ ______",
        &[15.0, -3.0, 3.0, -3.0, 3.0, -3.0],
    );
    out.push_str("0\nENDTAB\n");

    // 2b. LAYER table (all 12+ standard layers + any extra custom layers used by entities)
    let mut extra_layers: BTreeSet<String> = BTreeSet::new();
    for e in entities {
        let known = STANDARD_LAYERS
            .iter()
            .any(|(name, _, _)| name.eq_ignore_ascii_case(&e.layer));
        if !known && !e.layer.is_empty() {
            extra_layers.insert(e.layer.clone());
        }
    }
    let total_layers = STANDARD_LAYERS.len() + extra_layers.len();
    out.push_str(&format!("0\nTABLE\n2\nLAYER\n70\n{total_layers}\n"));
    for &(name, aci, lt) in STANDARD_LAYERS {
        write_layer(&mut out, name, aci, lt);
    }
    for name in &extra_layers {
        let (aci, lt) = infer_layer_style(name);
        write_layer(&mut out, name, aci, lt);
    }
    out.push_str("0\nENDTAB\n");

    // 2c. STYLE table
    out.push_str("0\nTABLE\n2\nSTYLE\n70\n2\n");
    write_text_style(&mut out, "STANDARD", 1.0, "txt");
    write_text_style(&mut out, "ENGINEERING", 0.85, "romans.shx");
    out.push_str("0\nENDTAB\n");

    out.push_str("0\nENDSEC\n");

    // 3. ENTITIES section
    out.push_str("0\nSECTION\n2\nENTITIES\n");

    for e in entities {
        let layer = if e.layer.is_empty() { "0" } else { &e.layer };
        match &e.geometry {
            Geometry::Line {
                x1,
                y1,
                x2,
                y2,
                dashed,
            } => {
                let lt_tag = entity_ltype_record(layer, e.linetype.as_deref(), *dashed);
                out.push_str(&format!(
                    "0\nLINE\n8\n{layer}\n{lt_tag}10\n{x1:.4}\n20\n{y1:.4}\n11\n{x2:.4}\n21\n{y2:.4}\n"
                ));
            }
            Geometry::Circle { cx, cy, r } => {
                let lt_tag = entity_ltype_record(layer, e.linetype.as_deref(), false);
                out.push_str(&format!(
                    "0\nCIRCLE\n8\n{layer}\n{lt_tag}10\n{cx:.4}\n20\n{cy:.4}\n40\n{r:.4}\n"
                ));
            }
            Geometry::Arc {
                cx,
                cy,
                r,
                start_deg,
                end_deg,
            } => {
                let lt_tag = entity_ltype_record(layer, e.linetype.as_deref(), false);
                out.push_str(&format!(
                    "0\nARC\n8\n{layer}\n{lt_tag}10\n{cx:.4}\n20\n{cy:.4}\n40\n{r:.4}\n\
                     50\n{start_deg:.4}\n51\n{end_deg:.4}\n"
                ));
            }
            Geometry::Polyline {
                points,
                closed,
                dashed,
            } => {
                if points.len() < 2 {
                    continue;
                }
                let flag = if *closed { 1 } else { 0 };
                let lt_tag = entity_ltype_record(layer, e.linetype.as_deref(), *dashed);
                out.push_str(&format!(
                    "0\nPOLYLINE\n8\n{layer}\n{lt_tag}66\n1\n70\n{flag}\n"
                ));
                for p in points {
                    out.push_str(&format!(
                        "0\nVERTEX\n8\n{layer}\n10\n{:.4}\n20\n{:.4}\n",
                        p.x, p.y
                    ));
                }
                out.push_str("0\nSEQEND\n");
            }
            Geometry::Text {
                x,
                y,
                height,
                content,
            } => {
                let clean = sanitize_dxf_text(content);
                out.push_str(&format!(
                    "0\nTEXT\n8\n{layer}\n7\nENGINEERING\n10\n{x:.4}\n20\n{y:.4}\n\
                     40\n{height:.4}\n1\n{clean}\n"
                ));
            }
        }
    }

    out.push_str("0\nENDSEC\n0\nEOF\n");
    out
}

fn write_ltype(out: &mut String, name: &str, desc: &str, pattern: &[f32]) {
    let total_len: f32 = pattern.iter().map(|v| v.abs()).sum();
    out.push_str(&format!(
        "0\nLTYPE\n2\n{name}\n70\n0\n3\n{desc}\n72\n65\n73\n{}\n40\n{total_len:.4}\n",
        pattern.len()
    ));
    for &seg in pattern {
        out.push_str(&format!("49\n{seg:.4}\n"));
    }
}

fn write_layer(out: &mut String, name: &str, aci_color: i32, ltype: &str) {
    out.push_str(&format!(
        "0\nLAYER\n2\n{name}\n70\n0\n62\n{aci_color}\n6\n{ltype}\n"
    ));
}

fn write_text_style(out: &mut String, name: &str, width_factor: f32, font: &str) {
    out.push_str(&format!(
        "0\nSTYLE\n2\n{name}\n70\n0\n40\n0.0\n41\n{width_factor:.2}\n\
         50\n0.0\n71\n0\n42\n2.5\n3\n{font}\n4\n\n"
    ));
}

fn sanitize_dxf_text(s: &str) -> String {
    s.replace(['\r', '\n'], " ")
        .replace('Ø', "%%C")
        .replace('±', "%%P")
        .replace('°', "%%D")
        .replace(['—', '–', '·'], "-")
}

fn entity_ltype_record(layer: &str, explicit: Option<&str>, dashed: bool) -> String {
    if let Some(lt) = explicit {
        return format!("6\n{}\n", lt.to_ascii_uppercase());
    }
    let layer_default = STANDARD_LAYERS
        .iter()
        .find(|(n, _, _)| n.eq_ignore_ascii_case(layer))
        .map(|(_, _, lt)| *lt)
        .unwrap_or("CONTINUOUS");
    if dashed && layer_default == "CONTINUOUS" {
        "6\nCENTER\n".to_string()
    } else {
        String::new()
    }
}

fn effective_linetype(
    layer: &str,
    explicit: Option<&str>,
    layer_ltypes: &[(String, String)],
) -> String {
    if let Some(lt) = explicit
        && !lt.eq_ignore_ascii_case("BYLAYER")
    {
        return lt.to_ascii_uppercase();
    }
    if let Some((_, lt)) = layer_ltypes
        .iter()
        .find(|(n, _)| n.eq_ignore_ascii_case(layer))
    {
        return lt.clone();
    }
    STANDARD_LAYERS
        .iter()
        .find(|(n, _, _)| n.eq_ignore_ascii_case(layer))
        .map(|(_, _, lt)| (*lt).to_string())
        .unwrap_or_else(|| "CONTINUOUS".to_string())
}

fn is_dashed_ltype(lt: &str) -> bool {
    let up = lt.to_ascii_uppercase();
    up.contains("CENTER") || up.contains("HIDDEN") || up.contains("PHANTOM") || up.contains("DASH")
}

fn infer_layer_style(layer: &str) -> (i32, &'static str) {
    let up = layer.to_ascii_uppercase();
    if up.contains("AXIS") || up.contains("AXES") || up.contains("CENTER") {
        (1, "CENTER")
    } else if up.contains("TARGET") {
        (6, "PHANTOM")
    } else if up.contains("WATER") || up.contains("SEABED") {
        (5, "CONTINUOUS")
    } else if up.contains("HATCH") {
        (8, "CONTINUOUS")
    } else if up.contains("DIM") || up.contains("RIG") {
        (3, "CONTINUOUS")
    } else if up.contains("HLV") || up.contains("FLANGE") {
        (4, "CONTINUOUS")
    } else if up.contains("BARGE") {
        (30, "CONTINUOUS")
    } else if up.contains("GRILL") {
        (2, "CONTINUOUS")
    } else {
        (7, "CONTINUOUS")
    }
}

fn compute_extents(entities: &[CadEntity], fallback_min: Pt, fallback_max: Pt) -> (Pt, Pt) {
    let mut min_x = f32::INFINITY;
    let mut min_y = f32::INFINITY;
    let mut max_x = f32::NEG_INFINITY;
    let mut max_y = f32::NEG_INFINITY;
    for e in entities {
        let (lo, hi) = e.geometry.bounds();
        min_x = min_x.min(lo.x);
        min_y = min_y.min(lo.y);
        max_x = max_x.max(hi.x);
        max_y = max_y.max(hi.y);
    }
    if min_x.is_finite() && max_x.is_finite() {
        (Pt::new(min_x, min_y), Pt::new(max_x, max_y))
    } else {
        (fallback_min, fallback_max)
    }
}

fn infer_write_options(entities: &[CadEntity]) -> DxfWriteOptions {
    let (lo, hi) = compute_extents(entities, Pt::new(0.0, 0.0), Pt::new(420.0, 297.0));
    let span = (hi.x - lo.x).max(hi.y - lo.y);
    let ltscale = if span > 2000.0 {
        (span / 420.0).clamp(1.0, 5000.0)
    } else {
        1.0
    };
    DxfWriteOptions {
        ltscale,
        lim_min: lo,
        lim_max: hi,
    }
}

fn default_width(phase: BuildPhase) -> f32 {
    match phase {
        BuildPhase::LayoutAxes => 0.85,
        BuildPhase::SolidsFeatures => 1.35,
        BuildPhase::SectionHatching => 0.70,
        BuildPhase::DimensionsBom => 0.90,
    }
}

fn get_str(pairs: &[(i32, String)], code: i32) -> Option<String> {
    pairs
        .iter()
        .find(|(c, _)| *c == code)
        .map(|(_, v)| v.clone())
}

fn get_f32(pairs: &[(i32, String)], code: i32, default: f32) -> f32 {
    pairs
        .iter()
        .find(|(c, _)| *c == code)
        .and_then(|(_, v)| v.parse::<f32>().ok())
        .unwrap_or(default)
}

fn get_i32(pairs: &[(i32, String)], code: i32, default: i32) -> i32 {
    pairs
        .iter()
        .find(|(c, _)| *c == code)
        .and_then(|(_, v)| v.parse::<i32>().ok())
        .unwrap_or(default)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tables_and_entities_round_trip() {
        let ents = vec![
            CadEntity {
                layer: "AXES".into(),
                phase: BuildPhase::LayoutAxes,
                stroke_width: 0.85,
                geometry: Geometry::Line {
                    x1: 15.0,
                    y1: 150.0,
                    x2: 295.0,
                    y2: 150.0,
                    dashed: true,
                },
                linetype: None,
                agent_hint: None,
            },
            CadEntity {
                layer: "TARGET_BOX".into(),
                phase: BuildPhase::LayoutAxes,
                stroke_width: 0.9,
                geometry: Geometry::Polyline {
                    points: vec![
                        Pt::new(20.0, 20.0),
                        Pt::new(40.0, 20.0),
                        Pt::new(40.0, 35.0),
                        Pt::new(20.0, 35.0),
                    ],
                    closed: true,
                    dashed: true,
                },
                linetype: None,
                agent_hint: None,
            },
            CadEntity {
                layer: "DIM".into(),
                phase: BuildPhase::DimensionsBom,
                stroke_width: 1.0,
                geometry: Geometry::Text {
                    x: 50.0,
                    y: 60.0,
                    height: 3.0,
                    content: "R = 40.0 m / Ø1.6 ±0.5 69.3°".into(),
                },
                linetype: None,
                agent_hint: None,
            },
        ];

        let raw = format_dxf_string(&ents, DxfWriteOptions::default());
        assert!(raw.contains("2\nTABLES\n"));
        assert!(raw.contains("2\nLTYPE\n"));
        assert!(raw.contains("2\nPHANTOM\n"));
        assert!(raw.contains("2\nVESSEL_HLV\n70\n0\n62\n4\n"));
        assert!(raw.contains("2\nVESSEL_BARGE\n70\n0\n62\n30\n"));
        assert!(raw.contains("2\nENGINEERING\n"));

        let parsed = parse_dxf_str(&raw);
        assert_eq!(parsed.len(), 3);
        match &parsed[0].geometry {
            Geometry::Line { dashed, .. } => assert!(*dashed),
            other => panic!("expected line, got {other:?}"),
        }
        match &parsed[1].geometry {
            Geometry::Polyline { closed, dashed, .. } => {
                assert!(*closed);
                assert!(*dashed);
            }
            other => panic!("expected polyline, got {other:?}"),
        }
        match &parsed[2].geometry {
            Geometry::Text { content, .. } => {
                assert!(content.contains('Ø'));
                assert!(content.contains('±'));
                assert!(content.contains('°'));
            }
            other => panic!("expected text, got {other:?}"),
        }
    }
}
