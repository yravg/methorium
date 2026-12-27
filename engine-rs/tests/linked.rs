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

fn screened(edits: Value, current: f64) -> Result<Value, String> {
    let settings = json!({"daf":1.15,"current":current,"hookLimit":2500,"slingLimit":225,"yieldMPa":355,"speedLimit":0.02});
    let job = json!({"recipe":recipe(),"edits":edits,"settings":settings});
    methorium::lift::screen(&job.to_string()).map(|v| serde_json::from_str(&v).unwrap())
}
#[test]
fn variants_reject_uplift_slack_and_stale_pairs() {
    assert!(screened(json!({"plate-2":{"side":7,"thickness":0.06}}), 30.).is_err());
    assert!(
        screened(json!({"plate-2":{"side":20,"thickness":8.0}}), 0.)
            .unwrap_err()
            .contains("slack")
    );
    let (raw, _, _) = inputs();
    let a = screened(json!({"plate-1":{"side":7,"thickness":0.06}}), 1.2).unwrap();
    let b = screened(json!({"plate-2":{"side":7,"thickness":0.06}}), 1.2).unwrap();
    blocked(linked(&raw, &a["cad"], &b["sim"]), "sim-stale");
    let mut bad = a["sim"].clone();
    bad["tensions"][0] = json!(1.);
    blocked(linked(&raw, &a["cad"], &bad), "sim-stale");
    let mut bad = a["cad"].clone();
    bad["members"][4]["diameter"] = json!(1.);
    blocked(linked(&raw, &bad, &a["sim"]), "sim-stale");
}

#[test]
fn sling_resultant_passes_through_cog_and_updates_motion_checks() {
    let (raw, _, _) = inputs();
    let both =
        json!({"brace-1-1-a":{"diameter":0.8,"wall":0.032},"plate-2":{"side":7,"thickness":0.06}});
    for edits in [
        json!({}),
        json!({"brace-1-1-a":{"diameter":0.8,"wall":0.032}}),
        json!({"plate-2":{"side":7,"thickness":0.06}}),
        both,
    ] {
        let pair = screened(edits.clone(), 1.2).unwrap();
        let (c, s) = (&pair["cad"], &pair["sim"]);
        let num = |v: &Value| v.as_f64().unwrap();
        let rise = (24_f64.powi(2) - 72.).sqrt();
        let mut force = [0.; 3];
        for i in 0..4 {
            let p = &c["liftPoints"][i];
            let t = num(&s["tensions"][i]);
            force[0] -= t * num(&p["x"]) / 24.;
            force[1] += t * rise / 24.;
            force[2] -= t * num(&p["z"]) / 24.;
        }
        let arm = [
            -num(&c["cog"]["x"]),
            44. + rise - num(&c["cog"]["y"]),
            -num(&c["cog"]["z"]),
        ];
        let norm = |a: [f64; 3]| a[0].hypot(a[1]).hypot(a[2]);
        for i in 0..3 {
            assert!((force[i] / norm(force) - arm[i] / norm(arm)).abs() < 1e-12);
        }
        assert!((norm(force) - num(&c["mass"]) * 1.15).abs() < 1e-8);
        let result = linked(&raw, c, s);
        assert_eq!(result.timeline.steps.len(), 10);
        let count = result
            .findings
            .iter()
            .filter(|f| f.code == "sim-sling-limit")
            .count();
        if edits == json!({}) {
            assert_eq!(count, 0);
            assert!((num(&s["tensions"][0]) - num(&s["hookLoad"]) * 6. / rise).abs() < 1e-8);
        } else if edits.get("plate-2").is_some() && edits.get("brace-1-1-a").is_some() {
            assert_eq!(count, 5);
            assert!((num(&s["tiltDeg"]) - 0.28122033488).abs() < 1e-9);
            assert!((num(&s["tensions"][1]) - 229.11026659).abs() < 1e-8);
            assert!((num(&s["bearingKPa"]) - 70.23804546).abs() < 1e-8);
            let state = methorium::evaluate(&result.timeline, 34.);
            assert!(
                (state.cranes.values().next().unwrap().hook_load - num(&c["mass"]) - 25.).abs()
                    < 1e-8
            );
        }
    }
}

