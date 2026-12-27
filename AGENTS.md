# AGENTS.md

Methorium compiles installation procedures (`*.seq.json`) into animations: a three.js viewer for review and a Blender-rendered film. The Procedure is the single source of truth; the timeline, viewer and film are compiled from it. The engine is moving to Rust (`engine-rs/`, ADR 0010); the TypeScript core in `src/core` is the reference until the port is done.

## Read first
- For Build mode and reversible draft history read [the jacket construction handoff](docs/handoff/jacket-build.md). Run `npm run cad:prepare`, build the Rust CLI and app, then `node scripts/test-build-mode.mjs`. Use `node scripts/test-build-history.mjs <offline-build.html>` for saved revisions. Preserve the drawn connections through Pali Ijo part checks, OCCT export and the Rust lift and Procedure.
- For jacket motion start with [tilt playback](docs/handoff/tilt-playback.md). After preparing the linked CAD tools, use Compare jackets → Play lifts. Check both bakes with `node scripts/test-lift-frames.mjs <seq> <pair-dir>`. Keep Rust in charge of the depth profile.
- For linked part edits, start with [the lift handoff](docs/handoff/linked-lift.md). Prepare with `npm run cad:prepare`, then build and run `npm run test:parts` and `node scripts/test-linked-lift.mjs`. Pali Ijo handles parts, Rust verifies the lift, OCCT exports assemblies. Keep unsupported solver results out.
- For live design comparison on `codex/live-design-comparison`, read [the comparison handoff](docs/handoff/design-comparison.md). Use `/?mode=sim` and Screening.
- For CAD Focus and the isolated Pali Ijo experiment, start with [the CAD handoff](docs/handoff/cad-focus.md). Open `/?mode=cad&focus=1` and run `node scripts/test-cad-focus.mjs` after building. Keep assembly exchange on OCCT.
- For the PaliCAD product study on `codex/palicad-study`, start with [the handoff](docs/handoff/palicad.md). The saved review workflow is proposed. Application code is unchanged.
- `docs/GLOSSARY.md`: what each term means. Use these words in code, UI and commits.
- `docs/DOMAIN_MODEL.md`: how the terms relate and which invariants hold.
- `docs/ARCHITECTURE.md`: modules, data flow, boundaries.
- `docs/CODING_STANDARDS.md`: how this repo implements the model.
- `docs/adr/`: decisions; 0005 makes pacing errors block export, 0009 takes the voice-over from yravgVoiceOver, 0010 moves the engine to Rust with Blender as the film renderer.
- `docs/handoff/rust-blender.md`: current work, continue prompt, open decisions. Read it first when resuming. Older topic: `docs/handoff/voiceover.md`.
Each topic lives in one file. If a doc is wrong, fix that doc; do not restate it elsewhere.

## Prove your work
- `npm test`: schema, compiler, evaluator and boundary tests.
- `npm run build`: strict type check and production build.
- `npm run screenshot` after `npm run build`: headless frames in `screenshots/` for visual review.
- `npm run voiceover -- render <file.seq.json>`: narration via `yravg-vo` (needs Python 3.10+, ffmpeg, the Kokoro model). Not needed for tests.
- `npm run test:engine`: the Rust engine against the golden cases (`UPDATE_GOLDEN=1 npm test` rewrites them from the TypeScript core). In `engine-rs/` also run `cargo clippy --release --all-targets -- -D warnings`.
- `npm run render:blender -- <file.seq.json> [--stills t,t]`: bake in Rust, render in Blender, encode with ffmpeg into `renders/<id>/` (needs Blender 5.3+ and ffmpeg).
There is no CI yet. Run both commands before you commit and name the result in the commit body (`Evidence: npm test 137/137, npm run build ok`).

## Boundaries
- `src/core` imports neither three.js nor DOM code, and uses no clock or randomness. `tests/boundaries.test.ts` enforces this.
- Renderers apply `SceneState` (three.js) or the baked frames (Blender, `blender/methorium_render.py`); they hold no procedure logic.
- AI paths, when added, return Procedure patches plus an assumptions list. Nothing else.
- A new action or asset comes with its schema, compile rule, evaluate rule, tests and a render builder, in TypeScript and in `engine-rs/` (with a golden case) until the TypeScript core is retired.

## Voice-over
Speech comes only from github.com/yravg/yravgVoiceOver through its `manifest.json` (ADR 0009). Fix pronunciation in its lexicons, never in a Step's text. Do not copy its code here: it is private and unlicensed.

## Clean room
Do not add code, models, textures, footage, fonts or captions from reference films, studios or third-party demo kits. Re-implement techniques from our own notes.

## Data
Samples are fictional and say so. Never commit a real company's procedures, drawings, vessel names, client names or project data.

## When you are corrected
Turn the correction into a check (test, schema rule, type) the same day. Prefer that over more prose here.
