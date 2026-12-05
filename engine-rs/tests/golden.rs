//! Parity with the TypeScript reference (ADR 0010). `tests/golden.test.ts` in the repo root
//! writes the cases; this test must reproduce timeline, findings and sampled scenes.

use methorium::pacing::Thresholds;
use methorium::schema::parse_procedure;
use methorium::voiceover::parse_voice_over;
use methorium::{CompileOptions, compile, evaluate, procedure_minutes_at};
use serde_json::{Value, json};

const DIR: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/golden");

/// Structural equality; numbers within 1e-9 (relative for big values). Returns the first difference.
fn diff(a: &Value, b: &Value, path: &str) -> Option<String> {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x, y) = (x.as_f64().unwrap(), y.as_f64().unwrap());
            ((x - y).abs() > 1e-9 * x.abs().max(1.0)).then(|| format!("{path}: rust {x} vs ts {y}"))
        }
        (Value::Object(x), Value::Object(y)) => {
            let mut kx: Vec<_> = x.keys().collect();
            let mut ky: Vec<_> = y.keys().collect();
            kx.sort();
            ky.sort();
            if kx != ky {
                return Some(format!("{path}: keys rust {kx:?} vs ts {ky:?}"));
            }
            x.iter()
                .find_map(|(k, v)| diff(v, &y[k], &format!("{path}.{k}")))
        }
        (Value::Array(x), Value::Array(y)) => {
            if x.len() != y.len() {
                return Some(format!("{path}: len rust {} vs ts {}", x.len(), y.len()));
            }
            x.iter()
                .zip(y)
                .enumerate()
                .find_map(|(i, (a, b))| diff(a, b, &format!("{path}[{i}]")))
        }
        _ => (a != b).then(|| format!("{path}: rust {a} vs ts {b}")),
    }
}

fn run_case(name: &str) {
    let case: Value =
        serde_json::from_str(&std::fs::read_to_string(format!("{DIR}/{name}.case.json")).unwrap())
            .unwrap();
    let p = parse_procedure(&case["procedure"]).unwrap_or_else(|e| panic!("{name}: {e:?}"));
    let vo = (!case["vo"].is_null()).then(|| parse_voice_over(&case["vo"]).unwrap());
    let r = compile(
        &p,
        &Thresholds::default(),
        &CompileOptions {
            voice_over: vo.as_ref(),
        },
    );
    let exp = &case["expected"];
    let got_tl = serde_json::to_value(&r.timeline).unwrap();
    if let Some(d) = diff(&got_tl, &exp["timeline"], "timeline") {
        panic!("{name}: {d}");
    }
    let got_f = serde_json::to_value(&r.findings).unwrap();
    if let Some(d) = diff(&got_f, &exp["findings"], "findings") {
        panic!("{name}: {d}");
    }
    for (i, s) in exp["samples"].as_array().unwrap().iter().enumerate() {
        let t = s["t"].as_f64().unwrap();
        // the TS sample's t is already clamped; re-run from the unclamped time where it differs only by clamping
        let mut got = serde_json::to_value(evaluate(&r.timeline, t)).unwrap();
        got["procedureMinutes"] = json!(procedure_minutes_at(&r.timeline, t));
        if let Some(d) = diff(&got, s, &format!("samples[{i}]")) {
            panic!("{name}: {d}");
        }
    }
}

macro_rules! cases {
    ($($f:ident => $n:literal),* $(,)?) => { $( #[test] fn $f() { run_case($n); } )* };
}

cases! {
    sample => "sample", sample_vo => "sample-vo", two_block => "two-block", slings_short => "slings-short",
    over_swl => "over-swl", miss_target => "miss-target", below_seabed => "below-seabed",
    slew_landed => "slew-landed", bad_refs => "bad-refs", sail_rigged => "sail-rigged",
    lower_raises => "lower-raises", release_early => "release-early", pace_and_hold => "pace-and-hold",
    vo_stale_missing => "vo-stale-missing",
}

#[test]
fn invalid_inputs_fail_on_the_same_paths() {
    let rows: Value =
        serde_json::from_str(&std::fs::read_to_string(format!("{DIR}/invalid.json")).unwrap())
            .unwrap();
    for row in rows.as_array().unwrap() {
        let name = row["name"].as_str().unwrap();
        let got = parse_procedure(&row["procedure"]);
        assert_eq!(got.is_ok(), row["ok"].as_bool().unwrap(), "{name}");
        let mut paths: Vec<String> = got
            .err()
            .unwrap_or_default()
            .into_iter()
            .map(|i| i.path)
            .collect();
        paths.sort();
        paths.dedup();
        let want: Vec<String> = row["paths"]
            .as_array()
            .unwrap()
            .iter()
            .map(|p| p.as_str().unwrap().to_string())
            .collect();
        assert_eq!(paths, want, "{name}");
    }
}

#[test]
fn every_golden_file_has_a_test() {
    let n = std::fs::read_dir(DIR)
        .unwrap()
        .filter(|e| {
            e.as_ref()
                .unwrap()
                .file_name()
                .to_string_lossy()
                .ends_with(".case.json")
        })
        .count();
    assert_eq!(n, 14);
}