#[test]
fn suspended_pose_pivots_at_hook_and_returns_to_level() {
    let (raw, _, _) = inputs();
    let both =
        json!({"brace-1-1-a":{"diameter":0.8,"wall":0.032},"plate-2":{"side":7,"thickness":0.06}});
    let pair = screened(both, 1.2).unwrap();
    let tl = linked(&raw, &pair["cad"], &pair["sim"]).timeline;
    let dry = methorium::evaluate(&tl, 34.);
    let load = &dry.loads["jacket"];
    assert!(
        (load.base.x - dry.cranes["hlv"].hook.x).hypot(load.base.z - dry.cranes["hlv"].hook.z)
            > 0.3
    );
    use methorium::geometry::Vec3;
    let point = |v: &Value| serde_json::from_value::<Vec3>(v.clone()).unwrap();
    let pose = load.pose.as_ref().unwrap();
    let cog = pose.rotate(point(&pair["cad"]["cog"]));
    let hook = dry.cranes["hlv"].hook;
    assert!((load.base.x + cog.x - hook.x).abs() < 1e-9);
    assert!((load.base.z + cog.z - hook.z).abs() < 1e-9);
    for (k, tension) in pose.tensions.iter().enumerate() {
        assert!((tension - pair["sim"]["tensions"][k].as_f64().unwrap()).abs() < 1e-9);
    }
    let wet = methorium::evaluate(&tl, 50.);
    let wet = wet.loads["jacket"].pose.as_ref().unwrap();
    assert!(wet.tilt_deg > 0. && wet.tilt_deg < pose.tilt_deg);
    assert!(wet.tensions[1] < pose.tensions[1]);
    for frame in 0..=2220 {
        let t = f64::from(frame) / 30.;
        let state = methorium::evaluate(&tl, t);
        let l = &state.loads["jacket"];
        let q = l.pose.as_ref().unwrap();
        assert!((q.rotation.iter().map(|x| x * x).sum::<f64>() - 1.).abs() < 1e-12);
        let rig = &state.rigging["slings"];
        if l.support == "hook" {
            for (k, end) in rig.ends.iter().enumerate() {
                let a = q.rotate(point(&pair["cad"]["liftPoints"][k]));
                assert!((l.base.x + a.x - end.x).abs() < 1e-9);
                assert!((l.base.y + a.y - end.y).abs() < 1e-9);
                assert!((l.base.z + a.z - end.z).abs() < 1e-9);
                let length = (end.x - rig.hook.x)
                    .hypot(end.y - rig.hook.y)
                    .hypot(end.z - rig.hook.z);
                assert!((length - 24.).abs() < 1e-9);
            }
        } else {
            assert_eq!(q.tilt_deg, 0.);
            assert_eq!(q.tensions, [0.; 4]);
        }
        let floor = if t < 26. { 5. } else { -38. };
        for plate in pair["cad"]["plates"].as_array().unwrap() {
            let p = point(&plate["center"]);
            let r = plate["side"].as_f64().unwrap() / 2.;
            for x in [p.x - r, p.x + r] {
                for z in [p.z - r, p.z + r] {
                    assert!(l.base.y + q.rotate(Vec3 { x, y: 0., z }).y >= floor - 1e-9);
                }
            }
        }
    }
    for t in [21., 58.8] {
        let before = methorium::evaluate(&tl, t - 1e-6);
        let after = methorium::evaluate(&tl, t + 1e-6);
        let a = before.loads["jacket"].base;
        let b = after.loads["jacket"].base;
        assert!((a.x - b.x).hypot(a.y - b.y).hypot(a.z - b.z) < 1e-5);
    }
    let landed = methorium::evaluate(&tl, 62.);
    assert_eq!(landed.loads["jacket"].base.y, -38.);
}

#[test]
fn custom_frame_has_only_drawn_members_and_rejects_bad_topology() {
    let (raw, _, _) = inputs();
    let build = |edges: Value| {
        screened(
            json!({"frame":{"edges":edges},
        "brace-1-6":{"diameter":0.78,"wall":0.034},
        "plate-3":{"side":6.2,"thickness":0.06}}),
            1.2,
        )
    };
    let pair = build(json!([[1, 6], [6, 11], [11, 16]])).unwrap();
    let m = pair["cad"]["members"].as_array().unwrap();
    assert_eq!(m.len(), 7);
    assert_eq!(m[4]["a"], m[0]["a"]);
    assert_eq!(m[4]["diameter"], 0.78);
    assert_eq!(m[6]["b"], m[3]["b"]);
    let tl = linked(&raw, &pair["cad"], &pair["sim"]).timeline;
    assert!(tl.suspension.is_some());
    assert!(methorium::evaluate(&tl, 34.).loads["jacket"].pose.is_some());
    for bad in [
        json!([]),
        json!([[1, 6], [11, 16]]),
        json!([[1, 6], [6, 11], [11, 16], [6, 1]]),
        json!([[1, 6], [6, 11], [11, 16], [2, 2]]),
        json!([[1, 6], [6, 11], [11, 16], [1, 5]]),
        json!([[1, 6], [6, 11], [11, 16], [2, 17]]),
    ] {
        assert!(build(bad).is_err());
    }
}
