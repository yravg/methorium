# Methorium Wave 3 — Studio UI Brainstorm, Design Canvas & Feature Contracts

This directory holds the Wave 3 design canvas, pure TypeScript contract skeletons, `canvas-states.json` manifest, and implementation plan for evolving **Methorium Workspace 2.0** into a full engineering Studio — including the decided **3D Studio (`?mode=studio`)** track (`Design it / Try it / Build it` with isolated FastAPI `build123d` + `MuJoCo` sidecar on port `8010`) and safe **`/?mode=cad&step=<nama>.step`** auto-loading.

- **Interactive Design Canvas**: `studio-canvas.html` (18 boards `W-S01..W-S18`, 50 features `FM-01..FM-50`, `NEW` / `PARTIAL` markers, Coverage Matrix, Stories & `.tkt` vertical tickets, Drafting Light + Blueprint Dark modes)
- **Canvas-to-App Manifest**: `canvas-states.json` (conforms to `/canvas-to-app` schema with per-board SHA-256 hashes)
- **TypeScript Skeletons**: `tokens.ts`, `boards.ts`, `manifest.ts`, `build.ts`, `tsconfig.json`

---

## 1. Workspace 2.0 UI Audit (Verified Baseline)

Audited across all 22 viewer modules (`4,014 LOC` in `src/viewer/` and `src/viewer/lab/`), `index.html`, `src/viewer/viewer.css`, `src/viewer/lab/workspace.css`, `sharing/team.js`, `cad-swarm-player/`, and `docs/ARCHITECTURE.md`.

### Current File Footprint
| Surface | Key Files | LOC | Current State |
|---|---|---:|---|
| App Shell & Stages | `index.html`, `src/viewer/lab/workspace.ts`, `workspace.css` | 509 | 2-frame layout (stage + right inspector `clamp(295px, 24vw, 360px)`), 3 linear stage buttons (`CAD`, `Sim`, `Procedure`). |
| Procedure Playback | `src/viewer/main.ts`, `narration.ts`, `viewer.css` | 661 | Single fixed orthographic Three.js camera, `<aside>` vertical scroll dump, `Prev / Play / Next` + scrubber + `T+HH:MM`. |
| CAD & 2D Drafting | `src/viewer/lab/model.ts`, `modelDrawing.ts`, `draft.ts`, `draft-plan.ts`, `design.ts` | 734 | Hardcoded 4-leg jacket sample (`design.ts:10`), SVG projected 3D model, minimal SVG 2D command bar (`LINE/CIRCLE/OFFSET/MEASURE/EXTRUDE`), CSV-only `takeoff()`. |
| Exchange Inspector | `src/viewer/lab/exchange.ts`, `exchangeFiles.ts` | 269 | Modal-only STEP metadata reader (`inspectStep`) and isolated GLB orbit viewer (`loadGlb`). No URL auto-load. |
| Screening & Physics | `src/viewer/lab/studyPanel.ts`, `physicsData.ts`, `waveView.ts`, `jointView.ts`, `solvers.ts` | 1,247 | 3 screening utilization bars + 6 flat inputs; single-run Wave Slam / Mudmat Entry (`interFoam`) and Joint FEA (`CalculiX`) views. |
| Team & Swarm | `sharing/team.js`, `cad-swarm-player/src/{app,seq_to_dxf}.rs` | — | Shadow DOM modal for plain-text feedback; standalone Rust `egui` player on `127.0.0.1:7890` with no web bridge. |

### Concrete UX Pain Points vs. Daily Field / Site / Civil / Offshore Tools
Compare against what field/T&I/civil engineers rely on daily (AutoCAD/ZWCAD Civil 3D, Navisworks Manage, Synchro 4D Pro, OrcaFlex, SACS, Procore/Aconex MEDR):

