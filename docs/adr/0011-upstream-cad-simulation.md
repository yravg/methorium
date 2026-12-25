# 0011 · CAD → Simulation → Procedure

Status: implemented for the fictional four-leg jacket. ADR 0010 remains the native engine decision.

## Decision

Keep the original unlinked Procedure and its 1,150 t assumption intact. The linked path is explicit: an editable CAD recipe and screening inputs produce local manifests. A Procedure referencing `cad/<id>/manifest.json` and `sim/<id>/manifest.json` inherits that jacket's dimensions, gross dry mass and sling length before compilation. The exact symmetric lift coordinates and centred CoG are checked. Eccentric lifts are unsupported. Only one jacket is allowed. The browser recomputes both manifests from the same inputs, never implicitly follows file paths and does not run external processes. Linked calls must use `compileLinked` or Rust `compile_linked`; missing, invalid or mismatched links yield an empty timeline and a finding. Unlinked playback and voice-over retain the existing behavior.

`packages/cad-core` constructs geometry and DXF without a CAD runtime. `services/solvers/index.ts` is an explicitly analytical screen. Neither requires a new JS dependency. Optional local OCCT is used for true solids; optional Docker jobs use Gmsh, CalculiX and OpenFOAM for two finite cases. Their reports are evidence for inspection, **not** approval or substitutes for the analytical inputs. Do not interpolate a static field into a dynamic solution. The viewer only shows suspended fields when the load is on the hook. Pacing pass is not engineering approval.

### Run

Use Node 24+ with native TypeScript stripping. Start `npm run dev`, then open `/?mode=cad`, `/?mode=sim`, `/?mode=sim&case=solved` or `/?mode=procedure&play=0`. The root remains the unlinked viewer. Browser edits remain local. Numerical recipe and screening settings appear in the address when moving between stages; use fictional inputs only. Files → Save review includes CAD, the analytical screen and matching reduced external results. Reopen the JSON to restore. Drawings are session-local: export the sketch separately. Drawing commands include `L 0,0 3,4`, `O 1`, `M 0,0 6,8`, `C 0,0 2`, `EXT 3`, `U`, `FIT`. Extrude is a sketch study, not a boolean operation on jacket solids. Deck overlays use visible LINE/CIRCLE entities centred on the moving carrier; DXF Y points north. The STEP inspector reads metadata; GLB is interactive.

```sh
npm run cad:build -- samples/jacket-lift.cad.json
npm run cad:dxf -- samples/jacket-lift.cad.json
npm run sim:run -- samples/jacket-lift.cad.json
# Optional Docker job (needs Docker Compose; first build downloads the tool images).
npm run sim:external -- samples/jacket-lift.cad.json
# Or pass a saved review to sim:external to carry its DAF and positive current into the jobs.
```

`public/cad/sample-jacket-lift/` receives the manifest and layout; `public/sim/sample-jacket-lift/` receives the analytical manifest. `renders/solvers/<job>/` contains the external reports, decks, fields, logs and `solver-review.json`, opened via Files → Open recipe or review. Runs mount a fresh job directory, without network access at solve time. Exact [STEP, BREP and GLB instructions](../../scripts/cad/solid.md). Rust: `cargo build --release --manifest-path engine-rs/Cargo.toml`, then `engine-rs/target/release/methorium check jacket-linked.seq.json --cad public/cad/sample-jacket-lift/manifest.json --sim public/sim/sample-jacket-lift/manifest.json`. Use the linked Procedure from Files and matching manifests. `cad` regenerates geometry from a recipe; `compile` and `bake` accept the same explicit manifest arguments as `check`.

### Interpretation

- Gross untrimmed member and plate take-off, flooded tubes, no joint deductions, secondary steel or equipment allowances. 713.26 t is not a correction to the old 1,150 t assumption. Assembly products have stable IDs; individual BREP face indices are not persistent. The drawing and 3D equipment are illustrative.
- Screening estimates jacket-only dynamic hook demand, equal sling tensions, nominal axial stress, broadside drag and peak mean corner bearing pressure. Playback shows the static hook mass including rigging. Limits are user inputs. Splash warnings use mean descending speed in procedure time while the swept jacket intersects the 0 to −10 m band. Screening computes no allowable speed, added mass or multiphase slam. See [the independent transient and joint studies](0012-transient-impact-and-local-solids.md).
- [Structural case](../../services/solvers/fea/README.md): static dry gravity × 1.15, 16 joints and 52 axial bars. Four restrained lift points, not a 3D continuum, joint, sling, buckling, boom or time-history solution. Colors encode the largest absolute member axial stress, not von Mises or percentage of yield. Select an individual member for its signed value.
- [Flow case](../../services/solvers/flow/README.md): one 1.6 m cylinder in 1.2 m/s normal current, steady RANS. Gauge pressures and drag per metre are not whole-jacket loads. No convergence or validation claim. `samples/jacket-lift.solvers.json` retains the actual case summaries and per-member values from the commands above, omitting raw mesh tables. Changed DAF, current or geometry invalidates the saved case. Imported reports are checked for consistency, not authenticated.
- QA: `npm test`, `npm run build`, `npm run test:lab`, `node scripts/test-viewer.mjs`, `node --test sharing/server.test.mjs`, `npm run test:engine`. Browser tests use Playwright Chromium headless shell or `CHROME_PATH`. When `renders/solids/assembly.glb` and its STEP companion are present, the lab test opens both.
