# 0005 · Export is gated by pacing verification

Status: proposed, 4 Dec 2026 (for Enrico to accept)

AI-made films often cut to the next shot before the viewer has read the caption or seen a motion finish, and cut the voice-over off near its end. Methorium films are read by people who act on them, so these faults are about correctness, not style. We decided that capture and export run pacing checks and stop on any error-level result: static checks on the plan before capture, then a verification pass on the rendered frames and audio before export. Only a named person can override, one exact error at a time with a reason, and the override is written into the report, the export manifest and the exported file's metadata.

## Considered options

- **Warnings only, shown in the editor.** Rejected: this is how the faults reach exports today. A warning nobody has to answer is not a control.
- **Static checks only.** Rejected: the plan can be right and the render wrong (a stalled capture, a clip trimmed in the mix, ambient motion at the cut). Only the render shows the pixels and the audio.
- **Auto-fix by trimming or speeding up audio, or shortening motions, to fit.** Rejected: it hides the fault and changes what the viewer hears and sees. Fixes change screen time (Pace, a Style hold), text or motion timing, and are offered as Proposals. Nothing is trimmed.
- **A blanket override flag.** Rejected: it would be used every time. An override names each error by rule and subject, with a reason of at least 15 characters and an approver.
- **Gate in the CLI only.** Rejected: the studio's export button would bypass it. The gate is a function in the pacing package and every export path calls it.

## Consequences

- Capture refuses to start on a static error unless an override is supplied, so a slow render is not spent on a plan that already fails.
- Verification needs `ffmpeg` and `ffprobe` at export. When they are missing or the file cannot be read, the run fails with an error that cannot be waived, instead of passing.
- Narration must have a measured length at export. Estimates are for preview only, so the speech adapter returns the audio file and its length.
- Several thresholds are our own defaults, because no published standard covers animation settle, pre-roll after a cut, or a per-subject allowance. They sit in one file with their basis marked and change only after the viewer test in the pacing spec.
- An approved Version carries its report. Approving a Version whose gate is `blocked` is refused.
- Reports are kept with each Version and appended to the dataset record.
- The cost is friction: an author who wants a fast cut gives the shot more time or writes down why not. That is intended.

## Built so far in this repository

Static checks (`checkPacing`), the thresholds, the export gate decision (`decideGate`, including the named-error override rules) and a shot planner that makes the sample pass. Narration with measured lengths comes from yravgVoiceOver (ADR 0009). Not built: render verification (`evaluateRender`, needs ffmpeg and ffprobe), the report builder with hashes, and the capture and export paths that would call the gate. Until those exist the viewer shows the gate status but nothing is gated.

Rules, formulas and sources: `pacing-spec.md` and `ref/` in the plan pack (`/workspace/eng-animation-pack/pacing/`, not part of this repository). The thresholds are in `src/core/pacing/thresholds.ts`.
