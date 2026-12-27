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
