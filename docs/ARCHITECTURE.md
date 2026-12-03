# Architecture

Structure and data flow. Terms are defined in `GLOSSARY.md`; invariants are in `DOMAIN_MODEL.md`. This file is a proposal until Enrico accepts it.

## Data flow

```
samples/*.seq.json          the only file people or AI edit
   │  parseProcedure()      zod schema, strict, returns issues instead of throwing
   ▼
Procedure (typed)
   │  compile()             pure; Findings for domain problems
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
| `src/render/` | parametric three.js builders (`assets.ts`), style presets (`styles.ts`), scene assembly and `apply` (`scene.ts`) | `three`, `src/core` |
| `src/viewer/` | Vite page: playback, scrubber, captions, HUD, labels, findings, style switch; exposes `window.methorium.renderAt(t)` | everything above |
| `samples/` | fictional step files | none |
| `tests/` | vitest suites run in Node | `src/core` |
| `scripts/` | headless capture with playwright-core against `vite preview` | built `dist/` |

## Tracks

| Track | Kind | Meaning |
|---|---|---|
| `<crane>.slew` | scalar, deg | absolute slew angle |
| `<crane>.hookElevation` | scalar, m | hook elevation above MSL |
| `<barge>.x`, `<barge>.z` | scalar, m | plan position |
| `<load>.support` | discrete | carrier offset, hook offset, or fixed pose |
| `<rigging>.rigging` | discrete | hanging from hook, or hook to Load |

A hanging Load has no position track of its own. `evaluate` derives its pose from the hook and the slew, so a slew moves it on a true arc rather than a chord.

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

Procedure editor, Proposals and the AI helper (model and provider setup to follow Spekin), shots and camera moves, the Realistic offshore, Sheet to space and Presentation styles, video export, the Blender bridge. See the plan pack for the order.
