# Methorium Wave 3 — Blueprint-CAD Studio Design Canvas & Feature Contracts

This directory holds the Wave 3G **Blueprint-CAD Studio** design canvas, pure TypeScript contract modules (all `<800 LOC`), `canvas-states.json` manifest, and implementation status for **Methorium Workspace 2.0 → 3.0** — including the **3D Studio (`?mode=studio`)** track (`Design it / Try it / Build it` with isolated FastAPI `build123d` + `MuJoCo` sidecar on port `8010`) and safe **`/?mode=cad&step=<nama>.step`** auto-loading.

- **Interactive Design Canvas**: `studio-canvas.html` (self-contained offline HTML; **Blueprint Dark** default + **Drafting Light** toggle; deep navy architectural grid, cyan/white technical linework, `SEC A-A..R-R` section markers, ISO title blocks, 18 boards `W-S01..W-S18`, 50 features `FM-01..FM-50`, `SHIPPED` wave pills, `NEW` / `PARTIAL` markers, Coverage Matrix, and Stories `.tkt` rail)
- **Canvas-to-App Manifest**: `canvas-states.json` (conforms to `/canvas-to-app` schema with Wave 3G per-board SHA-256 hashes and `shippedWave` metadata)
- **Modular TypeScript Sources (all `<800 LOC`)**: `tokens.ts`, `styles.ts`, `boardTypes.ts`, `boardsWaveAB.ts`, `boardsWaveCD.ts`, `boards.ts`, `manifest.ts`, `build.ts`, `tsconfig.json`

---

## 1. Workspace 2.0 → 3.0 Delivery Audit (Wave 3G Status)

Every mockup inside `studio-canvas.html` depicts the **current shipped Wave 3A–3F UI chrome** (4-stage ribbon `0 3D Studio · 1 CAD & drafting · 2 Simulation · 3 Procedure`, collapsible Project Browser, CAD & Simulation sub-toolbars, and provenance badges) using strictly fictional offshore sample data (`Four-Leg Jacket Lift`, `HLV-9000`, `CB-12`, `studio-demo.step`).

### Shipped Progress (10 / 18 Boards Live on `feat/w3-ui`)
- **Wave 3A (`3d30bc0`)**: `W-S01` (Project Browser + 3-Frame Shell), `W-S02` (4-Stage Ribbon + `⌘K` Command Palette), `W-S04` (3D Studio Design it + sidecar `:8010`), `W-S07` (`/?mode=cad&step=<name>.step` auto-load).
- **Wave 3C (`a964827`)**: `W-S04` completion — Try it MuJoCo stability results panel (`POST /mujoco-test`) + Build it one-click export (`POST /export-workflow`) with provenance card.
- **Wave 3D (`3a1cbae` + `c09324a`)**: `W-S05` (Weight Control & CoG Envelope), `W-S03` (In-App `.seq.json` Step Authoring & Zod Validation).
- **Wave 3E (`eb35607`)**: `W-S06` (2D Drafting OSNAP & 12-Layer ACI Manager), `W-S08` (Crane Radius-vs-SWL Chart & DNV Skew-Load Panel + sidecar `/crane/evaluate`).
- **Wave 3F (`2d006da`)**: `W-S09` (CFD Mesh Convergence Comparison + sidecar `/cfd/convergence`), `W-S10` (Joint FEA Hot-Spot Path & SCF Studio + sidecar `/joint/hotspot`).
- **Wave 3G (Current)**: Blueprint-CAD visual upgrade to `tokens.ts`, `styles.ts`, `boards*.ts`, `manifest.ts`, `build.ts`, `studio-canvas.html`, `canvas-states.json`, and `tests/studioCanvasTokens.test.ts`.

---

## 2. Per-Screen Module Contract & Status (`W-S01..W-S18`)

Every target module obeys `<800 LOC/file`, keeps `src/core/` pure (verified by `tests/boundaries.test.ts`), enforces `noUncheckedIndexedAccess`, and isolates `build123d` (AGPL-3.0) inside `services/studio-engine/main.py`.

