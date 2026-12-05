//! Shot planner (`src/core/pacing/plan.ts`).

use super::Thresholds;
use super::text::{Level, caption_reading_seconds};

pub struct StepTimingInput<'a> {
    pub caption: &'a str,
    pub motion_seconds: f64,
    pub hold_seconds: f64,
    pub outcome: bool,
    /// Measured speech of the Step's clip, first word to end, and when that first word comes.
    pub narration: Option<(f64, f64)>,
}

pub struct StepTiming {
    pub lead_in: f64,
    pub motion_seconds: f64,
    pub tail: f64,
    pub length: f64,
}

/// Adds screen time and never shortens a motion: lead-in, settle (or the author's hold if
/// longer), and enough length to read the caption and hear the whole voice-over with its tail.
pub fn plan_step_timing(input: &StepTimingInput, cfg: &Thresholds) -> StepTiming {
    let lead_in = cfg.pre_roll_seconds;
    let settle = if input.outcome {
        cfg.settle_outcome_seconds
    } else {
        cfg.settle_seconds
    };
    let tail = input.hold_seconds.max(settle);
    let reading = caption_reading_seconds(input.caption, cfg, Level::Target);
    let audio = match input.narration {
        None => 0.0,
        Some((seconds, start)) => start + seconds + cfg.voice_over_tail_seconds,
    };
    let length = (lead_in + input.motion_seconds + tail)
        .max(reading)
        .max(audio)
        .max(cfg.min_shot_seconds);
    StepTiming {
        lead_in,
        motion_seconds: input.motion_seconds,
        tail: length - lead_in - input.motion_seconds,
        length,
    }
}

/// How long a caption stays up in a shot. Text left up past `max_text_seconds` gets re-read,
/// so a long shot's caption comes down early, leaving at least the pause gap.
pub fn caption_window(start: f64, end: f64, cfg: &Thresholds) -> (f64, f64) {
    if end - start <= cfg.max_text_seconds {
        return (start, end);
    }
    let capped = start + cfg.max_text_seconds;
    (
        start,
        if end - capped < cfg.pause_gap_seconds {
            end - cfg.pause_gap_seconds
        } else {
            capped
        },
    )
}
