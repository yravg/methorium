# Build a four-leg jacket

## Continue prompt

> Resume yravg/Methorium at codex/jacket-build, 9d8ae18 or later. Read AGENTS.md, this file, src/viewer/lab/buildHistory.ts, buildModel.ts and engine-rs/src/parts.rs. Reproduce the history, hosted, standalone and OCCT tests below. The A1 to B3 diagonal spans two equal bays. Next test an explicit intermediate elevation on that fixture before extending the linked model to nonuniform levels. Keep old node numbers stable on import, preserve the existing sample, and reject ambiguous node migrations. Pali Ijo checks solids, OCCT handles assemblies, Rust resolves the drawn topology, screens the lift and compiles the Procedure. Keep the fictional screening boundary and pacing gate.

| Area | State | Revision and evidence |
| --- | --- | --- |
| Reversible draft history | Done | 9d8ae18. 299 app and 31 Rust tests, production build and strict Clippy passed. Chromium history at 1440 and 390 px. Existing Build smoke tests at 1440, 1024 and 390 hosted and offline. Saved after Undo, restored Redo, rejected a corrupted future snapshot, checked the active draft and replayed two revisions via Pali Ijo, native Rust and OCCT. |
| Drawing and editing | Done | b78b1b3. New frame, point picks, OD and wall, repeated rings and X braces, plate extrusion, undo and redo, delete, reopen, URL restoration and corrupted import. Chromium hosted and standalone at 1440, 1024 and 390 px. Manual browser check selected B1 → A2 by ray and rejected disconnected legs. |
| Geometry and lift | Done for sample | b78b1b3. Rust test initially failed on the new frame record. Now 31 Rust tests and strict Clippy pass. Pali Ijo verifies 35 solids on Apply. Rust gives 619.396882 t gross steel, 0.517° dry tilt and LP2 at 198.14 t. Re-edited A1 → B2 from 800 to 880 mm in Focus and checked Undo, Redo, 621.135 t and 0.548° in Procedure. |
| Assembly | Done locally | b78b1b3. OCCT 7.9.3.1.1 adapter. Browser export returned STEP, BREP, GLB and manifest. Reopened 35 valid steel solids from STEP and matched gross volume and centroid. Rejected changed member list and unrelated request origin. Prior three adapter tests passed. |
| Playback and regression | Done for sample | b78b1b3 on d69e529. 296 app tests, production build, parts, linked lift, lab, Focus and six standard screenshots passed. Both 2,221-frame native bakes matched the TS evaluator. Blender 5.3 rendered 34 s and reopened the paired scene with 13 poses and line checks per side. |
| Wider validation | Open | No physical touchscreen, Safari, fresh installation, Finder launch or full Cycles movie check. Vite large chunks, worker glue import.meta and Blender deprecation warnings remain. Local host has no optional narration file. No release or main merge. |

## Use

Open CAD & drafting → Build. The translucent guide starts with zero placed members. Create four legs. Pick A1 and B2, enter OD and wall in mm or drag the OD handle, then Add brace. Add level rings and Add X braces preserve placed members. On Mudmat choose one foot or all four and drag or enter thickness, then Extrude mudmat. The Parts list and model select the same removable items. Save draft keeps incomplete geometry. Apply to CAD checks the solids, changes the design and enables the same Simulation and Procedure as a Focus edit. Files → Save review keeps the applied geometry with the screening settings.

The browser fixture is 40 m high, base 21 × 22 m, top 12 × 12 m and three levels. It has a custom A1 → B2 tube at 800 × 32 mm, all rings and face diagonals except C1 → D2, and B1 plate 7000 × 60 mm. There are four legs, 27 drawn tubes and four plates. Compare jackets uses the uniform standard recipe at identical dimensions and settings for Original. It does not use the last open jacket as its baseline.

## Reversible history

Choose History and click a row to restore a placed model. Another commit replaces later revisions. Save history before Apply to CAD closes the editor. Open draft accepts either the original single snapshot or `methorium-build-history-1`, a sequence of up to 151 validated draft snapshots and a zero-based cursor. The history file limit is 4 MiB. The viewer derives labels from geometry. It checks even the unselected states before installing the log. Opening a history file replaces the current log. Ordinary Open draft and New remain undoable, and downloads exclude revisions from other drafts. This is snapshot history without parametric feature replay. It excludes unconfirmed previews, simulation settings, camera and results. Use Save review separately for the applied model.

