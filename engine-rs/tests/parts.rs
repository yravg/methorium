use methorium::parts::calculate;
use serde_json::json;

fn run(edits: serde_json::Value) -> Result<serde_json::Value, String> {
    let base: serde_json::Value =
        serde_json::from_str(include_str!("../../samples/jacket-lift.cad.json")).unwrap();
    let input = json!({"format":"methorium-parts-1","recipe":base,"edits":edits});
    calculate(&input.to_string()).map(|s| serde_json::from_str(&s).unwrap())
}

#[test]
fn invalid_targets_and_dimensions_are_rejected() {
    for edits in [
        json!({"leg-1":{"diameter":0.8,"wall":0.02}}),
        json!({"brace-1-1-a":{"diameter":0.8,"wall":0.4}}),
        json!({"brace-8-1-a":{"diameter":0.8,"wall":0.02}}),
        json!({"plate-2":{"side":1,"thickness":0.1}}),
        json!({"plate-1":{"side":7,"thickness":-1}}),
        json!({"plate-1":{"diameter":0.8,"wall":0.02}}),
    ] {
        assert!(run(edits).is_err());
    }
}

#[test]
fn two_explicit_edits_only_change_two_solids() {
    let a = run(json!({})).unwrap();
    let b = run(json!({"brace-1-1-a":{"diameter":0.8,"wall":0.032},
                        "plate-2":{"side":7,"thickness":0.06}}))
    .unwrap();
    assert_eq!(b["members"][5]["id"], "brace-1-1-a");
    assert_eq!(b["members"][5]["diameter"], 0.8);
    assert_eq!(b["plates"][1]["side"], 7.);
    assert_eq!(a["recipe"], b["recipe"]);
    for (key, index) in [("members", 5), ("plates", 1)] {
        for (i, part) in a[key].as_array().unwrap().iter().enumerate() {
            if i != index {
                assert_eq!(part, &b[key][i]);
            }
        }
    }
    assert!((a["mass"].as_f64().unwrap() - 713.260065286176).abs() < 1e-8);
    assert!(b["mass"].as_f64().unwrap() > 713.27);
    assert!(b["cog"]["z"].as_f64().unwrap() < 0.);
    assert_eq!(b["bounds"]["max"]["x"], 14.5);
}
