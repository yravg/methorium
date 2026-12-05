//! Link to the yravgVoiceOver standard (ADR 0009, `src/core/voiceover.ts`). Methorium does
//! not make speech: it writes the segments file `yravg-vo render` reads and reads back the
//! `manifest.json` render writes.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::fmt::js_num;
use crate::schema::{Issue, Procedure};
use crate::timeline::{Finding, Severity};

pub const VOICE_OVER_STANDARD_MAJOR: u64 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestItem {
    pub id: String,
    pub text: String,
    pub spoken: String,
    pub duration: f64,
}

#[derive(Debug, Clone)]
pub struct VoiceOverManifest {
    pub standard: String,
    pub profile_name: Option<String>,
    pub voice_id: Option<String>,
    pub lead_in: f64,
    pub items: Vec<ManifestItem>,
    /// The manifest as read, for passing through untouched.
    pub raw: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Segment {
    pub id: String,
    pub text: String,
}

/// The `{id, text}` list that `yravg-vo render` reads. Clip id = Step id.
pub fn voice_over_segments(p: &Procedure) -> Vec<Segment> {
    p.steps
        .iter()
        .map(|s| Segment {
            id: s.id.clone(),
            text: s.narration_text().to_string(),
        })
        .collect()
}

fn issue(path: &str, message: &str) -> Issue {
    Issue {
        path: path.into(),
        message: message.into(),
    }
}

/// Validate a parsed `manifest.json`. Never panics.
pub fn parse_voice_over(v: &Value) -> Result<VoiceOverManifest, Vec<Issue>> {
    let mut issues = vec![];
    let standard = v
        .get("standard")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let semver = standard.split('.').count() == 3
        && standard
            .split('.')
            .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()));
    if !semver {
        issues.push(issue("standard", "standard must be MAJOR.MINOR.PATCH"));
    }
    let profile = v.get("profile");
    if !profile.is_some_and(Value::is_object) {
        issues.push(issue("profile", "expected object"));
    }
    let lead_in = match profile
        .and_then(|p| p.get("encoding"))
        .and_then(|e| e.get("lead_in"))
    {
        None => 0.0,
        Some(x) => match x.as_f64() {
            Some(n) if n >= 0.0 => n,
            _ => {
                issues.push(issue("profile.encoding.lead_in", "expected number >= 0"));
                0.0
            }
        },
    };
    let mut items = vec![];
    match v.get("items").and_then(Value::as_array) {
        None => issues.push(issue("items", "expected array")),
        Some(a) if a.is_empty() => issues.push(issue(
            "items",
            "Too small: expected array to have >=1 items",
        )),
        Some(a) => {
            for (i, it) in a.iter().enumerate() {
                match serde_json::from_value::<ManifestItem>(it.clone()) {
                    Ok(m) if !m.id.is_empty() && m.duration > 0.0 => items.push(m),
                    _ => issues.push(issue(
                        &format!("items.{i}"),
                        "expected {id, text, spoken, duration > 0}",
                    )),
                }
            }
        }
    }
    if !issues.is_empty() {
        return Err(issues);
    }
    let major: u64 = standard
        .split('.')
        .next()
        .and_then(|m| m.parse().ok())
        .unwrap_or(0);
    if major != VOICE_OVER_STANDARD_MAJOR {
        return Err(vec![issue(
            "standard",
            &format!(
                "voice-over standard {standard} is not {VOICE_OVER_STANDARD_MAJOR}.x; re-render with a supported yravg-vo or update ADR 0009"
            ),
        )]);
    }
    let p = profile.unwrap();
    Ok(VoiceOverManifest {
        standard,
        profile_name: p.get("name").and_then(Value::as_str).map(Into::into),
        voice_id: p
            .get("voice")
            .and_then(|x| x.get("id"))
            .and_then(Value::as_str)
            .map(Into::into),
        lead_in,
        items,
        raw: v.clone(),
    })
}

#[derive(Debug, Clone)]
pub struct VoiceOverClip {
    pub id: String,
    pub text: String,
    pub spoken: String,
    pub clip_seconds: f64,
    pub lead_in: f64,
    pub speech_seconds: f64,
}

pub struct VoiceOverMatch {
    /// Clips by Step id. Only clips whose text matches the Step's current line.
    pub clips: HashMap<String, VoiceOverClip>,
    pub findings: Vec<Finding>,
}

/// Pair manifest clips with Steps. A stale clip would say the wrong words, so it is dropped
/// and reported as an error.
pub fn match_voice_over(p: &Procedure, m: &VoiceOverManifest) -> VoiceOverMatch {
    let lead_in = m.lead_in;
    let mut by_id: HashMap<&str, &ManifestItem> = HashMap::new();
    for it in &m.items {
        by_id.insert(&it.id, it); // last one wins, like new Map(entries)
    }
    let mut clips = HashMap::new();
    let mut findings = vec![];
    for step in &p.steps {
        let Some(it) = by_id.get(step.id.as_str()) else {
            findings.push(Finding::new(
                Severity::Warning,
                "voiceover-missing",
                Some(&step.id),
                format!(
                    "No voice-over clip for step {}; it plays silent. Re-render the segments file.",
                    step.id
                ),
            ));
            continue;
        };
        let expected = step.narration_text();
        if it.text != expected {
            findings.push(Finding::new(
                Severity::Error,
                "voiceover-stale",
                Some(&step.id),
                format!(
                    "Voice-over clip {} says \"{}\" but the step now reads \"{}\". Re-render it.",
                    step.id, it.text, expected
                ),
            ));
            continue;
        }
        // also catches NaN
        if it.duration.partial_cmp(&lead_in) != Some(std::cmp::Ordering::Greater) {
            findings.push(Finding::new(
                Severity::Error,
                "voiceover-empty",
                Some(&step.id),
                format!(
                    "Voice-over clip {} is {} s, no longer than its {} s lead-in.",
                    step.id,
                    js_num(it.duration),
                    js_num(lead_in)
                ),
            ));
            continue;
        }
        clips.insert(
            step.id.clone(),
            VoiceOverClip {
                id: it.id.clone(),
                text: it.text.clone(),
                spoken: it.spoken.clone(),
                clip_seconds: it.duration,
                lead_in,
                speech_seconds: it.duration - lead_in,
            },
        );
    }
    let step_ids: HashSet<&str> = p.steps.iter().map(|s| s.id.as_str()).collect();
    for it in &m.items {
        if !step_ids.contains(it.id.as_str()) {
            findings.push(Finding::new(
                Severity::Warning,
                "voiceover-unknown-clip",
                None,
                format!("Voice-over clip {} matches no step; it is ignored.", it.id),
            ));
        }
    }
    VoiceOverMatch { clips, findings }
}