1. **AUD-01 · No 3-Frame Shell or Project Browser (`W-S01`, `W-S02`)**: Workspace 2.0 has no left Project/Asset Browser, cannot switch between bundled fictional samples and local untracked folders, and locks `solveDesign()` to one four-leg jacket recipe.
2. **AUD-02 · Zero In-App `.seq.json` Authoring (`W-S03`)**: Engineers cannot edit step durations, crane slews, hoist elevations, or holds in-app; they must export JSON, hand-edit externally, and reload.
3. **AUD-03 · Missing Weight Control, CoG Envelope, OSNAP & 3D Sectioning (`W-S05`, `W-S06`, `W-S07`)**: `takeoff()` only downloads raw CSV (no interactive MTO, fabrication growth contingency, or CoG shift ellipse); 2D drafting lacks OSNAP (`END/MID/INT/ORTHO`), dimension chains, and 12-layer ACI controls; 3D CAD uses SVG projection instead of WebGL with clipping planes and docked STEP/GLB inspection.
4. **AUD-04 · Flat Screening Physics & Single-Run CFD/FEA (`W-S08`, `W-S09`, `W-S10`, `W-S11`)**: Screening lacks a Radius-vs-SWL Crane Chart curve and DNV skew-load factor; CFD/FEA views cannot overlay coarse/medium/fine mesh convergence or flag stale solver runs when CAD geometry changes.
5. **AUD-05 · Single Camera & Unstructured Procedure Sidebar (`W-S12`, `W-S13`)**: Fixed orthographic camera with no synchronized 2D elevation inset, no playback speed (`0.25×`–`4×`) or step loop; Findings, Pacing, Voice-Over, and Assumed Values dump into one un-tabbed scroll column.
6. **AUD-06 · Disconnected CadSwarmPlayer & A3 Sheet Composer (`W-S14`, `W-S15`)**: No TCP `:7890` live-stream status, no split-screen A3 Method-Statement preview, and no in-browser Title/Revision Block editor or batch lift-pack exporter.
7. **AUD-07 · No MEDR (Master Engineering Document Register) (`W-S16`)**: No register tying `.seq.json`, `.cad.json`, A3 `.dxf`, and physics runs to revision status (`0A/0B/IFA/IFR/AFC`), checker sign-off, or open CRS counts.
8. **AUD-08 · No Procedure Gantt or Marine Spread Schedule (`W-S17`)**: Steps lack time-scaled Gantt bars, hold-point diamonds, vessel occupancy swimlanes (HLV, barge, tugs, ROV), and weather contingency buffers.
9. **AUD-09 · No 4D Clock, Tide/Weather Window, or Pinned Redlines (`W-S18`)**: `T+HH:MM` has no real-world calendar/tidal curve (`LAT/MSL` clearance) or `Hs`/`Tp`/wind GO/NO-GO strip; `sharing/team.js` captures unpinned text notes in a modal instead of coordinate-pinned 2D/3D CRS threads.
10. **DIR-3DS / DIR-STEP · 3D Studio Track (`W-S04`, `W-S07`)**: Decided 3-step `Design it / Try it / Build it` workflow (`?mode=studio`) with isolated AGPL-3.0 `build123d` + `MuJoCo` FastAPI sidecar (`services/studio-engine/main.py` on port `8010`), offline in-browser Python script editor, and safe `/?mode=cad&step=<nama>.step` auto-loading without manual file picking.

---

## 2. Implementation Plan & Wave Breakdown

Every target module obeys the strict `<800 LOC/file` cap, preserves `src/core/` purity (zero Three.js / DOM / clock / random imports, verified by `tests/boundaries.test.ts`), and keeps `build123d` (AGPL-3.0) isolated inside the local Python sidecar `services/studio-engine/main.py`.

### Wave Schedule
- **Wave 3A (Immediate — Shell + Decided 3D Studio Track)**: `W-S01`, `W-S02`, `W-S04` (`?mode=studio` + offline Python editor + FastAPI sidecar `:8010`), `W-S07` (`/?mode=cad&step=<nama>.step` auto-load).
- **Wave 3B (Authoring & Precision CAD)**: `W-S03` (`.seq.json` step editor + Zod diff), `W-S05` (Weight Control & CoG envelope), `W-S06` (2D OSNAP, dimensions, 12-layer ACI).
- **Wave 3C (Physics & Solver Orchestration)**: `W-S08` (Crane Chart & skew-load), `W-S09` (CFD mesh convergence overlay), `W-S10` (Joint FEA hot-spot path), `W-S11` (Recipe-hash freshness & solver queue).
- **Wave 3D (Playback & CadSwarmPlayer Bridge)**: `W-S12` (Multi-viewport & speed/loop transport), `W-S13` (Tabbed Findings/Pacing/VO rail), `W-S14` (TCP `:7890` live bridge), `W-S15` (ISO A3 sheet composer).
- **Wave 3E (Field Control — MEDR, Gantt & 4D)**: `W-S16` (MEDR register), `W-S17` (Procedure Gantt & spread lanes), `W-S18` (4D clock, tide/weather window & pinned CRS redlines).

### Per-Screen Module Contract (`W-S01..W-S18`)

