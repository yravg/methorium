# Tilted jacket playback

## Continue prompt

> Resume yravg/Methorium on codex/tilted-lift-playback at a957f95 or later. Read AGENTS.md, this handoff and docs/adr/0014-linked-part-lift.md. Regenerate the paired bakes below and verify web and Blender playback. Next compare partial immersion against an independent tilted-waterline calculation, focusing on unequal mudmats. Preserve the original timeline, strict CAD and simulation pairing, support events and the distinction between dry screening and frame estimates. Run the app, Rust, browser and saved-scene checks below. Keep the sample fictional.

| Work | Status | Evidence |
| --- | --- | --- |
| Linked asymmetric screening | Done | 28165d0 and 2882e7d. [Previous handoff](linked-lift.md) |
| Motion and sling loads | Done for sample | a957f95. 294 TS tests, build, 30 Rust tests and strict Clippy passed. Checked CoG alignment, 24 m lines, deck and bed clearance, support transitions and 4,442 load and rigging frames against the TypeScript evaluator within 1e-8. |
| Viewer | Done | a957f95. Hosted and offline part checks and offline paired playback at 1440, 1024 and 390 px. Linked CLI, three lab widths, four Focus widths, six standard screenshots and 59 OCCT solids passed. Opened the saved review in a fresh offline CAD file and replayed the edit. |
| Blender | Done for sample | a957f95. Blender 5.3 Cycles CPU rendered both scenes at 24 and 50 s. Reopened both and checked poses, glyphs and suspended line attachments at 13 times in each. |
| Engineering validation | Open | No independent elastic rig, partial immersion or transient validation. No physical trial. No new FEA or CFD. |
| General CAD construction | Partial | a957f95. [Tutorial study](../product/palicad.md). Existing recipe, separate drafting studies and individual part editing. No conversion from sketch to linked member, arbitrary face editing, constraint solver or feature rebuild tree. |

## Try it

In CAD Focus pick brace-1-1-a → Edit part → 800 mm OD and 32 mm wall → Apply to part. Apply 7000 mm side and 60 mm thickness to Mudmat 2. Select Compare jackets → Play lifts, or Procedure → Compare lifts. For the same warning colours set Limit per sling to 225 t in Simulation. The original uses the same recipe and settings without individual overrides.

At 34 s the dry original reads 0° and 219.22 t per line. The edited jacket reads 0.281° with a 145 mm spread between mudmat underside centres. LP2 reads 229.11 t, falls to 208.93 t at 50 s, then reads zero on the bed. Tilt is true scale. The estimates follow the assumptions in ADR 0014.

On the uniform original, 2D draft → `C 0,0 2` → `EXT 3` gives a cylinder elevation and 37.70 m³. Verified offline. This is separate from structural geometry. If extending the tutorial workflow, start with a constrained two-node tubular brace, persistent ID, OD and wall. Require explicit insertion and agreement between Pali Ijo, OCCT and Rust before using it in Procedure.

## Reproduce

Use [part prerequisites](part-edit.md#run), Node 22+, Playwright Chromium, Blender 5.3, ffmpeg and an OCCT Python environment. Start with the branch dependencies installed via `npm ci`. The browser kernel and Rust Wasm must be regenerated together.

```sh
npm run cad:prepare
npm test
npm run build
npm run test:engine
cargo clippy --release --manifest-path engine-rs/Cargo.toml --all-targets -- -D warnings
cargo build --release --locked --manifest-path engine-rs/Cargo.toml --bin methorium
npm run test:parts
node scripts/test-linked-lift.mjs
npm run test:lab
node scripts/test-cad-focus.mjs
npm run screenshot
"$py" tests/test_part_export.py
out=$(mktemp -d)
seq=screenshots/parts/lift.seq.json
node scripts/cad/focus-demo.mjs "$out/CAD.html"
npm run test:parts -- "$out/CAD.html"
node scripts/cad/focus-demo.mjs "$out/Compare.html" --play-lifts
node scripts/bake-lift-pair.mjs "$seq" screenshots/parts/lift.review.json "$out/pair"
node scripts/test-lift-frames.mjs "$seq" "$out/pair"
node scripts/test-lift-playback.mjs "$out/Compare.html" "$out/pair"
node scripts/capture-lift-playback.mjs "$out/Compare.html" "$out/Lift.mp4"
for mode in paired wide; do
  set --
  if [ "$mode" = paired ]; then set -- --reference "$out/pair/original.json"; fi
  blender -b --factory-startup --python-exit-code 1 -P blender/methorium_render.py -- "$out/pair/edited.json" "$out/$mode" "$@" --blend --open-at 24 --engine cycles-cpu --res 1600x900 --samples 8 --stills 24,50
  blender -b "$out/$mode/scene.blend" --python-exit-code 1 -P scripts/check-lift-blend.py -- "$out/pair"
done
```

Local delivery is in `~/Documents/Methorium/Tilt-Playback-R00/`. Open Compare-lifts.html or extract Blender-lifts.zip. Jacket-lift.mp4 is the silent browser capture, 1,776 frames at 24 fps. Blender scenes have 2,221 keyed frames including the endpoint. No full Cycles movie, Metal, Safari, physical touch or fresh-machine setup checked. Existing Vite chunk warning and Blender use_nodes deprecation warnings remain. No merge or deployment.
