//! Compiled Timeline types (`src/core/timeline.ts`). Field names serialise in camelCase so the
//! JSON matches the TypeScript output.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::schema::{Actor, Site};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Ease {
    #[serde(rename = "linear")]
    Linear,
    #[serde(rename = "inOut")]
    InOut,
    #[serde(rename = "step")]
    Step,
}

impl Ease {
    /// The only easing functions motion may use. Input and output are 0..1.
    pub fn apply(self, u: f64) -> f64 {
        match self {
            Ease::Linear => u,
            Ease::InOut => {
                if u < 0.5 {
                    2.0 * u * u
                } else {
                    1.0 - (-2.0 * u + 2.0).powi(2) / 2.0
                }
            }
            Ease::Step => {
                if u < 1.0 {
                    0.0
                } else {
                    1.0
                }
            }
        }
    }
}

pub fn clamp01(u: f64) -> f64 {
    u.clamp(0.0, 1.0)
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct ScalarKey {
    pub t: f64,
    pub v: f64,
    /// Easing of the segment that ends at this key.
    pub ease: Ease,
}

/// Where a load is held. The renderer never decides this; the compiler does.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode")]
pub enum LoadSupport {
    #[serde(rename = "carrier", rename_all = "camelCase")]
    Carrier {
        carrier: String,
        dx: f64,
        dz: f64,
        y: f64,
        yaw_offset: f64,
    },
    #[serde(rename = "hook", rename_all = "camelCase")]
    Hook {
        crane: String,
        below: f64,
        yaw_offset: f64,
    },
    #[serde(rename = "fixed")]
    Fixed { x: f64, y: f64, z: f64, yaw: f64 },
}

impl LoadSupport {
    pub fn mode(&self) -> &'static str {
        match self {
            LoadSupport::Carrier { .. } => "carrier",
            LoadSupport::Hook { .. } => "hook",
            LoadSupport::Fixed { .. } => "fixed",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode")]
pub enum RiggingState {
    #[serde(rename = "hook")]
    Hook { crane: String },
    #[serde(rename = "load")]
    Load { crane: String, load: String },
}

impl RiggingState {
    pub fn crane(&self) -> &str {
        match self {
            RiggingState::Hook { crane } | RiggingState::Load { crane, .. } => crane,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscreteKey<V> {
    pub t: f64,
    pub v: V,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum Track {
    #[serde(rename = "scalar")]
    Scalar { unit: String, keys: Vec<ScalarKey> },
    #[serde(rename = "support")]
    Support { keys: Vec<DiscreteKey<LoadSupport>> },
    #[serde(rename = "rigging")]
    Rigging {
        keys: Vec<DiscreteKey<RiggingState>>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimedStep {
    pub id: String,
    pub index: usize,
    pub title: String,
    pub action: String,
    pub actor: String,
    /// Shot start and end on the screen clock.
    pub start: f64,
    pub end: f64,
    /// The motion runs from motionStart to motionEnd; the shot holds still before and after.
    pub motion_start: f64,
    pub motion_end: f64,
    /// End of the author's hoist hold, if any (equals motionEnd otherwise).
    pub hold_end: f64,
    /// The end state of the motion is the point of the step; it gets the longer settle.
    pub outcome: bool,
    pub proc_start: f64,
    pub proc_motion_end: f64,
    pub proc_end: f64,
}

/// A voice-over clip placed on the timeline (ADR 0009).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimedNarration {
    pub step_id: String,
    /// Clip file name without folder, as yravg-vo writes it: `<id>.mp3`.
    pub clip: String,
    pub text: String,
    pub spoken: String,
    /// When the clip starts playing (its lead-in silence first).
    pub clip_start: f64,
    pub clip_seconds: f64,
    /// When the first word is heard.
    pub speech_start: f64,
    pub speech_seconds: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Caption {
    pub step_id: String,
    pub start: f64,
    pub end: f64,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
    Info,
}

/// A domain check result. A visual aid for review, not an engineering check.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Finding {
    pub severity: Severity,
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub step_id: Option<String>,
    pub message: String,
}

impl Finding {
    pub fn new(severity: Severity, code: &str, step_id: Option<&str>, message: String) -> Self {
        Finding {
            severity,
            code: code.into(),
            step_id: step_id.map(Into::into),
            message,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Timeline {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suspension: Option<crate::suspension::Suspension>,
    pub procedure_id: String,
    pub title: String,
    pub library_version: String,
    pub duration: f64,
    pub procedure_duration: f64,
    pub site: Site,
    pub actors: IndexMap<String, Actor>,
    pub assumed: Vec<String>,
    pub steps: Vec<TimedStep>,
    pub captions: Vec<Caption>,
    /// Voice-over clips, one per narrated Step. Empty when no voice-over is linked.
    pub narration: Vec<TimedNarration>,
    pub tracks: IndexMap<String, Track>,
}

pub const LIBRARY_VERSION: &str = "0.1.0";