The synthetic example in `~/Documents/Methorium/Build-History-R00/` contains the standalone app and jacket.history.json. It opens at revision 6 of 7. Revision 3 adds A1 → B3. Redo from revision 6 changes B1 from 6000 × 55 mm to 7000 × 60 mm. Both revisions yielded 49 valid STEP solids. Native gross steel moved from 725.167910 to 732.703910 t, a 7.536 t difference. Each native bake had 2,221 frames. The test compares tilt and four tensions at 34 s with the respective browser screening output. No new Blender render or engineering approval. Difficulty 4.0/10 because existing snapshots already held all placed geometry. The key risks were stale redo states and accidental inclusion of other drafts.

## Contracts and limits

- `methorium-build-1` holds the recipe, a placed-frame flag, tubes and square plates. It is a draft. At Apply, `edits.frame.edges` replaces all generated bracing. Node numbers are one-based, A/B/C/D at each level starting from the bottom. Edges are sorted within each pair, identified by `brace-<a>-<b>`. Per-ID overrides use the existing dimensions contract. Inputs are in metres internally. Four rectangular corner legs and 2–10 evenly spaced levels are supported, with up to 128 straight tubes between distinct legs. Square mats extrude upward at the four feet. No free-space points, arbitrary profile extrusion, constraint solver or feature history. See the [walkthrough study](../product/palicad.md).
- The preview uses Three.js. Apply runs Rust and checks all four legs, tubes and plates with Pali Ijo, including exact volume and centroid. A failed check leaves the active design unchanged. Rust Wasm compiles the linked sample Procedure for built frames. TS handles pacing and interpolation. Native Rust drives Blender. The [lift assumptions](../adr/0014-linked-part-lift.md) remain. No fresh FEA or CFD. Geometry connectivity is a graph check only. Crossings are untrimmed, with no node inserted at an intersection. No fabrication details, clash checks, structural stability verification or lift approval.
- Keep the 340 px inspector beside the canvas on desktop and beneath it on narrow layouts. This protects point picking at the cost of a scrolling inspector on phones. Local layout comparison uses 1600 and 1024 px Focus captures. Robo Capture by Jay / RoboLabs, CC BY 4.0.
- Difficulty estimate 8.0/10 because a change in topology must survive four representations, retained part IDs, saved inputs and replay. The engineering catalogue and its handoff are absent from this branch.

## Reproduce

Use [part toolchain setup](part-edit.md#run) and [OCCT setup](../../scripts/cad/solid.md) for `py`. Tested on Mac with Node 26, Dart 3.14.5, Rust 1.99.1 and wasm-bindgen 0.2.130. Use a matching Chromium installation. Run the two Build tests serially because they share downloads.

```sh
npm ci
npm run cad:prepare
cargo build --release --locked --manifest-path engine-rs/Cargo.toml --bin methorium
npm test
npm run build
npm run test:engine
cargo clippy --release --manifest-path engine-rs/Cargo.toml --all-targets -- -D warnings
node scripts/test-build-mode.mjs
out=$(mktemp -d)
node scripts/cad/focus-demo.mjs "$out/Build.html" --build-mode
node scripts/test-build-mode.mjs "$out/Build.html"
node scripts/test-build-history.mjs "$out/Build.html"
"$py" tests/test_build_history.py
node scripts/test-build-export.mjs "$py" "$out/Build.html"
"$py" tests/test_build_export.py
npm run test:parts
node scripts/test-linked-lift.mjs
npm run test:lab
node scripts/test-cad-focus.mjs
npm run screenshot
"$py" tests/test_solids.py
"$py" tests/test_part_export.py
seq=screenshots/build/jacket.seq.json
node scripts/bake-lift-pair.mjs "$seq" screenshots/build/review.json "$out/pair"
node scripts/test-lift-frames.mjs "$seq" "$out/pair"
blender -b --factory-startup --python-exit-code 1 -P blender/methorium_render.py -- "$out/pair/edited.json" "$out/paired" --reference "$out/pair/original.json" --blend --open-at 34 --engine cycles-cpu --res 1600x900 --samples 8 --stills 34
blender -b "$out/paired/scene.blend" --python-exit-code 1 -P scripts/check-lift-blend.py -- "$out/pair"
"$py" scripts/cad/build_host.py "$out/Build.html" --open
```

For local use see `~/Documents/Methorium/Build-R00/`. Open Methorium-Build.html for standalone editing or Build with OCCT.command on the study Mac for Files → OCCT assembly ZIP. The launcher depends on the Methorium-part-edit worktree and the OCCT environment under the primary checkout at `.reanimate/ijo/venv`. Rebuild with the commands above if either moves. The portable archive contains the offline app, sample inputs, outputs, screenshots and Blender scene. The Mac launcher stays beside the ZIP. No private data, binaries or reference captures are committed.