| Board | Wave | Features | Target File | Max LOC | Reuses | Pure Core / Tests |
|---|---|---|---|---:|---|---|
| `W-S01` | W3A | `FM-01..03` | `src/viewer/shell/studioShell.ts` | 480 | `workspace.ts`, `tokens.ts` | `tests/studioShell.test.ts` |
| `W-S02` | W3A | `FM-04..05` | `src/viewer/shell/stageRibbon.ts` | 360 | `index.html`, `workspace.css` | `tests/studioShell.test.ts` |
| `W-S03` | W3B | `FM-06..08` | `src/viewer/authoring/seqEditor.ts` | 640 | `src/core/schema.ts`, `compile.ts` | `tests/seqEditor.test.ts` |
| `W-S04` | W3A | `FM-09..11` | `src/viewer/studioTab.ts` + `services/studio-engine/main.py` | 680 | `exchangeFiles.loadGlb`, Three.js | `tests/studioTab.test.ts`, `services/studio-engine/test_main.py` |
| `W-S05` | W3B | `FM-12..14` | `src/viewer/cad/weightControlPanel.ts` | 520 | `design.ts#takeoff`, `cad-core` | `tests/weightControl.test.ts` |
| `W-S06` | W3B | `FM-15..17` | `src/viewer/cad/draftingStudio.ts` | 620 | `draft.ts`, `draft-model.ts` | `tests/osnapEngine.test.ts` |
| `W-S07` | W3A | `FM-18..20` | `src/viewer/lab/stepAutoload.ts` | 540 | `exchangeFiles.inspectStep`, `loadGlb` | `tests/stepAutoload.test.ts` |
| `W-S08` | W3C | `FM-21..23` | `src/viewer/sim/craneChartPanel.ts` | 560 | `services/solvers/index.ts` | `tests/craneChart.test.ts` |
| `W-S09` | W3C | `FM-24..26` | `src/viewer/sim/cfdCompareView.ts` | 600 | `waveView.ts`, `waveViewDraw.ts` | `tests/waveView.test.ts` |
| `W-S10` | W3C | `FM-27..29` | `src/viewer/sim/jointFeaStudio.ts` | 560 | `jointView.ts`, `jointViewData.ts` | `tests/jointView.test.ts` |
| `W-S11` | W3C | `FM-30..31` | `src/viewer/sim/solverQueuePanel.ts` | 440 | `studyPanel.ts`, `physicsData.ts` | `tests/physicsStudy.test.ts` |
| `W-S12` | W3D | `FM-32..34` | `src/viewer/procedure/playbackStudio.ts` | 640 | `main.ts`, `scene.ts`, `engineeringOverlay.ts` | `tests/playbackStudio.test.ts` |
| `W-S13` | W3D | `FM-35..37` | `src/viewer/procedure/diagnosticsRail.ts` | 520 | `src/core/pacing/`, `narration.ts` | `tests/pacing/*.test.ts` |
| `W-S14` | W3D | `FM-38..40` | `src/viewer/swarm/swarmBridgePanel.ts` | 540 | `cad-swarm-player/bridge/freefall_cad_mcp.py` | `tests/swarmBridge.test.ts` |
| `W-S15` | W3D | `FM-41..42` | `src/viewer/swarm/sheetComposer.ts` | 560 | `cad-swarm-player/src/seq_to_dxf.rs` | `cargo test` + `tests/sheetComposer.test.ts` |
| `W-S16` | W3E | `FM-43..45` | `src/viewer/medr/medrRegister.ts` | 640 | `src/core/manifests.ts` | `tests/medrModel.test.ts` |
| `W-S17` | W3E | `FM-46..47` | `src/viewer/schedule/procedureGantt.ts` | 640 | `src/core/timeline.ts` | `tests/procedureGantt.test.ts` |
| `W-S18` | W3E | `FM-48..50` | `src/viewer/schedule/fourDClockPanel.ts` | 620 | `sharing/team.js` replacement | `tests/fourDClock.test.ts` |

---

## 3. QA Gate List

Run before every commit on any Wave 3 branch:

1. **TypeScript & Unit Suite**: `npm test` (`vitest run` including `tests/boundaries.test.ts`, `tests/stepAutoload.test.ts`, `tests/studioTab.test.ts`).
2. **Strict Typecheck & Production Build**: `npm run build` (`tsc --noEmit -p tsconfig.json && vite build`).
3. **Canvas Skeleton Typecheck & Deterministic Rebuild**: `tsc --noEmit -p docs/design/studio-canvas/tsconfig.json` and `node --experimental-strip-types docs/design/studio-canvas/build.ts` (verify `canvas-states.json` passes `validateManifest()` with 0 errors).
4. **Python Sidecar Suite** (whenever `services/studio-engine/` is touched): `python3 -m unittest discover -s services/studio-engine -p 'test_*.py'`.
5. **Rust Engine & Swarm Gates** (whenever `engine-rs/` or `cad-swarm-player/` is touched):
   - `cargo fmt --check` (both `engine-rs/` and `cad-swarm-player/`)
   - `cargo clippy --all-targets -- -D warnings` (both crates)
   - `npm run test:engine` and `cargo test --manifest-path cad-swarm-player/Cargo.toml`
6. **Canvas State Harness (`/canvas-to-app`)**: Click-from-start verification against `docs/design/studio-canvas/canvas-states.json` with `<= 1%` pixel diff, zero dead `data-does` controls, and zero console errors at `1600`, `1024`, and `390` px.
