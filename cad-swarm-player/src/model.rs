use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BuildPhase {
    LayoutAxes = 0,
    SolidsFeatures = 1,
    SectionHatching = 2,
    DimensionsBom = 3,
}

impl BuildPhase {
    pub const ALL: [BuildPhase; 4] = [
        BuildPhase::LayoutAxes,
        BuildPhase::SolidsFeatures,
        BuildPhase::SectionHatching,
        BuildPhase::DimensionsBom,
    ];

    pub fn label(self) -> &'static str {
        match self {
            BuildPhase::LayoutAxes => "LAYOUT / AXES",
            BuildPhase::SolidsFeatures => "SOLIDS / FEATURES",
            BuildPhase::SectionHatching => "SECTION HATCHING",
            BuildPhase::DimensionsBom => "DIMENSIONS / BOM",
        }
    }

    pub fn infer(layer: &str, geom: &Geometry) -> Self {
        let up = layer.to_ascii_uppercase();
        if up.contains("HATCH") || (up.contains("SECT") && up.contains("FILL")) {
            return BuildPhase::SectionHatching;
        }
        if up.contains("DIM")
            || up.contains("ANNO")
            || up.contains("BOM")
            || up.contains("TITLE")
            || up.contains("TEXT")
            || up.contains("CALLOUT")
        {
            return BuildPhase::DimensionsBom;
        }
        if up.contains("AXIS")
            || up.contains("AXES")
            || up.contains("CENTER")
            || up.contains("GRID")
            || up.contains("BORDER")
            || up.contains("FRAME")
            || up.contains("LAYOUT")
            || up.contains("WATER")
            || up.contains("SEABED")
            || up.contains("TARGET")
        {
            return BuildPhase::LayoutAxes;
        }
        match geom {
            Geometry::Text { .. } => BuildPhase::DimensionsBom,
            _ => BuildPhase::SolidsFeatures,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Pt {
    pub x: f32,
    pub y: f32,
}

impl Pt {
    pub const fn new(x: f32, y: f32) -> Self {
        Self { x, y }
    }

    pub fn lerp(self, other: Self, t: f32) -> Self {
        Self {
            x: self.x + (other.x - self.x) * t,
            y: self.y + (other.y - self.y) * t,
        }
    }

    pub fn dist(self, other: Self) -> f32 {
        let dx = other.x - self.x;
        let dy = other.y - self.y;
        (dx * dx + dy * dy).sqrt()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Geometry {
    Line {
        x1: f32,
        y1: f32,
        x2: f32,
        y2: f32,
        #[serde(default)]
        dashed: bool,
    },
    Circle {
        cx: f32,
        cy: f32,
        r: f32,
    },
    Arc {
        cx: f32,
        cy: f32,
        r: f32,
        /// Start angle in degrees (CCW from +X)
        start_deg: f32,
        /// End angle in degrees (CCW from +X)
        end_deg: f32,
    },
    Polyline {
        points: Vec<Pt>,
        #[serde(default)]
        closed: bool,
        #[serde(default)]
        dashed: bool,
    },
    Text {
        x: f32,
        y: f32,
        height: f32,
        content: String,
    },
}

impl Geometry {
    pub fn start_point(&self) -> Pt {
        match self {
            Geometry::Line { x1, y1, .. } => Pt::new(*x1, *y1),
            Geometry::Circle { cx, cy, r } => Pt::new(cx + r, *cy),
            Geometry::Arc {
                cx,
                cy,
                r,
                start_deg,
                ..
            } => {
                let rad = start_deg.to_radians();
                Pt::new(cx + r * rad.cos(), cy + r * rad.sin())
            }
            Geometry::Polyline { points, .. } => {
                points.first().copied().unwrap_or(Pt::new(0.0, 0.0))
            }
            Geometry::Text { x, y, .. } => Pt::new(*x, *y),
        }
    }

    pub fn point_at(&self, t: f32) -> Pt {
        let t = t.clamp(0.0, 1.0);
        match self {
            Geometry::Line { x1, y1, x2, y2, .. } => {
                Pt::new(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)
            }
            Geometry::Circle { cx, cy, r } => {
                let a = std::f32::consts::TAU * t;
                Pt::new(cx + r * a.cos(), cy + r * a.sin())
            }
            Geometry::Arc {
                cx,
                cy,
                r,
                start_deg,
                end_deg,
            } => {
                let mut sweep = end_deg - start_deg;
                if sweep <= 0.0 {
                    sweep += 360.0;
                }
                let a = (start_deg + sweep * t).to_radians();
                Pt::new(cx + r * a.cos(), cy + r * a.sin())
            }
            Geometry::Polyline { points, closed, .. } => {
                if points.is_empty() {
                    return Pt::new(0.0, 0.0);
                }
                if points.len() == 1 {
                    return points[0];
                }
                let segs = if *closed {
                    points.len()
                } else {
                    points.len() - 1
                };
                let scaled = t * segs as f32;
                let idx = (scaled.floor() as usize).min(segs - 1);
                let local_t = scaled - idx as f32;
                let a = points[idx];
                let b = points[(idx + 1) % points.len()];
                a.lerp(b, local_t)
            }
            Geometry::Text {
                x,
                y,
                height,
                content,
            } => {
                let approx_w = (content.len() as f32) * height * 0.58;
                Pt::new(x + approx_w * t, *y)
            }
        }
    }

    pub fn length_estimate(&self) -> f32 {
        match self {
            Geometry::Line { x1, y1, x2, y2, .. } => Pt::new(*x1, *y1).dist(Pt::new(*x2, *y2)),
            Geometry::Circle { r, .. } => std::f32::consts::TAU * r.abs(),
            Geometry::Arc {
                r,
                start_deg,
                end_deg,
                ..
            } => {
                let mut sweep = end_deg - start_deg;
                if sweep <= 0.0 {
                    sweep += 360.0;
                }
                r.abs() * sweep.to_radians()
            }
            Geometry::Polyline { points, closed, .. } => {
                if points.len() < 2 {
                    return 1.0;
                }
                let mut sum = 0.0;
                for w in points.windows(2) {
                    sum += w[0].dist(w[1]);
                }
                if *closed {
                    sum += points[points.len() - 1].dist(points[0]);
                }
                sum.max(1.0)
            }
            Geometry::Text {
                height, content, ..
            } => ((content.len() as f32) * height * 0.6).max(8.0),
        }
    }

    pub fn bounds(&self) -> (Pt, Pt) {
        match self {
            Geometry::Line { x1, y1, x2, y2, .. } => (
                Pt::new(x1.min(*x2), y1.min(*y2)),
                Pt::new(x1.max(*x2), y1.max(*y2)),
            ),
            Geometry::Circle { cx, cy, r } | Geometry::Arc { cx, cy, r, .. } => {
                (Pt::new(cx - r, cy - r), Pt::new(cx + r, cy + r))
            }
            Geometry::Polyline { points, .. } => {
                let mut min_x = f32::INFINITY;
                let mut min_y = f32::INFINITY;
                let mut max_x = f32::NEG_INFINITY;
                let mut max_y = f32::NEG_INFINITY;
                for p in points {
                    min_x = min_x.min(p.x);
                    min_y = min_y.min(p.y);
                    max_x = max_x.max(p.x);
                    max_y = max_y.max(p.y);
                }
                if !min_x.is_finite() {
                    (Pt::new(0.0, 0.0), Pt::new(0.0, 0.0))
                } else {
                    (Pt::new(min_x, min_y), Pt::new(max_x, max_y))
                }
            }
            Geometry::Text {
                x,
                y,
                height,
                content,
            } => {
                let w = (content.len() as f32) * height * 0.58;
                (Pt::new(*x, *y), Pt::new(x + w, y + height))
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CadEntity {
    pub layer: String,
    pub phase: BuildPhase,
    pub stroke_width: f32,
    pub geometry: Geometry,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub linetype: Option<String>,
    #[allow(dead_code)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub agent_hint: Option<String>,
}

/// JSONL messages accepted over TCP (127.0.0.1:7890) from Freefall / MCP bridges / seq-to-dxf.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum StreamMessage {
    Ping,
    Reset {
        #[serde(default)]
        title: Option<String>,
    },
    AddEntity {
        #[serde(default = "default_layer")]
        layer: String,
        #[serde(default)]
        phase: Option<BuildPhase>,
        #[serde(default = "default_stroke")]
        stroke_width: f32,
        #[serde(default)]
        linetype: Option<String>,
        #[serde(default)]
        agent: Option<String>,
        geometry: Geometry,
    },
    AddBatch {
        entities: Vec<CadEntity>,
    },
    SetPacing {
        #[serde(default)]
        target_duration_secs: Option<f32>,
    },
    SetStatus {
        text: String,
    },
}

fn default_layer() -> String {
    "0".to_string()
}

fn default_stroke() -> f32 {
    1.15
}
