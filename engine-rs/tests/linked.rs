use methorium::cad::{Recipe, build_cad};
use methorium::geometry::Vec3;
use serde_json::json;

fn recipe() -> Recipe {
    serde_json::from_value(json!({
        "fictional":true,"id":"sample-jacket-lift","height":44,"topBay":[12,12],
        "baseBay":[22,22],"levels":4,"legDiameter":1.6,"legWall":0.055,
        "braceDiameter":0.6,"braceWall":0.024,"mudmat":6,"matThickness":0.055,
        "density":7.85,"slingLength":24
    }))
    .unwrap()
}

#[test]
fn geometry_uses_ring_planes_local_axes_and_net_steel() {
    let mut r = recipe();
    r.top_bay = [10., 12.];
    r.base_bay = r.top_bay;
    r.levels = 2;
    let cad = build_cad(&r).unwrap();
    assert_eq!(cad.members.len(), 20);
    assert_eq!(
        cad.lift_points[0],
        Vec3 {
            x: -5.,
            y: 44.,
            z: -6.
        }
    );
    assert_eq!(
        cad.lift_points[1],
        Vec3 {
            x: 5.,
            y: 44.,
            z: -6.
        }
    );
    assert_eq!(
        cad.bounds.max,
        Vec3 {
            x: 8.,
            y: 44.,
            z: 9.
        }
    );
    let legs = 4. * 44. * std::f64::consts::PI * (1.6 - 0.055) * 0.055;
    let rest = (88. + 4. * (44_f64.hypot(10.) + 44_f64.hypot(12.)))
        * std::f64::consts::PI
        * (0.6 - 0.024)
        * 0.024;
    let mats = 4. * 36. * 0.055;
    assert!((cad.volume - legs - rest - mats).abs() < 1e-10);
    assert!((cad.mass - cad.volume * r.density).abs() < 1e-10);
    let moment = (legs + rest) * 22. + mats * r.mat_thickness / 2.;
    assert!((cad.cog.y * cad.volume - moment).abs() < 1e-10);
    assert_eq!(build_cad(&recipe()).unwrap().members.len(), 44);
}

#[test]
fn rejects_unsafe_or_non_fictional_recipes() {
    for (key, bad) in [
        ("fictional", json!(false)),
        ("id", json!("../id")),
        ("levels", json!(1)),
        ("levels", json!(11)),
        ("legWall", json!(0.8)),
        ("braceWall", json!(0)),
        ("mudmat", json!(1)),
        ("mudmat", json!(23)),
        ("slingLength", json!(8)),
        ("density", json!(-1)),
        ("height", json!(1e308)),
    ] {
        let mut raw = serde_json::to_value(recipe()).unwrap();
        raw[key] = bad;
        let r: Recipe = serde_json::from_value(raw).unwrap();
        assert!(build_cad(&r).is_err(), "{key}");
    }
}

use methorium::{
    CompileOptions, CompileResult, Severity, compile, compile_linked, pacing::Thresholds,
    parse_procedure,
};
use serde_json::Value;

fn inputs() -> (Value, Value, Value) {
    let mut raw: Value =
        serde_json::from_str(include_str!("../../samples/jacket-lift.seq.json")).unwrap();
    raw["cadManifest"] = json!("cad/sample-jacket-lift/manifest.json");
    raw["simManifest"] = json!("sim/sample-jacket-lift/manifest.json");
    let mut r = recipe();
    r.height = 45.;
    r.sling_length = 25.;
    let cad = build_cad(&r).unwrap();
    let sim = json!({"fictional":true,"id":r.id,"recipe":r,"method":"analytical",
      "settings":{"daf":1.15,"current":1.2,"hookLimit":100,"slingLimit":100,"yieldMPa":1,"speedLimit":0.005},
      "hookLoad":cad.mass * 1.15,"tensions":[101,101,101,101],"stressMPa":[2,2,2,2],"utilization":2,"dragKN":0,"bearingKPa":77});
    (raw, serde_json::to_value(cad).unwrap(), sim)
}

fn linked(raw: &Value, cad: &Value, sim: &Value) -> CompileResult {
    compile_linked(
        &parse_procedure(raw).unwrap(),
        Some(cad),
        Some(sim),
        &Thresholds::default(),
        &CompileOptions::default(),
    )
}

fn blocked(out: CompileResult, code: &str) {
    assert!(
        out.timeline.steps.is_empty()
            && out.timeline.tracks.is_empty()
            && out.timeline.actors.is_empty()
    );
    assert!(
        out.findings
            .iter()
            .any(|f| f.severity == Severity::Error && f.code == code),
        "{:?}",
        out.findings
    );
}

