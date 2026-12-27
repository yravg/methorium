//! Fictional four-leg jacket, in metres and tonnes. Local base centre is the origin.
//! Gross take-off: hollow tubes and four solid mats, without joint deductions.

use crate::{geometry::Vec3, schema::is_id};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Recipe {
    pub fictional: bool,
    pub id: String,
    pub height: f64,
    pub top_bay: [f64; 2],
    pub base_bay: [f64; 2],
    pub levels: u32,
    pub leg_diameter: f64,
    pub leg_wall: f64,
    pub brace_diameter: f64,
    pub brace_wall: f64,
    pub mudmat: f64,
    pub mat_thickness: f64,
    pub density: f64,
    pub sling_length: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Member {
    pub id: String,
    pub a: Vec3,
    pub b: Vec3,
    pub diameter: f64,
    pub wall: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bounds {
    pub min: Vec3,
    pub max: Vec3,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Cad {
    pub fictional: bool,
    pub id: String,
    pub recipe: Recipe,
    pub mass: f64,
    pub volume: f64,
    pub cog: Vec3,
    pub lift_points: [Vec3; 4],
    pub bounds: Bounds,
    pub members: Vec<Member>,
}

impl Recipe {
    pub fn valid(&self) -> bool {
        let spacing = self.height / (f64::from(self.levels) - 1.);
        self.fictional
            && is_id(&self.id)
            && (2..=10).contains(&self.levels)
            && [
                self.height,
                self.top_bay[0],
                self.top_bay[1],
                self.base_bay[0],
                self.base_bay[1],
                self.leg_diameter,
                self.leg_wall,
                self.brace_diameter,
                self.brace_wall,
                self.mudmat,
                self.mat_thickness,
                self.density,
                self.sling_length,
            ]
            .iter()
            .all(|v| v.is_finite() && *v > 0.)
            && self.leg_wall < self.leg_diameter / 2.
            && self.brace_wall < self.brace_diameter / 2.
            && self.brace_diameter < spacing
            && self.mat_thickness < self.mudmat.min(spacing)
            && self.base_bay.iter().zip(self.top_bay).all(|(&base, top)| {
                let footprint = self.leg_diameter * 1_f64.hypot((base - top) / (2. * self.height));
                top <= base
                    && top > footprint.max(self.brace_diameter)
                    && self.mudmat >= footprint
                    && self.mudmat <= base
            })
            && self.sling_length.powi(2).is_finite()
            && self.sling_length > self.top_bay[0].hypot(self.top_bay[1]) / 2.
    }

    pub(crate) fn plane(&self, fraction: f64) -> [Vec3; 4] {
        let [x, z] =
            [0, 1].map(|i| ((1. - fraction) * self.base_bay[i] + self.top_bay[i] * fraction) / 2.);
        [(-x, -z), (x, -z), (x, z), (-x, z)].map(|(x, z)| Vec3 {
            x,
            y: self.height * fraction,
            z,
        })
    }
}

impl Member {
    pub fn volume(&self) -> f64 {
        let length = (self.b.x - self.a.x)
            .hypot(self.b.y - self.a.y)
            .hypot(self.b.z - self.a.z);
        PI * self.wall * (self.diameter - self.wall) * length
    }
}

pub fn build_cad(r: &Recipe) -> Result<Cad, &'static str> {
    if !r.valid() {
        return Err("Invalid jacket recipe");
    }
    let planes: Vec<_> = (0..r.levels)
        .map(|i| r.plane(f64::from(i) / f64::from(r.levels - 1)))
        .collect();
    let lift_points = planes[planes.len() - 1];
    let mut members = Vec::new();
    for (i, b) in lift_points.iter().enumerate() {
        members.push(Member {
            id: format!("leg-{}", i + 1),
            a: planes[0][i],
            b: *b,
            diameter: r.leg_diameter,
            wall: r.leg_wall,
        });
    }
    let mut brace = |id, a, b| {
        members.push(Member {
            id,
            a,
            b,
            diameter: r.brace_diameter,
            wall: r.brace_wall,
        })
    };
    for (level, p) in planes.iter().enumerate() {
        for i in 0..4 {
            let side = format!("{}-{}", level + 1, i + 1);
            let j = (i + 1) % 4;
            brace(format!("ring-{side}"), p[i], p[j]);
            if let Some(q) = planes.get(level + 1) {
                brace(format!("brace-{side}-a"), p[i], q[j]);
                brace(format!("brace-{side}-b"), p[j], q[i]);
            }
        }
    }
    let mut volume = 4. * r.mudmat.powi(2) * r.mat_thickness;
    let mut moment = volume * r.mat_thickness / 2.;
    for m in &members {
        let v = m.volume();
        volume += v;
        moment += v * (m.a.y + m.b.y) / 2.;
    }
    let mass = volume * r.density;
    let y = moment / volume;
    let [x, z] = r.base_bay.map(|b| (b + r.mudmat) / 2.);
    if ![x, z, mass, volume, y]
        .iter()
        .all(|v| v.is_finite() && *v > 0.)
    {
        return Err("Jacket geometry exceeds numeric range");
    }
    Ok(Cad {
        fictional: true,
        id: r.id.clone(),
        recipe: r.clone(),
        mass,
        volume,
        cog: Vec3 { x: 0., y, z: 0. },
        lift_points,
        bounds: Bounds {
            min: Vec3 {
                x: -x,
                y: 0.,
                z: -z,
            },
            max: Vec3 { x, y: r.height, z },
        },
        members,
    })
}
