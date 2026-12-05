# Handoff: Rust engine and Blender film

## Continue prompt

```
Repo: github.com/yravg/methorium, local ~/Developer/github/yravg/Methorium, branch main.
Read first: AGENTS.md, docs/adr/0010-rust-engine-blender-renderer.md, this file.
State: engine-rs/ ports schema, compile, evaluate and voice-over matching from src/core and matches the
TypeScript on 14 golden cases + 8 invalid inputs. `methorium bake` + blender/methorium_render.py render the
sample to renders/sample-jacket-lift/sample-jacket-lift.mp4 (1920x1080, 30 fps, captions, Kokoro voice).
Next step: port the pacing checks and gate (src/core/pacing/checks.ts, dwell.ts, gate.ts, types.ts) to
engine-rs/src/pacing/, add their results to the golden cases (tests/golden.test.ts writes `pacing`), and make
`methorium bake` refuse to bake when the gate fails (ADR 0005).
Checks that must pass: npm test (166/166), npm run build, npm run test:engine (16/16),
cargo clippy --release --all-targets -- -D warnings (in engine-rs), and a render:
  npm run render:blender -- samples/jacket-lift.seq.json --stills 12,45,62,79   (about 10 s)
```

## Status

| Item | State | Evidence |
|---|---|---|
| Golden cases from the TypeScript core (`tests/golden.test.ts` -> `engine-rs/tests/golden/`) | done | 14 cases, 8 invalid inputs; the test fails if a file is stale |
| Rust schema checks with dotted issue paths | done | `invalid_inputs_fail_on_the_same_paths` |
| Rust compile (tracks, findings with byte-equal messages, shot planner, captions, narration) | done | 14 golden tests |
| Rust evaluate + procedure clock | done | every golden case compares about 110 sampled scenes |
| Voice-over manifest parse and match | done | `sample-vo`, `vo-stale-missing` |
| `methorium check / compile / segments / bake` CLI | done | sample bakes 2,422 frames in 0.3 s |
| Blender script: meshes from params, poses keyed per frame, sky, sun, water, seabed, target box, captions and step HUD | done | stills and film in `renders/` (not committed) |
| `npm run render:blender` (cargo build, bake, Blender, ffmpeg with narration) | done | see "Render evidence" |
| Pacing checks and gate in Rust | open | next step |
| Viewer on the Rust engine via WebAssembly; retire `src/core` | open | after the pacing port |
| Shot system (camera cuts and moves per Step, close-ups for attach and set-down) | open | today one fixed camera frames the whole film |

## Render evidence (5 Dec 2026, Mac mini M5 Pro)

- Blender 5.3.0, EEVEE, Metal GPU. Stills at 1600x900: about 0.7 s a frame.
- Full film: see the commit body that adds this file for frame count, time and file size.

## Open decisions

1. **Accept ADR 0010** (proposed).
2. **EEVEE or Cycles for the delivered film.** EEVEE is about 0.7 s a frame; Cycles (`--engine cycles --samples 64`) gives truer light and shadows under water, at several seconds a frame. Recommend EEVEE for review cuts and Cycles for the client film.

## Known limits

- The water is a flat translucent plane; there is no wave motion or underwater fog yet.
- Hull shapes are boxes (parametric, no model files), as in the viewer.
- `methorium bake` writes the bundle even when a Finding is an error, and exits 1; `render-blender.mjs` stops there.

## How to view without Claude

Everything is in the repo: `npm run render:blender -- samples/jacket-lift.seq.json` writes the MP4 to `renders/<procedure id>/`. To open the scene itself, run step 3 of `scripts/render-blender.mjs` by hand with `--blend --stills 0`; it saves `scene.blend` next to the bundle.
