# Focus part editing

Historical branch only. For the integrated workflow use [linked lift](linked-lift.md) and ADR 0014, which supersede the CAD-only boundary below.

## Continue prompt

> Resume github.com/yravg/methorium branch codex/focus-part-edit from 25f2151 or later. Read AGENTS.md, this file and docs/adr/0013-focus-part-variants.md. Rebuild the optional worker and run the checks below. Next verify the saved variant and drag gestures on physical touch hardware and Safari before expanding browser support. Keep the OCCT assembly, Rust calculation and Pali Ijo individual solid boundaries. Keep asymmetric variants outside linked analysis. No production release.

| Scope | State | Evidence |
| --- | --- | --- |
| Direct editing | Done | 25f2151, based on 1e5ee2f. Chromium hosted and file URL checks at 1440, 1024 and 390 px. Desktop selected all 24 diagonal braces and 4 plates. Pointer selection, resize, cancel, blocked switch, closed bore rejection, Apply, Undo, Redo, both downloads, reload and mismatched base covered. No external requests in the offline run. |
| Calculation | Done for fixture | 25f2151. 27 Rust tests including isolation and rejection, strict Clippy passed. Two edits changed gross steel from 713.260065 to 727.458579 t. Viewer CoG in metres is (0.106321, 19.026538, -0.207065). |
| Exchange | Done for fixture | 25f2151. Three Python tests passed. OCCT reopened 59 valid STEP solids, matched BREP volume and centroid pairs independent of order, checked all 48 steel volumes and aggregate CoG against Rust, and matched both Pali Ijo STEP downloads. |
| Regression | Done | 25f2151. 289 app tests, build, three lab sizes, four Focus sizes and six Chrome frames passed. Existing large chunk warning. |
| Browser portability | Part open | 25f2151. Pinned kernel needs the browser logger adjustment. Physical touch, Safari, Firefox, offline use on another machine and cold toolchain installation untested. |
| Downstream use | Open | 25f2151. Variant assembly export is local CLI only. No linked simulation, drafting, Procedure or promotion of asymmetrical designs. No main merge or deployment. |

## Run

Use Node 22+, Git, tar, Rust with rustup (tested rustc 1.99.1), Dart 3.14.5 on PATH and a Playwright Chromium installation. One-time setup may need network access. Use a separate Python environment per [OCCT setup](../../scripts/cad/solid.md). Set `py` to that interpreter.

```sh
npm ci
npx playwright-core install chromium
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
npm run cad:prepare
npm test
npm run build
npm run test:engine
cargo clippy --manifest-path engine-rs/Cargo.toml --release --all-targets -- -D warnings
cargo build --release --locked --manifest-path engine-rs/Cargo.toml --bin methorium
node scripts/test-cad-focus.mjs
npm run test:lab
npm run test:parts
out=$(mktemp -d)
node scripts/cad/focus-demo.mjs "$out/Methorium-CAD.html"
npm run test:parts -- "$out/Methorium-CAD.html"
"$py" tests/test_solids.py
"$py" tests/test_part_export.py
"$py" scripts/cad/solid.py --parts screenshots/parts/jacket.parts.json --out "$out/OCCT"
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run screenshot
```

Run browser suites sequentially. They share downloads in ignored screenshots/parts. The native test reads the most recent downloads. The screenshot command needs a local Chrome path on macOS. The Linux default failed here, then the macOS path worked.

The preparation script archives packages/pali_ijo at ca87788ea1f7819b4d526cfc87da515084994f5f. To reuse a local Git checkout with that object, set PALI_REPO to its absolute path. The run here used the sibling Methorium/.reanimate/ijo/{upstream,dart-sdk,pub-cache,venv}. Only a scratch copy changes. Three logger accessors skip unsupported native probes on the web. Rolldown warns about the unused import.meta.url fallback in wasm-bindgen glue. Both modules receive embedded bytes. The classic worker supports offline file URLs. Its generated public/part-tools/worker.mjs is ignored. Regenerate before the first editor build and after kernel, glue or Rust changes. A plain build without it leaves part editing unavailable. Other workspaces can still build.

## Try it

Open the offline HTML in Chrome or run `npm run dev` and open `/?mode=cad&focus=1`. Pick brace-1-1-a and choose **Edit part**. Drag the green dimension or enter 800 mm OD and 32 mm wall. Apply. Pick Mudmat 2 and apply 7000 mm square by 60 mm thick. **Part STEP** downloads the selected part. **Save variant** persists the changes. Reopen against the same base through **Open variant** inside the panel. **Back to base** restores the unedited design. Save before changing recipe or reloading. There is no autosave.

Local R00 files live in ~/Documents/Methorium/CAD-Parts-R00/. Methorium-CAD.html runs standalone. Jacket-example.zip includes the fictional variant, both individual STEP files, screenshots, OCCT outputs and a readme. Recreate them with the commands above. No builds or third-party sources are tracked.

## Next decision

Test physical dragging and the Wasm runtime on target devices. Recommend retaining explicit per-part save and independent OCCT export until there is an agreed workflow for off-axis lift calculations and result invalidation. No general face modelling, joint trimming, clash detection, fabrication or lift approval is implied.
