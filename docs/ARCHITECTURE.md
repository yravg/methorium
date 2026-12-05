# Architecture

Structure and data flow. Terms are defined in `GLOSSARY.md`; invariants are in `DOMAIN_MODEL.md`. This file is a proposal until Enrico accepts it.

## Data flow

```
samples/*.seq.json          the only file people or AI edit
   │  parseProcedure()      zod schema, strict, returns issues instead of throwing
   ▼
Procedure (typed) ──► voiceOverSegments() ──► yravg-vo render ──► public/vo/<id>/manifest.json + *.mp3
   │                                                                   │ parseVoiceOver()
   │  compile(procedure, cfg, { voiceOver })  ◄────────────────────────┘             pure; Findings for domain problems
   │    shot planner        lead-in, motion, settle, reading time, voice-over clip per Step
   │    checkPacing()       Pacing results on the planned Shots
   ▼
Timeline                    timed Steps, Captions, Tracks per Actor
   │  evaluate(t)           pure lookup with easing
   ▼
SceneState                  hook, slew, barge position, Load pose and Support, sling ends
   │  SceneView.apply()     moves prebuilt three.js objects; no procedure logic
   ▼
three.js frame              Style decides camera, colours, lines, lights
```

## Modules

| Path | Holds | May import |
|---|---|---|
| `src/core/` | schema, units, easing, geometry, asset action list, compile, evaluate | `zod` only |
| `src/core/voiceover.ts` | voice-over manifest schema, segments, clip matching (ADR 0009) | `zod`, `src/core` |
| `src/core/pacing/` | thresholds, shot planner and pacing plan (`plan.ts`), static checks (`checks.ts`), export gate (`gate.ts`) | `src/core` only |
| `src/render/` | parametric three.js builders (`assets.ts`), style presets (`styles.ts`), scene assembly and `apply` (`scene.ts`) | `three`, `src/core` |
| `src/viewer/` | Vite page: playback, scrubber, captions, HUD, labels, findings, style switch; exposes `window.methorium.renderAt(t)` | everything above |
| `samples/` | fictional step files | none |
| `tests/` | vitest suites run in Node | `src/core` |
| `scripts/` | headless capture with playwright-core against `vite preview`; `voiceover.mjs` writes segments and runs `yravg-vo` | built `dist/`, the step file |

## Tracks

| Track | Kind | Meaning |
|---|---|---|
| `<crane>.slew` | scalar, deg | absolute slew angle |
| `<crane>.hookElevation` | scalar, m | hook elevation above MSL |
| `<barge>.x`, `<barge>.z` | scalar, m | plan position |
| `<load>.support` | discrete | carrier offset, hook offset, or fixed pose |
| `<rigging>.rigging` | discrete | hanging from hook, or hook to Load |

A hanging Load has no position track of its own. `evaluate` derives its pose from the hook and the slew, so a slew moves it on a true arc rather than a chord.

## Pacing

Decision: ADR 0005. Rules, formulas and sources are in the plan pack's `pacing-spec.md`; this section says where they sit here.

1. `compile` lays each Step out as a Shot: **lead-in** (0.5 s) before the motion, the **motion** at the Step's Pace, then **settle** (0.5 s, or 1 s for attach, set-down and release; a longer hoist Hold replaces it). The Shot is also stretched to the caption's reading time and a 1.5 s minimum. This adds screen time and trims nothing.
2. A caption stays up for the whole Shot, or 7 s if the Shot is longer, leaving at least 0.5 s before the next caption.
3. `buildPacingPlan(timeline)` derives a `PacingPlan` (one shot and one motion per Step, captions as texts, measured narration from the voice-over clips when one is linked). `checkPacing(plan)` returns the Pacing results, which `compile` returns next to the Findings. Actor labels and the HUD are persistent identification, not timed text, and are not in the plan.
4. `decideGate(results, override?)` gives `pass`, `overridden` or `blocked`. The viewer shows the results and the status beside the Findings.
5. With one fixed camera there are no camera moves and no transitions yet, so a Shot boundary is a caption change. Camera moves, dissolves and narration come with the shot system and the speech adapter; the plan already has fields for them.

Not built: render verification (needs ffmpeg and ffprobe on rendered frames and audio), the hashed report, and the capture and export paths that must call the gate. ADR 0005 requires every export path to call it when they exist.

## Voice-over

Decision: ADR 0009. Methorium writes the segments, `yravg-vo` renders, Methorium reads `manifest.json`. When a clip is linked, a Step's shot is at least `0.3 s + speech + 0.7 s` long: the first word 0.3 s after the cut (the clip starts its own 0.25 s lead-in earlier), and 0.7 s after the clip ends. `TimedNarration` on the Timeline holds when each clip and its first word start. `src/viewer/narration.ts` plays them with one media element, seeks only on entry or a user jump, and never stops a clip early.

## Rust engine and Blender film

ADR 0010. `engine-rs/` is the Rust port of `src/core` (schema, compile, evaluate, voice-over; pacing checks next). `methorium bake` evaluates every frame and writes a `methorium-bake/1` bundle; `blender/methorium_render.py` builds meshes from actor params and keys those poses, draws captions in front of the camera, and renders; `scripts/render-blender.mjs` runs bake, Blender and ffmpeg (narration mixed at each clip's `clipStart`). `tests/golden.test.ts` keeps the two engines equal.

## Determinism

`compile` and `evaluate` use no clock, randomness or IO (checked by `tests/boundaries.test.ts`). The viewer's `renderAt(t)` depends only on t, the Timeline and the Style, so capture of the same procedure and style gives the same frames. Playback timing (`requestAnimationFrame`) lives only in the viewer.

## Stack

| Concern | Choice |
|---|---|
| Language | TypeScript, strict. Rust only later, as WASM, for hot paths proven by a benchmark. |
| Schema | zod 4 |
| 3D | three.js r187, WebGLRenderer, orthographic camera for the isometric presets |
| Viewer build | Vite |
| Tests | vitest in Node |
| Capture | playwright-core with a local Chrome; FFmpeg encoding comes later |

## Not built yet

Render verification and the export gate wiring, per-word caption timing and sound effects, Procedure editor, Proposals and the AI helper (model and provider setup to follow Spekin), shots and camera moves, the Realistic offshore, Sheet to space and Presentation styles, video export, the Blender bridge. See the plan pack for the order.
