//! Default thresholds; each value's source is in `src/core/pacing/thresholds.ts` and pacing-spec.md.

#[derive(Debug, Clone, Copy)]
pub struct Thresholds {
    pub min_text_seconds: f64,
    pub min_text_seconds_target: f64,
    pub max_text_seconds: f64,
    pub cps_error: f64,
    pub cps_warn: f64,
    pub seconds_per_word_error: f64,
    pub seconds_per_word_warn: f64,
    pub max_chars_per_line: f64,
    pub max_lines: f64,
    pub label_extra_seconds: f64,
    pub pause_gap_seconds: f64,
    pub min_gap_frames: f64,
    pub narration_sync_seconds: f64,
    pub narration_estimate_seconds_per_word: f64,
    pub tail_warn_seconds: f64,
    pub settle_seconds: f64,
    pub settle_outcome_seconds: f64,
    pub pre_roll_seconds: f64,
    pub narration_lead_in_seconds: f64,
    /// yravgVoiceOver STANDARD.md 3.4: scene = max(animation, narration + 0.7 s).
    pub voice_over_tail_seconds: f64,
    pub error_fraction: f64,
    pub min_motion_seconds: f64,
    pub complexity_seconds_per_extra_subject: f64,
    pub min_shot_seconds: f64,
}

impl Default for Thresholds {
    fn default() -> Self {
        Thresholds {
            min_text_seconds: 5.0 / 6.0,
            min_text_seconds_target: 1.0,
            max_text_seconds: 7.0,
            cps_error: 20.0,
            cps_warn: 17.0,
            seconds_per_word_error: 0.3,
            seconds_per_word_warn: 0.375,
            max_chars_per_line: 42.0,
            max_lines: 2.0,
            label_extra_seconds: 1.0,
            pause_gap_seconds: 0.5,
            min_gap_frames: 2.0,
            narration_sync_seconds: 1.5,
            narration_estimate_seconds_per_word: 0.375,
            tail_warn_seconds: 0.5,
            settle_seconds: 0.5,
            settle_outcome_seconds: 1.0,
            pre_roll_seconds: 0.5,
            narration_lead_in_seconds: 0.3,
            voice_over_tail_seconds: 0.7,
            error_fraction: 0.5,
            min_motion_seconds: 0.2,
            complexity_seconds_per_extra_subject: 0.25,
            min_shot_seconds: 1.5,
        }
    }
}
