//! Reading time (`src/core/pacing/text.ts`).

use super::Thresholds;

pub fn count_chars(text: &str) -> usize {
    text.replace("\r\n", "").replace('\n', "").chars().count()
}

pub fn count_words(text: &str) -> usize {
    text.split_whitespace()
        .filter(|w| w.chars().any(char::is_alphanumeric))
        .count()
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Level {
    Floor,
    Target,
}

/// Seconds a viewer needs to read a caption (role "caption", no author extra time).
pub fn caption_reading_seconds(text: &str, cfg: &Thresholds, level: Level) -> f64 {
    let chars = count_chars(text) as f64;
    let words = count_words(text) as f64;
    let (cps, spw, min) = match level {
        Level::Floor => (
            cfg.cps_error,
            cfg.seconds_per_word_error,
            cfg.min_text_seconds,
        ),
        Level::Target => (
            cfg.cps_warn,
            cfg.seconds_per_word_warn,
            cfg.min_text_seconds_target,
        ),
    };
    min.max(chars / cps).max(words * spw)
}
