# Linked lift and jacket comparison

For animated tilt and live line estimates see [tilt playback](tilt-playback.md), which supersedes this branch’s level playback.

## Continue prompt

> Resume yravg/Methorium on codex/linked-part-lift at 28165d0 or later. Read AGENTS.md, this handoff and docs/adr/0014-linked-part-lift.md. Regenerate the Wasm tools, run the checks here, then verify the same two edits against an independent four-line elastic reference including line-length errors before widening the model. Preserve strict manifest pairing and the original Procedure timing. Keep stale external fields disabled. Fictional screening only.

| Work | Status | Evidence |
|---|---|---|
| Branch integration | Done | c4ed191 joins part editing 069d0e5 with live comparison 80f8e8d. Default app layout retained. |
| Rust lift and linked checks | Done for fixture | 28165d0. 29 Rust tests and strict Clippy. Force magnitude and direction, symmetric limit, single and combined edits, cancelled support, uplift, mismatched equal masses and modified fields. Native CLI read the actual browser downloads and agreed within 1e-8 on reported loads. |
| Viewer and comparison | Done | 28165d0. 292 app tests, production build, lab at three widths, Focus at four and six standard screenshots. Hosted and offline part suite at 1440/1024/390 including reimport, stale review, URL restoration, undo and redo. Offline comparison in Mac Chrome at 1600/1024/390, synchronized orbit and a further 6500 mm side edit reached Procedure at 724.3 t and 0.206°. |
| Exchange and still | Done for fixture | 28165d0. Three Python tests, 59 OCCT solids, per-part STEP and full edited manifest. Blender 5.3 CPU rendered 34 s from 2,221 baked frames. Metal attempt stalled and was stopped. No full film rendered. |
| Broader use | Open | No elastic rig verification, measured trial, dynamic attitude, new FEA or CFD, edited drawing generation, Safari, physical touch hardware, merge to main or deployment. |

## Reproduce

Use the [part build prerequisites](part-edit.md#run), including the OCCT Python interpreter in `py`. Tested with Rust 1.99.1, wasm-bindgen 0.2.130, Dart 3.14.5 and Node 26.13.0. Build both generated modules together. A plain build without the preparation step lacks part editing and linked lift support.

```sh
npm ci
npm run cad:prepare
npm test
npm run build
npm run test:engine
cargo clippy --release --manifest-path engine-rs/Cargo.toml --all-targets -- -D warnings
cargo build --release --locked --manifest-path engine-rs/Cargo.toml --bin methorium
node scripts/test-cad-focus.mjs
npm run test:lab
npm run test:parts
node scripts/test-linked-lift.mjs
"$py" tests/test_solids.py
"$py" tests/test_part_export.py
out=$(mktemp -d)
node scripts/cad/focus-demo.mjs "$out/Methorium-CAD.html"
npm run test:parts -- "$out/Methorium-CAD.html"
node scripts/cad/focus-demo.mjs "$out/Compare-jackets.html" --edited-jacket
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run screenshot
f=screenshots/parts/lift
engine-rs/target/release/methorium check "$f.seq.json" --cad "$f.cad.json" --sim "$f.sim.json"
"$py" scripts/cad/solid.py "$f.cad.json" --out "$out/OCCT"
npm run render:blender -- "$f.seq.json" --cad "$f.cad.json" --sim "$f.sim.json" --engine cycles-cpu --res 1280x720 --samples 5 --stills 34 --out "$out/render"
```

Run sequentially because browser runs share screenshots/parts. The linked test emits lift-results.json. Existing large Vite chunk, unused wasm-bindgen fallback URL and Blender material deprecation warnings remain. The previous upstream Git checkout, SDK and Python environment are under the sibling Methorium/.reanimate/ijo directory. They are optional with the normal toolchain. No external code or generated demo files tracked.

## Try it

Use `npm run dev` with `/?mode=cad&focus=1`. Select brace-1-1-a, **Edit part**, enter 800 and 32 mm, then **Apply to part**. Select Mudmat 2 and apply 7000 and 60 mm. Use **Compare jackets**, **Simulation** or **Procedure** directly. Review files retain the settings and edits together. Part files carry only geometry. The comparison holds screening settings fixed. The pin in Simulation is a separate session baseline.

At DAF 1.15 and 1.2 m/s, peak sling demand goes from 219.22 t to 229.11 t at LP2. Set the test threshold to 225 t to see five advisories at steps 3, 5, 6, 7 and 8. The normal 450 t threshold stays unchanged. Tilt is an equilibrium estimate. The prescribed level path remains unchanged. The overlay distinguishes factored steel from the suspended mass including rigging.

Local artifacts are in ~/Documents/Methorium/Linked-Lift-R00/. Compare-jackets.html opens the 225 t comparison. Methorium-CAD.html starts fresh. Jacket-results.zip contains manifests, the original and edited totals, OCCT exports, individual parts and screenshots. These are reproducible using the commands above and the two edits. Keep the solver in screening scope pending independent validation. Implementation difficulty 8.0/10 due to the four-sling load-sharing assumption, separate support cases and cross-runtime provenance.
