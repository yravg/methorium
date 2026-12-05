//! Pacing: shot planning now; the pacing checks and gate (`src/core/pacing/checks.ts`,
//! `gate.ts`) are the next port (see docs/handoff/rust-blender.md).

pub mod plan;
pub mod text;
pub mod thresholds;

pub use thresholds::Thresholds;
