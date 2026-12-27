//! Quasi-static flooded-steel estimates. Body coordinates are east, up, south.
//! This is a depth lookup, not a dynamic or hydrodynamic time integration.
use crate::{geometry::Vec3, linked::Settings, parts};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Suspension {
    pub radius: f64,
    pub samples: Vec<Sample>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sample {
    pub depth: f64,
    // Rotation vector in the jacket frame, about local X and Z (radians).
    pub rx: f64,
    pub rz: f64,
    pub tensions: [f64; 4],
}
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pose {
    pub tilt_deg: f64,
    pub rotation: [f64; 4], // world quaternion, XYZW
    pub tensions: [f64; 4],
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn suspension(input: &str) -> Result<String, String> {
    let job: Value = serde_json::from_str(input).map_err(|e| e.to_string())?;
    let table = profile(&job)?;
    serde_json::to_string(&table).map_err(|e| e.to_string())
}

pub(crate) fn profile(job: &Value) -> Result<Suspension, String> {
    let settings: Settings =
        serde_json::from_value(job["settings"].clone()).map_err(|e| e.to_string())?;
    let variant = json!({"format":"methorium-parts-1","recipe":job["recipe"],"edits":job["edits"]});
    let (cad, plates, volumes) = parts::resolve(&variant.to_string())?;
    let r = &cad.recipe;
    let l = r.sling_length;
    let rho = r.top_bay[0].hypot(r.top_bay[1]) / 2.;
    let rise = ((l - rho) * (l + rho)).sqrt();
    let radius = cad
        .bounds
        .max
        .x
        .max(-cad.bounds.min.x)
        .hypot(cad.bounds.max.z.max(-cad.bounds.min.z));
    // Integrate linearly distributed steel over the nominal level waterline.
    // Include all ends and plate tops as knots, even for very thin plates.
    let mut slices = Vec::new();
    let mut depths: Vec<_> = (0..=128).map(|i| r.height * (i as f64 / 128.)).collect();
    for m in &cad.members {
        let (mut a, mut b) = if m.a.y <= m.b.y {
            (m.a, m.b)
        } else {
            (m.b, m.a)
        };
        if a.y == b.y {
            // Smear a horizontal ring over one diameter about its centreline,
            // clipped to the jacket height. Preserve its centre of mass.
            a.y = (a.y - m.diameter / 2.).max(0.);
            b.y = (b.y + m.diameter / 2.).min(r.height);
        }
        depths.extend([a.y, b.y]);
        slices.push((a.y, b.y, m.a, m.b, volumes[&m.id]));
    }
    for p in &plates {
        let a = Vec3 { y: 0., ..p.center };
        let b = Vec3 {
            y: p.thickness,
            ..p.center
        };
        depths.push(p.thickness);
        slices.push((0., p.thickness, a, b, p.side * p.side * p.thickness));
    }
    depths.sort_by(f64::total_cmp);
    depths.dedup();
    let mut samples = Vec::new();
    for depth in depths {
        let mut mass = cad.mass;
        let mut x = mass * cad.cog.x;
        let mut y = mass * cad.cog.y;
        let mut z = mass * cad.cog.z;
        for &(lo, hi, p, q, v) in &slices {
            let f = ((depth - lo) / (hi - lo)).clamp(0., 1.);
            let (a, b) = if p.y <= q.y { (p, q) } else { (q, p) };
            let u = if a.y == b.y { 0.5 } else { f * 0.5 };
            let displaced = 1.025 * f * v;
            mass -= displaced;
            x -= displaced * (a.x + u * (b.x - a.x));
            y -= displaced * (a.y + u * (b.y - a.y));
            z -= displaced * (a.z + u * (b.z - a.z));
        }
        let arm = (r.height + rise) * mass - y;
        let horizontal = x.hypot(z);
        let angle = horizontal.atan2(arm);
        let k = if horizontal > 0. {
            angle / horizontal
        } else {
            0.
        };
        let total = settings.daf * mass * angle.cos() * l / rise;
        let tensions = cad
            .lift_points
            .map(|p| total * (1. + rise / arm * (x / p.x + z / p.z)) / 4.);
        if arm <= 0. || !radius.is_finite() || tensions.iter().any(|v| !v.is_finite() || *v <= 0.) {
            return Err("Suspended lift cannot keep all four lines taut through immersion.".into());
        }
        samples.push(Sample {
            depth,
            rx: z * k,
            rz: -x * k,
            tensions,
        });
    }
    Ok(Suspension { radius, samples })
}

impl Suspension {
    pub fn pose(&self, yaw: f64, base_y: f64, clearance: f64, held: bool) -> Pose {
        let depth = -base_y;
        let j = self
            .samples
            .partition_point(|s| s.depth < depth)
            .clamp(1, self.samples.len() - 1);
        let (a, b) = (&self.samples[j - 1], &self.samples[j]);
        let u = ((depth - a.depth) / (b.depth - a.depth)).clamp(0., 1.);
        let mix = |v: f64, w: f64| v + (w - v) * u;
        let (x, z) = (mix(a.rx, b.rx), mix(a.rz, b.rz));
        let full = x.hypot(z);
        // Ease from the level support pose. The envelope bounds the downward
        // travel of the lowest mudmat corner by the available clearance.
        let f = if held {
            (clearance / (1.5 * self.radius * full).max(1.)).clamp(0., 1.)
        } else {
            0.
        };
        let angle = full * f * f * (3. - 2. * f);
        let (s, c) = (yaw.to_radians() / 2.).sin_cos();
        let (sin, w) = (angle / 2.).sin_cos();
        let k = if full > 0. { sin / full } else { 0. };
        Pose {
            tilt_deg: angle.to_degrees(),
            rotation: [k * (c * x + s * z), s * w, k * (c * z - s * x), c * w],
            tensions: std::array::from_fn(|i| {
                if held {
                    mix(a.tensions[i], b.tensions[i])
                } else {
                    0.
                }
            }),
        }
    }
}
impl Pose {
    pub fn rotate(&self, p: Vec3) -> Vec3 {
        let [x, y, z, w] = self.rotation;
        let a = 2. * (y * p.z - z * p.y);
        let b = 2. * (z * p.x - x * p.z);
        let c = 2. * (x * p.y - y * p.x);
        Vec3 {
            x: p.x + w * a + y * c - z * b,
            y: p.y + w * b + z * a - x * c,
            z: p.z + w * c + x * b - y * a,
        }
    }
}
