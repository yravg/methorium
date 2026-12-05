# 0009 · Voice-over comes from the yravg voice-over standard

Status: proposed, 5 Dec 2026 (for Enrico to accept)

Methorium films need narration that is natural, offline, the same voice and loudness in every film, and never cut off. Enrico already keeps that as a standard in `github.com/yravg/yravgVoiceOver` (STANDARD.md v1: Kokoro-82M, profile-driven voice, domain pronunciation lexicons, 0.25 s lead-in, −1 dBFS peak, a `manifest.json` with each clip's measured length, five web playback rules). We decided that Methorium does not synthesise speech. It writes the segments file that `yravg-vo render` reads and reads back the `manifest.json` it writes. Voice upgrades, new voices and pronunciation fixes happen in yravgVoiceOver and reach every Methorium film by re-rendering, with no Methorium change.

## How the link works

1. `npm run voiceover -- render <file.seq.json>` writes one `{id, text}` per Step (clip id = Step id, text = the Step's `narration`, else its title) and runs `yravg-vo render -p training -l engineering -l offshore-installation` into `public/vo/<procedure id>/`.
2. `parseVoiceOver` accepts a manifest of standard `1.x` only. Another major version is refused, because MAJOR in that standard means the voice changed.
3. `compile(procedure, cfg, { voiceOver })` pairs clips with Steps (`matchVoiceOver`). A clip whose text no longer matches its Step is stale and is dropped with an error (`voiceover-stale`): it would say the wrong words. A Step without a clip plays silent with a warning.
4. The shot planner lengthens a Step's shot so the first word comes `narrationLeadInSeconds` (0.3 s) after the cut and `voiceOverTailSeconds` (0.7 s) of the shot is left after the clip ends. That is yravgVoiceOver rule 3.4 (scene = max(animation, narration + 0.7 s)) and is stricter than the pacing gate's 0.5 s tail, so both pass. Motions are never shortened.
5. The pacing plan gets measured narration (`durationSource: "measured"`), so ADR 0005's narration checks run on real lengths.
6. The viewer loads `vo/<procedure id>/manifest.json` if present and plays clips with one media element, seeking only on entry into a clip or on a user jump, never while a clip plays, and never stopping a clip early (the media clock can lag the film clock by a few frames; the 0.7 s tail absorbs it).

## Considered options

- **Call a TTS API from Methorium.** Rejected: a second voice stack drifts from the standard, needs keys, and sends procedure text off the machine.
- **Vendor yravgVoiceOver code into Methorium.** Rejected: Methorium is public under Apache-2.0 and yravgVoiceOver is private with no licence file. The link is a file contract, so no code crosses. Playback in `src/viewer/narration.ts` is re-implemented from the published rules.
- **Fit audio to the shot (speed up or trim).** Rejected by ADR 0005: fixes add screen time, never cut what the viewer hears.

## Consequences

- Rendering needs Python 3.10+, `ffmpeg` and the Kokoro model files (`yravg-vo fetch`, about 350 MB from GitHub releases). Methorium's own tests do not need them; they use manifests in the standard's shape.
- Generated audio lives in `public/vo/` and is not committed.
- Offshore and lifting terms (SWL, HLV, DP2, SPMT, LAT, ROV, splash zone figures) are pronounced through yravgVoiceOver's `offshore-installation` lexicon. A mispronunciation is fixed there, never by changing a Step's text.
- Any other engine can stand in if it writes the same `manifest.json` shape (`standard`, `profile.encoding.lead_in`, `items[{id, text, spoken, duration}]`).
- A stale or empty clip is a compile error. The viewer's pacing badge does not yet show compile errors; the export path (not built) must check both.

## Not built yet

Per-word timestamps for caption highlighting (on the yravgVoiceOver roadmap), sound effects through Web Audio, a speed control (`playbackRate`), render verification of the mixed audio (ADR 0005 `verify-*` rules) and an Indonesian voice profile.