#[test]
fn links_fail_closed_without_falling_back_to_inline_values() {
    let (mut raw, mut cad, mut sim) = inputs();
    let p = parse_procedure(&raw).unwrap();
    blocked(
        compile(&p, &Thresholds::default(), &CompileOptions::default()),
        "manifest-unresolved",
    );
    blocked(linked(&raw, &Value::Null, &sim), "cad-missing");
    blocked(linked(&raw, &cad, &Value::Null), "sim-missing");
    sim["recipe"]["legWall"] = json!(0.05);
    blocked(linked(&raw, &cad, &sim), "sim-stale");
    sim["tensions"] = json!([1, 2, 3]);
    blocked(linked(&raw, &cad, &sim), "sim-invalid");
    cad["liftPoints"][1]["x"] = json!(0);
    blocked(linked(&raw, &cad, &sim), "cad-invalid");
    raw["cadManifest"] = json!("cad/../manifest.json");
    assert_eq!(parse_procedure(&raw).unwrap_err()[0].path, "cadManifest");
}

#[test]
fn injects_only_declared_sources_and_preserves_input() {
    let (mut raw, cad, sim) = inputs();
    raw.as_object_mut().unwrap().remove("simManifest");
    let p = parse_procedure(&raw).unwrap();
    let before = serde_json::to_value(&p).unwrap();
    let out = compile_linked(
        &p,
        Some(&cad),
        None,
        &Thresholds::default(),
        &CompileOptions::default(),
    );
    assert_eq!(serde_json::to_value(&p).unwrap(), before);
    let actors = serde_json::to_value(out.timeline.actors).unwrap();
    assert_eq!(actors["jacket"]["params"]["height"], 45.);
    assert_eq!(actors["jacket"]["params"]["mass"], cad["mass"]);
    assert_eq!(actors["slings"]["params"]["slingLength"], 25.);
    assert_eq!(actors["slings"]["params"]["mass"], 25.);
    assert!(!out.timeline.assumed.contains(&"jacket.mass".to_string()));
    assert!(out.timeline.assumed.contains(&"slings.mass".to_string()));
    raw.as_object_mut().unwrap().remove("cadManifest");
    let inline = linked(&raw, &cad, &sim);
    assert_eq!(
        serde_json::to_value(inline.timeline.actors).unwrap()["jacket"]["params"]["mass"],
        1150.
    );
    assert!(!inline.findings.iter().any(|f| f.code.starts_with("sim-")));
}

#[test]
fn advisory_only_on_suspended_motion_at_procedure_speed() {
    let (mut raw, cad, sim) = inputs();
    for pace in [0.18, 4.] {
        raw["pace"] = json!(pace);
        let out = linked(&raw, &cad, &sim);
        for code in [
            "sim-hook-limit",
            "sim-sling-limit",
            "sim-yield",
            "sim-splash-speed",
        ] {
            let found: Vec<_> = out
                .findings
                .iter()
                .filter(|f| f.code == code)
                .map(|f| {
                    assert_eq!(f.severity, Severity::Warning);
                    f.step_id.as_deref().unwrap()
                })
                .collect();
            let wanted = if code == "sim-splash-speed" {
                vec!["s6", "s7"]
            } else {
                vec!["s3", "s5", "s6", "s7", "s8"]
            };
            assert_eq!(found, wanted, "{code}");
        }
    }
}

#[test]
fn strict_identity_and_section_agreement() {
    let (mut raw, mut cad, mut sim) = inputs();
    raw["actors"]["other"] = raw["actors"]["jacket"].clone();
    blocked(linked(&raw, &cad, &sim), "cad-target");
    raw["actors"].as_object_mut().unwrap().remove("other");
    sim["id"] = json!("other");
    blocked(linked(&raw, &cad, &sim), "sim-mismatch");
    cad["members"][0]["wall"] = json!(0.03);
    blocked(linked(&raw, &cad, &sim), "cad-invalid");
    raw.as_object_mut().unwrap().remove("cadManifest");
    blocked(linked(&raw, &cad, &sim), "cad-missing");
}

#[test]
fn speed_uses_actual_seabed_clamp_and_ignores_idle_set_down() {
    let (mut raw, cad, mut sim) = inputs();
    sim["settings"]["speedLimit"] = json!(0.01);
    raw["steps"][5]["toElevation"] = json!(-100);
    raw["steps"][5]["duration"] = json!(80);
    raw["steps"].as_array_mut().unwrap().remove(6);
    let out = linked(&raw, &cad, &sim);
    assert!(out.findings.iter().any(|f| f.code == "below-seabed"));
    assert!(!out.findings.iter().any(|f| f.code == "sim-splash-speed"
        || (f.step_id.as_deref() == Some("s8") && f.code.starts_with("sim-"))));
}

#[test]
fn json_objects_cannot_be_spoofed_by_positional_arrays() {
    let (raw, mut cad, mut sim) = inputs();
    sim["settings"] = json!([1.15, 1.2, 100, 100, 1, 0.005]);
    blocked(linked(&raw, &cad, &sim), "sim-invalid");
    cad["cog"] = json!([0, 12, 0]);
    blocked(linked(&raw, &cad, &sim), "cad-invalid");
}