| Board | Target Wave | Shipped | Features | Target File | Max LOC | Pure Core / Tests |
|---|---|---|---:|---|---:|---|
| `W-S01` | W3A | **Wave 3A** | `FM-01..03` | `src/viewer/shell/studioShell.ts` | 480 | `tests/studioShell.test.ts` |
| `W-S02` | W3A | **Wave 3A** | `FM-04..05` | `src/viewer/shell/stageRibbon.ts` | 360 | `tests/studioShell.test.ts` |
| `W-S03` | W3B | **Wave 3D** | `FM-06..08` | `src/viewer/authoring/seqEditor.ts` | 640 | `tests/seqEditor.test.ts` |
| `W-S04` | W3A | **Wave 3A+3C** | `FM-09..11` | `src/viewer/studioTab.ts` + `services/studio-engine/main.py` | 680 | `tests/studioTab.test.ts`, `services/studio-engine/test_main.py` |
| `W-S05` | W3B | **Wave 3D** | `FM-12..14` | `src/viewer/cad/weightControlPanel.ts` | 520 | `tests/weightControl.test.ts` |
| `W-S06` | W3B | **Wave 3E** | `FM-15..17` | `src/viewer/cad/draftingStudio.ts` | 620 | `tests/osnapEngine.test.ts` |
| `W-S07` | W3A | **Wave 3A** | `FM-18..20` | `src/viewer/lab/stepAutoload.ts` | 540 | `tests/stepAutoload.test.ts` |
| `W-S08` | W3C | **Wave 3E** | `FM-21..23` | `src/viewer/sim/craneChartPanel.ts` | 560 | `tests/craneChart.test.ts` |
| `W-S09` | W3C | **Wave 3F** | `FM-24..26` | `src/viewer/sim/cfdCompareView.ts` | 600 | `tests/cfdCompare.test.ts` |
| `W-S10` | W3C | **Wave 3F** | `FM-27..29` | `src/viewer/sim/jointFeaStudio.ts` | 560 | `tests/jointFea.test.ts` |
| `W-S11` | W3C | Planned | `FM-30..31` | `src/viewer/sim/solverQueuePanel.ts` | 440 | `tests/physicsStudy.test.ts` |
| `W-S12` | W3D | Planned | `FM-32..34` | `src/viewer/procedure/playbackStudio.ts` | 640 | `tests/playbackStudio.test.ts` |
| `W-S13` | W3D | Planned | `FM-35..37` | `src/viewer/procedure/diagnosticsRail.ts` | 520 | `tests/pacing/*.test.ts` |
| `W-S14` | W3D | Planned | `FM-38..40` | `src/viewer/swarm/swarmBridgePanel.ts` | 540 | `tests/swarmBridge.test.ts` |
| `W-S15` | W3D | Planned | `FM-41..42` | `src/viewer/swarm/sheetComposer.ts` | 560 | `cargo test` + `tests/sheetComposer.test.ts` |
| `W-S16` | W3E | Planned | `FM-43..45` | `src/viewer/medr/medrRegister.ts` | 640 | `tests/medrModel.test.ts` |
| `W-S17` | W3E | Planned | `FM-46..47` | `src/viewer/schedule/procedureGantt.ts` | 640 | `tests/procedureGantt.test.ts` |
| `W-S18` | W3E | Planned | `FM-48..50` | `src/viewer/schedule/fourDClockPanel.ts` | 620 | `tests/fourDClock.test.ts` |

---

## 3. QA Gate List

Run before every commit on any Wave 3 branch:

1. **TypeScript & Unit Suite**: `npm test` (`vitest run` including `tests/boundaries.test.ts`, `tests/studioCanvasTokens.test.ts`, `tests/stepAutoload.test.ts`, `tests/studioTab.test.ts`).
2. **Strict Typecheck & Production Build**: `npm run build` (`tsc --noEmit -p tsconfig.json && vite build`).
3. **Canvas Typecheck & Deterministic Rebuild**: `tsc --noEmit -p docs/design/studio-canvas/tsconfig.json` and `node --experimental-strip-types docs/design/studio-canvas/build.ts` (verify `canvas-states.json` passes `validateManifest()` with 0 errors).
4. **Python Sidecar Suite**: `python3 -m unittest discover -s services/studio-engine -p 'test_*.py'`.
5. **Visual QA (Dual-Theme Responsive)**: Headless Chromium check of `studio-canvas.html` at `1440px`, `1024px`, and `390px` on both **Blueprint Dark** (default) and **Drafting Light** with `0px` horizontal overflow.
