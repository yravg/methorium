use std::fs;
use std::io;
use std::path::Path;

use crate::model::{BuildPhase, CadEntity, Geometry, Pt};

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

    let mut entities = Vec::new();
    let mut in_entities = false;
    let mut i = 0;

    while i < pairs.len() {
        let (code, ref val) = pairs[i];
        if code == 0
            && val == "SECTION"
            && i + 1 < pairs.len()
            && pairs[i + 1].0 == 2
            && pairs[i + 1].1 == "ENTITIES"
        {
            in_entities = true;
            i += 2;
            continue;
        }
        if code == 0 && val == "ENDSEC" && in_entities {
            break;
        }
        if !in_entities {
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

            match etype {
                "LINE" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
                    let x1 = get_f32(slice, 10, 0.0);
                    let y1 = get_f32(slice, 20, 0.0);
                    let x2 = get_f32(slice, 11, 0.0);
                    let y2 = get_f32(slice, 21, 0.0);
                    let ltype = get_str(slice, 6).unwrap_or_default().to_ascii_uppercase();
                    let dashed = ltype.contains("DASH")
                        || ltype.contains("CENTER")
                        || ltype.contains("HIDDEN");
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
                        agent_hint: None,
                    });
                }
                "CIRCLE" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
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
                        agent_hint: None,
                    });
                }
                "ARC" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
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
                        agent_hint: None,
                    });
                }
                "LWPOLYLINE" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
                    let flags = get_i32(slice, 70, 0);
                    let closed = (flags & 1) != 0;
                    let mut pts = Vec::new();
                    let mut pending_x: Option<f32> = None;
                    for (c, v) in slice {
                        if *c == 10 {
                            if let Ok(x) = v.parse::<f32>() {
                                pending_x = Some(x);
                            }
                        } else if *c == 20 {
                            if let (Some(x), Ok(y)) = (pending_x.take(), v.parse::<f32>()) {
                                pts.push(Pt::new(x, y));
                            }
                        }
                    }
                    if pts.len() >= 2 {
                        let geom = Geometry::Polyline {
                            points: pts,
                            closed,
                        };
                        let phase = BuildPhase::infer(&layer, &geom);
                        entities.push(CadEntity {
                            layer,
                            phase,
                            stroke_width: default_width(phase),
                            geometry: geom,
                            agent_hint: None,
                        });
                    }
                }
                "POLYLINE" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "0".into());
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
                        };
                        let phase = BuildPhase::infer(&layer, &geom);
                        entities.push(CadEntity {
                            layer,
                            phase,
                            stroke_width: default_width(phase),
                            geometry: geom,
                            agent_hint: None,
                        });
                    }
                    i = cursor;
                    continue;
                }
                "TEXT" | "MTEXT" => {
                    let layer = get_str(slice, 8).unwrap_or_else(|| "TEXT".into());
                    let x = get_f32(slice, 10, 0.0);
                    let y = get_f32(slice, 20, 0.0);
                    let height = get_f32(slice, 40, 4.0);
                    let content = get_str(slice, 1)
                        .unwrap_or_default()
                        .replace("\\P", " ")
                        .replace("%%C", "Ø")
                        .replace("%%P", "±");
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

/// Write CadEntity primitives to a valid ASCII DXF R12 file that opens cleanly
/// in LoriCAD, OpenCADStudio, SolidCraft, AutoCAD, LibreCAD, and QCAD.
pub fn save_dxf_file(path: &Path, entities: &[CadEntity]) -> io::Result<()> {
    let mut out = String::with_capacity(entities.len() * 96);
    out.push_str("0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n");
    out.push_str("0\nSECTION\n2\nENTITIES\n");

    for e in entities {
        match &e.geometry {
            Geometry::Line {
                x1,
                y1,
                x2,
                y2,
                dashed,
            } => {
                out.push_str(&format!(
                    "0\nLINE\n8\n{}\n{}10\n{:.4}\n20\n{:.4}\n11\n{:.4}\n21\n{:.4}\n",
                    e.layer,
                    if *dashed { "6\nCENTER\n" } else { "" },
                    x1,
                    y1,
                    x2,
                    y2
                ));
            }
            Geometry::Circle { cx, cy, r } => {
                out.push_str(&format!(
                    "0\nCIRCLE\n8\n{}\n10\n{:.4}\n20\n{:.4}\n40\n{:.4}\n",
                    e.layer, cx, cy, r
                ));
            }
            Geometry::Arc {
                cx,
                cy,
                r,
                start_deg,
                end_deg,
            } => {
                out.push_str(&format!(
                    "0\nARC\n8\n{}\n10\n{:.4}\n20\n{:.4}\n40\n{:.4}\n50\n{:.4}\n51\n{:.4}\n",
                    e.layer, cx, cy, r, start_deg, end_deg
                ));
            }
            Geometry::Polyline { points, closed } => {
                if points.len() < 2 {
                    continue;
                }
                let flag = if *closed { 1 } else { 0 };
                out.push_str(&format!(
                    "0\nPOLYLINE\n8\n{}\n66\n1\n70\n{}\n",
                    e.layer, flag
                ));
                for p in points {
                    out.push_str(&format!(
                        "0\nVERTEX\n8\n{}\n10\n{:.4}\n20\n{:.4}\n",
                        e.layer, p.x, p.y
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
                out.push_str(&format!(
                    "0\nTEXT\n8\n{}\n10\n{:.4}\n20\n{:.4}\n40\n{:.4}\n1\n{}\n",
                    e.layer, x, y, height, content
                ));
            }
        }
    }

    out.push_str("0\nENDSEC\n0\nEOF\n");
    fs::write(path, out)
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
    pairs.iter().find(|(c, _)| *c == code).map(|(_, v)| v.clone())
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
