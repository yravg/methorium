//! Methorium engine. The Procedure is the single source of truth; the Timeline, the
//! SceneState at any time and the Blender bake are compiled from it. Pure: no clock,
//! no randomness, no I/O (the CLI in `src/bin` does the I/O).
//!
//! Ported from the TypeScript core in `src/core`; `tests/golden.rs` holds it to the same
//! output on the golden cases written by `tests/golden.test.ts` (ADR 0010).

pub mod bake;
pub mod cad;
pub mod compile;
pub mod evaluate;
pub mod fmt;
pub mod geometry;
pub mod lift;
mod linked;
pub mod pacing;
pub mod parts;
pub mod schema;
pub mod suspension;
pub mod timeline;
pub mod voiceover;

pub use compile::{CompileOptions, CompileResult, compile};
pub use evaluate::{SceneState, evaluate, procedure_minutes_at};
pub use linked::compile_linked;
pub use schema::{Procedure, parse_procedure};
pub use timeline::{Finding, Severity, Timeline};

/// Use the native linked compiler for browser-authored frames too. The host
/// still runs its pacing gate on the compiled timeline.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn build_procedure(input: &str) -> Result<String, String> {
    let job: serde_json::Value = serde_json::from_str(input).map_err(|e| e.to_string())?;
    let p = parse_procedure(&job["procedure"]).map_err(|_| "Invalid linked Procedure")?;
    let voice = job
        .get("voiceOver")
        .map(voiceover::parse_voice_over)
        .transpose()
        .map_err(|_| "Invalid narration manifest")?;
    let result = compile_linked(
        &p,
        job.get("cad"),
        job.get("sim"),
        &pacing::Thresholds::default(),
        &CompileOptions {
            voice_over: voice.as_ref(),
        },
    );
    serde_json::to_string(
        &serde_json::json!({"timeline": result.timeline, "findings":result.findings}),
    )
    .map_err(|e| e.to_string())
}
