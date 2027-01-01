/**
 * Methorium Wave 3 — Studio UI Boards (`W-S01`..`W-S18`) & Feature Contracts (`FM-01`..`FM-50`)
 *
 * Fictional sample dataset used across all boards:
 *   Project: "North Basin Platform B-04 Jacket Lift (Fictional Sample)"
 *   Spread:  "HLV-9000 Crane Vessel" + "Cargo Barge CB-12"
 *   Strict clean-room rule: zero real client, vessel, or project names.
 */

import type {
  CanvasControl,
  CanvasMarker,
  CanvasStateEntry,
  CanvasTicket,
  WaveId,
} from "./manifest.js";

export interface BoardStateSpec extends CanvasStateEntry {
  readonly label: string;
  readonly summary: string;
  readonly previewHtml: string;
}

export interface BoardSpec {
  readonly screen: string;
  readonly slug: string;
  readonly title: string;
  readonly area: string;
  readonly wave: WaveId;
  readonly targetFile: string;
  readonly maxLoc: number;
  readonly closestScreen: string;
  readonly auditGap: string;
  readonly markers: readonly CanvasMarker[];
  readonly tickets: readonly CanvasTicket[];
  readonly states: readonly BoardStateSpec[];
  readonly controls: readonly CanvasControl[];
  readonly later: readonly string[];
}

export const SAMPLE_PROJECT = {
  id: "north-basin-b04",
  name: "North Basin B-04 Jacket Lift",
  tag: "FICTIONAL SAMPLE",
  vessel: "HLV-9000",
  barge: "Cargo Barge CB-12",
  waterDepthM: 68.5,
  dryMassT: 1175.0,
  hookLoadT: 1292.5,
  swlT: 2500.0,
  utilPct: 51.7,
} as const;

export const BOARDS: readonly BoardSpec[] = [
  {
    screen: "W-S01",
    slug: "studio-shell-browser",
    title: "Three-Frame Studio Shell & Project Browser",
    area: "Shell & Navigation",
    wave: "W3A",
    targetFile: "src/viewer/shell/studioShell.ts",
    maxLoc: 480,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap:
      "Workspace 2.0 is a 2-frame layout locked to a single hardcoded jacket sample; lacks a persistent Project Browser, local untracked folder indicator, and command palette.",
    markers: [
      { kind: "PARTIAL", feature: "FM-01", badge: "PARTIAL · FM-01 · 3-FRAME SHELL", gap: "Has 2 frames (stage + right inspector); missing collapsible left Project/Asset Browser." },
      { kind: "NEW", feature: "FM-02", badge: "NEW · FM-02 · PROJECT BROWSER" },
      { kind: "NEW", feature: "FM-03", badge: "NEW · FM-03 · COMMAND PALETTE" },
    ],
    tickets: [
      {
        id: "FM-01",
        source: "AUD-01",
        status: "partial",
        summary: "Three-frame resizable Browser / Sidebar / Studio shell",
        location: "src/viewer/shell/studioShell.ts",
        does: "Renders collapsible left Browser, central Studio viewport, and right Inspector with persisted split widths",
        blockedBy: "None",
        accept: "Toggle left browser rail; viewport resizes cleanly at 1600, 1024, and 890 px without WebGL distortion",
      },
      {
        id: "FM-02",
        source: "AUD-01",
        status: "new",
        summary: "Local project folder & fictional-sample badge switcher",
        location: "src/viewer/shell/projectBrowser.ts",
        does: "Lists bundled fictional samples and local untracked folders with explicit FICTIONAL / LOCAL UNTRACKED pills",
        blockedBy: "FM-01",
        accept: "Switch between jacket-lift and generated models; badge reflects fictional:true state",
      },
      {
        id: "FM-03",
        source: "AUD-01",
        status: "new",
        summary: "Keyboard command palette (Cmd/Ctrl+K) and unit-system toggle",
        location: "src/viewer/shell/commandPalette.ts",
        does: "Opens quick-jump palette for boards, steps, CAD commands, and SI / Metric-ton unit display",
        blockedBy: "FM-01",
        accept: "Press Cmd+K, type 's3', press Enter; viewer seeks directly to Step s3",
      },
    ],
    states: [
      {
        state: "default-3frame",
        label: "3-Frame Active",
        entry: "App start > North Basin B-04 sample",
        data: "samples/jacket-lift.seq.json + samples/jacket-lift.cad.json",
        summary: "Left Project Browser expanded (236 px), central Studio stage, right Inspector (320 px).",
        previewHtml: `<div class="mock-3frame">
          <div class="m-rail"><div class="m-hd">PROJECT BROWSER</div><div class="m-pill pass">FICTIONAL SAMPLE</div>
            <div class="m-tree"><div class="m-node active">▸ North Basin B-04</div><div class="m-leaf">jacket-lift.seq.json</div><div class="m-leaf">jacket-lift.cad.json</div><div class="m-leaf">spreader-bar.step</div><div class="m-node">▸ Generated Studio</div><div class="m-leaf">padeye-lug-v2.glb</div></div></div>
          <div class="m-stage"><div class="m-bar"><span>Studio Stage · Orthographic Iso</span><span class="m-kbd">⌘K Palette</span></div>
            <svg viewBox="0 0 320 140" class="m-svg"><rect width="320" height="140" fill="var(--bg-surface-alt)"/><line x1="20" y1="115" x2="300" y2="115" stroke="var(--cad-waterline)" stroke-dasharray="4 3"/><polygon points="120,108 135,34 185,34 200,108" fill="none" stroke="var(--cad-struct-main)" stroke-width="2"/><line x1="160" y1="12" x2="135" y2="34" stroke="var(--cad-rigging-sling)" stroke-width="1.5"/><line x1="160" y1="12" x2="185" y2="34" stroke="var(--cad-rigging-sling)" stroke-width="1.5"/><circle cx="160" cy="68" r="4" fill="var(--cad-cog-envelope)"/><text x="170" y="71" font-size="9" fill="var(--cad-cog-envelope)">CoG</text></svg>
            <div class="m-kpis"><div><span>Dry Mass</span><b>1,175.0 t</b></div><div><span>Hook Load</span><b>1,292.5 t</b></div><div><span>SWL Util</span><b>51.7%</b></div><div><span>Depth</span><b>68.5 m</b></div></div></div>
          <div class="m-side"><div class="m-hd">INSPECTOR</div><div class="m-kv"><span>Asset</span><b>4-Leg Jacket</b></div><div class="m-kv"><span>Units</span><b>SI (m, t, MPa)</b></div><div class="m-kv"><span>Source</span><b>Bundled Sample</b></div></div>
        </div>`,
      },
      {
        state: "palette-open",
        label: "⌘K Palette",
        entry: "App start > Press Cmd/Ctrl+K",
        data: "In-memory command registry",
        summary: "Fuzzy command palette floating over the 3-frame shell with instant jump to stages, steps, and exports.",
        previewHtml: `<div class="mock-modal-wrap"><div class="m-palette"><div class="m-pal-in">⌘K  Jump to step, board, CAD tool, or export…</div>
          <div class="m-pal-row active"><span>Go to 3D Studio (?mode=studio)</span><kbd>0</kbd></div>
          <div class="m-pal-row"><span>Load STEP in CAD (?mode=cad&amp;step=...)</span><kbd>1</kbd></div>
          <div class="m-pal-row"><span>Stream Step s3 to CadSwarmPlayer :7890</span><kbd>⇧S</kbd></div>
          <div class="m-pal-row"><span>Open MEDR Register (W-S16)</span><kbd>M</kbd></div></div></div>`,
      },
    ],
    controls: [
      { does: "Toggles left Project Browser rail width between 236 px and collapsed 0 px", feature: "FM-01" },
      { does: "Loads selected project bundle and updates FICTIONAL / LOCAL UNTRACKED badge", feature: "FM-02" },
      { does: "Opens keyboard command palette and switches SI / Metric-ton units", feature: "FM-03" },
    ],
    later: ["Cloud/SharePoint read-only sync indicator (local-first remains default)"],
  },
  {
    screen: "W-S02",
    slug: "stage-ribbon-layouts",
    title: "Workspace Header, Stage Ribbon & Layout Presets",
    area: "Shell & Navigation",
    wave: "W3A",
    targetFile: "src/viewer/shell/stageRibbon.ts",
    maxLoc: 360,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap:
      "Header only exposes 3 linear buttons (CAD, Sim, Procedure) with no 3D Studio tab, no Schedule/MEDR/Swarm access, and no multi-pane layout presets.",
    markers: [
      { kind: "PARTIAL", feature: "FM-04", badge: "PARTIAL · FM-04 · STAGE RIBBON", gap: "Currently 3 stages only; missing 0 Studio, 4 Schedule/4D, 5 MEDR, 6 Swarm tabs." },
      { kind: "NEW", feature: "FM-05", badge: "NEW · FM-05 · VIEWPORT PRESETS" },
    ],
    tickets: [
      {
        id: "FM-04",
        source: "AUD-01",
        status: "partial",
        summary: "Unified engineering stage ribbon including ?mode=studio",
        location: "index.html + src/viewer/shell/stageRibbon.ts",
        does: "Switches cleanly between 0 3D Studio, 1 CAD, 2 Simulation, 3 Procedure, 4 Gantt/4D, 5 MEDR, and 6 Swarm",
        blockedBy: "FM-01",
        accept: "Click each stage pill; URL ?mode= updates via history.replaceState without losing undo stack",
      },
      {
        id: "FM-05",
        source: "AUD-05",
        status: "new",
        summary: "Viewport split presets (Single / 2-Up / Quad) and Save/Dirty pill",
        location: "src/viewer/shell/stageRibbon.ts",
        does: "Switches Studio stage between single canvas, 3D+2D split, and 4-pane engineering view with live dirty/undo badge",
        blockedBy: "FM-04",
        accept: "Select 2-Up preset; 3D model and 2D A3 elevation synchronize active step and selection",
      },
    ],
    states: [
      {
        state: "ribbon-full",
        label: "7-Stage Ribbon",
        entry: "Top header > Stage navigation",
        data: "URLSearchParams ?mode=",
        summary: "All seven engineering stages accessible in one row with active teal highlight and dirty-state indicator.",
        previewHtml: `<div class="mock-card"><div class="m-ribbon">
          <span class="m-tab active"><b>0</b> 3D Studio</span><span class="m-tab"><b>1</b> CAD</span><span class="m-tab"><b>2</b> Simulation</span><span class="m-tab"><b>3</b> Procedure</span><span class="m-tab"><b>4</b> Gantt &amp; 4D</span><span class="m-tab"><b>5</b> MEDR</span><span class="m-tab"><b>6</b> Swarm</span>
        </div><div class="m-subbar"><span>Layout: <b>2-Up Split</b> (3D + Elevation)</span><span class="m-pill warn">2 Unsaved Edits</span><span>Undo (4) · Redo (0)</span></div></div>`,
      },
    ],
    controls: [
      { does: "Switches active engineering stage and syncs ?mode= query parameter", feature: "FM-04" },
      { does: "Applies Single, 2-Up, or Quad viewport layout preset", feature: "FM-05" },
    ],
    later: ["Custom user-saved dockable workspace presets"],
  },
  {
    screen: "W-S03",
    slug: "seq-json-authoring",
    title: "Local .seq.json Procedure Authoring Editor",
    area: "Local JSON Authoring",
    wave: "W3B",
    targetFile: "src/viewer/authoring/seqEditor.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/main.ts",
    auditGap:
      "No in-app .seq.json editor exists; engineers must download JSON, edit externally, and reload to change step durations, slews, or holds.",
    markers: [
      { kind: "NEW", feature: "FM-06", badge: "NEW · FM-06 · STEP TABLE EDITOR" },
      { kind: "NEW", feature: "FM-07", badge: "NEW · FM-07 · LIVE ZOD DIFF" },
      { kind: "NEW", feature: "FM-08", badge: "NEW · FM-08 · ACTION TEMPLATES" },
    ],
    tickets: [
      {
        id: "FM-06",
        source: "AUD-02",
        status: "new",
        summary: "Structured Procedure Step table with inline duration, slew, and hoist editing",
        location: "src/viewer/authoring/seqEditor.ts",
        does: "Edits .seq.json steps in a spreadsheet-like table and recompiles Timeline live via src/core/compile.ts",
        blockedBy: "FM-04",
        accept: "Edit Step s3 duration from 35 to 45 min; total procedure duration and 3D timeline update immediately",
      },
      {
        id: "FM-07",
        source: "AUD-02",
        status: "new",
        summary: "Split raw JSON drawer with live Zod schema diagnostics",
        location: "src/viewer/authoring/seqJsonPane.ts",
        does: "Shows raw .seq.json beside the table with inline line/path validation errors from parseProcedure()",
        blockedBy: "FM-06",
        accept: "Enter invalid negative hoist speed; red inline diagnostic cites exact Zod path without crashing viewer",
      },
      {
        id: "FM-08",
        source: "AUD-02",
        status: "new",
        summary: "One-click offshore step templates (lift-off, splash-zone, seabed set-down)",
        location: "src/viewer/authoring/seqTemplates.ts",
        does: "Inserts pre-validated offshore lift actions with default pace, hold, and caption templates",
        blockedBy: "FM-06",
        accept: "Click '+ Splash-zone lowering'; new step appears with speedLimit check and valid pacing",
      },
    ],
    states: [
      {
        state: "split-table-json",
        label: "Table + JSON Split",
        entry: "Procedure / Authoring > Open Step Editor",
        data: "samples/jacket-lift.seq.json",
        summary: "Left structured step grid synced bidirectionally with right Zod-validated JSON pane.",
        previewHtml: `<div class="mock-split">
          <div class="m-pane"><div class="m-hd">STEPS (10) · + Add Template</div>
            <table class="m-tbl"><thead><tr><th>ID</th><th>Step</th><th>Action</th><th>Min</th><th>Gate</th></tr></thead>
            <tbody><tr><td>s1</td><td>Rigging attach</td><td>attach</td><td>20</td><td><span class="m-pill pass">OK</span></td></tr>
            <tr class="sel"><td>s3</td><td>Lift-off &amp; 5 m hold</td><td>hoist+hold</td><td>35</td><td><span class="m-pill pass">OK</span></td></tr>
            <tr><td>s5</td><td>Splash-zone entry</td><td>lower</td><td>25</td><td><span class="m-pill warn">Rate</span></td></tr></tbody></table></div>
          <div class="m-pane mono"><div class="m-hd">RAW .SEQ.JSON · ZOD VALID ✓</div>
            <pre class="m-code">{ "id": "s3", "title": "Lift-off &amp; 5 m hold",
  "durationMin": 35, "holdSec": 3.0,
  "actions": [{ "kind": "hoist", "toM": 18.5 }] }</pre></div>
        </div>`,
      },
    ],
    controls: [
      { does: "Reorders or edits a procedure step and triggers pure compile()", feature: "FM-06" },
      { does: "Applies raw JSON edits after parseProcedure() validation", feature: "FM-07" },
      { does: "Inserts a typed offshore lift step template at cursor", feature: "FM-08" },
    ],
    later: ["AI-assisted procedure patch proposal drawer (returns patches + assumptions list per AGENTS.md)"],
  },
  {
    screen: "W-S04",
    slug: "studio-3d-build123d",
    title: "3D Studio (?mode=studio): Design it · Try it · Build it",
    area: "3D Studio & build123d Sidecar",
    wave: "W3A",
    targetFile: "src/viewer/studioTab.ts",
    maxLoc: 680,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap:
      "Decided 3D Studio workflow (Design it / Try it / Build it) with FastAPI build123d+MuJoCo sidecar on port 8010, offline Python script editor, and one-click STEP handoff to ?mode=cad&step= is not yet mounted.",
    markers: [
      { kind: "NEW", feature: "FM-09", badge: "NEW · FM-09 · DESIGN IT + PY EDITOR" },
      { kind: "NEW", feature: "FM-10", badge: "NEW · FM-10 · TRY IT MUJOCO + STEP" },
      { kind: "NEW", feature: "FM-11", badge: "NEW · FM-11 · BUILD IT SEQ EXPORT" },
    ],
    tickets: [
      {
        id: "FM-09",
        source: "DIR-3DS",
        status: "new",
        summary: "Design it: Real-time sliders + offline in-browser Python build123d code editor",
        location: "src/viewer/studioTab.ts + services/studio-engine/main.py",
        does: "Compiles slider params or custom build123d Python script via POST :8010/compile to public/generated/<model>.glb and samples/generated/<model>.step",
        blockedBy: "None",
        accept: "Edit Python script in offline editor, press Cmd+Enter; GLB preview updates and .step is saved",
      },
      {
        id: "FM-10",
        source: "DIR-3DS",
        status: "new",
        summary: "Try it: MuJoCo drop+push stability test & 'Kirim .STEP ke CFD/FEA Solver' link",
        location: "src/viewer/studioTab.ts + services/studio-engine/main.py",
        does: "Runs POST :8010/mujoco-test stability check and opens /?mode=cad&step=<nama>.step auto-loading into CAD",
        blockedBy: "FM-09",
        accept: "Click MuJoCo test for tilt/slip readout; click Kirim .STEP to open CAD with geometry auto-loaded",
      },
      {
        id: "FM-11",
        source: "DIR-3DS",
        status: "new",
        summary: "Build it: POST /export-workflow -> solver .step + fictional .seq.json animation",
        location: "src/viewer/studioTab.ts + services/studio-engine/main.py",
        does: "Copies .step to services/solvers/input/ and generates samples/generated/<model>.seq.json with fictional:true",
        blockedBy: "FM-10",
        accept: "Click Generate Sequence; .seq.json has fictional:true and Open Animation launches ?mode=procedure",
      },
    ],
    states: [
      {
        state: "design-it-editor",
        label: "1 · Design it (Py Editor)",
        entry: "Header > 0 3D Studio (?mode=studio) > Design it",
        data: "POST localhost:8010/compile -> public/generated/<model>.glb",
        summary: "Split Three.js GLB orbit viewport with real-time parameter sliders and offline Python build123d code editor.",
        previewHtml: `<div class="mock-split">
          <div class="m-pane"><div class="m-hd">DESIGN IT · BUILD123D PYTHON EDITOR (OFFLINE)</div>
            <pre class="m-code">from build123d import *
with BuildPart() as part:
    Box(18.0, 18.0, 32.0)
    Cylinder(radius=0.75, height=32.0)
export_step(part.part, OUT_STEP)
export_gltf(part.part, OUT_GLB)</pre>
            <div class="m-subbar"><span class="m-pill pass">Sidecar :8010 Ready</span><span>⌘↵ Compile GLB + STEP</span></div></div>
          <div class="m-pane"><div class="m-hd">TRY IT · BUILD IT</div>
            <div class="m-kv"><span>MuJoCo Drop + Push</span><b class="ok">STABLE · 1.2° tilt</b></div>
            <div class="m-kv"><span>Generated STEP</span><b>samples/generated/b04.step</b></div>
            <div class="m-btn-row"><span class="m-btn primary">Kirim .STEP ke CFD/FEA Solver</span><span class="m-btn">Build .seq.json</span></div></div>
        </div>`,
      },
      {
        state: "sidecar-offline",
        label: "Sidecar Offline State",
        entry: "Header > 0 3D Studio (sidecar port 8010 stopped)",
        data: "Fallback diagnostic + local start command",
        summary: "Clean actionable 'not connected' state showing local uvicorn start command without breaking the editor.",
        previewHtml: `<div class="mock-card"><div class="m-pill warn">Sidecar :8010 Offline (AGPL-3.0 isolated process)</div><p class="m-note">Run <code>uvicorn services.studio-engine.main:app --port 8010</code> locally. Python editor remains editable offline.</p></div>`,
      },
    ],
    controls: [
      { does: "Compiles slider parameters or custom build123d Python script via POST :8010/compile", feature: "FM-09" },
      { does: "Runs MuJoCo stability test and navigates to /?mode=cad&step=<nama>.step", feature: "FM-10" },
      { does: "Exports solver STEP and fictional:true .seq.json then opens Procedure playback", feature: "FM-11" },
    ],
    later: ["Multi-part assembly import from _fleet/ presets into build123d workspace"],
  },
  {
    screen: "W-S05",
    slug: "cad-takeoff-weight-cog",
    title: "Interactive CAD Take-Off, Weight Control & CoG Envelope",
    area: "CAD Take-Off",
    wave: "W3B",
    targetFile: "src/viewer/cad/weightControlPanel.ts",
    maxLoc: 520,
    closestScreen: "src/viewer/lab/design.ts",
    auditGap:
      "takeoff(cad) only triggers a raw CSV download; engineers have no interactive weight control table, contingency margin, or CoG shift envelope plot.",
    markers: [
      { kind: "PARTIAL", feature: "FM-12", badge: "PARTIAL · FM-12 · LIVE MTO TABLE", gap: "CSV export exists in design.ts; no interactive sortable table in UI." },
      { kind: "NEW", feature: "FM-13", badge: "NEW · FM-13 · CONTINGENCY & RIGGED WT" },
      { kind: "NEW", feature: "FM-14", badge: "NEW · FM-14 · COG ENVELOPE PLOT" },
    ],
    tickets: [
      {
        id: "FM-12",
        source: "AUD-03",
        status: "partial",
        summary: "Interactive Material Take-Off (MTO) table synchronized with 3D selection",
        location: "src/viewer/cad/weightControlPanel.ts",
        does: "Displays every tubular member and mudmat with OD, WT, length, mass, and click-to-highlight in 3D",
        blockedBy: "FM-04",
        accept: "Click row LEG-1 in MTO table; LEG-1 highlights in 3D and total matches takeoff() CSV to 0.01 t",
      },
      {
        id: "FM-13",
        source: "AUD-03",
        status: "new",
        summary: "Weight Control summary (Dry, Growth/Weld Contingency, Rigging, Submerged)",
        location: "src/viewer/cad/weightControlMath.ts",
        does: "Computes dry steel, +5% fabrication growth, rigging allowance, and buoyancy-adjusted submerged weight",
        blockedBy: "FM-12",
        accept: "Toggle 5% growth contingency; hook load and SWL utilization update deterministically",
      },
      {
        id: "FM-14",
        source: "AUD-03",
        status: "new",
        summary: "Plan-view CoG (X, Z) shift envelope vs. 4-point lift padeyes",
        location: "src/viewer/cad/cogEnvelopePlot.ts",
        does: "Plots nominal CoG and ±0.5 m tolerance ellipse against padeye polygon and sling load split",
        blockedBy: "FM-13",
        accept: "Shift CoG X by +0.4 m; unequal sling load distribution updates on all 4 legs",
      },
    ],
    states: [
      {
        state: "mto-and-cog",
        label: "MTO + CoG Plot",
        entry: "1 CAD > Weight Control tab",
        data: "design.cad.members + takeoff(design.cad)",
        summary: "Sortable MTO grid with dry/rigged/submerged breakdown and SVG CoG tolerance ellipse.",
        previewHtml: `<div class="mock-split">
          <div class="m-pane"><div class="m-hd">WEIGHT CONTROL · GROSS 1,175.0 t</div>
            <table class="m-tbl"><thead><tr><th>Part</th><th>Dims (mm)</th><th>Len (m)</th><th>Mass (t)</th></tr></thead>
            <tbody><tr class="sel"><td>LEG-1..4</td><td>Ø1500×50</td><td>32.40</td><td>642.8</td></tr>
            <tr><td>BR-H1..12</td><td>Ø762×25</td><td>14.20</td><td>318.2</td></tr>
            <tr><td>MUDMAT ×4</td><td>6000×6000×40</td><td>—</td><td>214.0</td></tr></tbody></table></div>
          <div class="m-pane"><div class="m-hd">CoG ENVELOPE (±0.5 m)</div>
            <div class="m-kv"><span>Dry Steel</span><b>1,175.0 t</b></div>
            <div class="m-kv"><span>+5% Growth + Rigging</span><b>1,292.5 t</b></div>
            <div class="m-kv"><span>Submerged (buoyant)</span><b>1,021.4 t</b></div>
            <div class="m-kv"><span>CoG (X, Y, Z)</span><b>0.00, 14.82, 0.00 m</b></div></div>
        </div>`,
      },
    ],
    controls: [
      { does: "Highlights clicked MTO row member inside 3D CAD viewport", feature: "FM-12" },
      { does: "Recalculates dry, growth, rigging, and submerged weights", feature: "FM-13" },
      { does: "Applies CoG shift offset and recalculates 4-leg sling tension split", feature: "FM-14" },
    ],
    later: ["Direct Excel (.xlsx) Weight Control Report export"],
  },
  {
    screen: "W-S06",
    slug: "drafting-osnap-layers",
    title: "2D Drafting Sheet, OSNAP & Layer/ACI Manager",
    area: "CAD & 2D Drafting",
    wave: "W3B",
    targetFile: "src/viewer/cad/draftingStudio.ts",
    maxLoc: 620,
    closestScreen: "src/viewer/lab/draft.ts",
    auditGap:
      "draft.ts lacks OSNAP (End/Mid/Int/Ortho), dimension chains, and AutoCAD ACI layer color/lock controls needed by civil/structural drafters.",
    markers: [
      { kind: "PARTIAL", feature: "FM-15", badge: "PARTIAL · FM-15 · OSNAP + ORTHO", gap: "Freehand pointer picking exists; no geometric snap targets or F8 ortho lock." },
      { kind: "NEW", feature: "FM-16", badge: "NEW · FM-16 · DIM CHAINS" },
      { kind: "PARTIAL", feature: "FM-17", badge: "PARTIAL · FM-17 · 12-LAYER ACI PANEL", gap: "Only 4 boolean checkboxes exist; missing lock, color swatch, and entity counts." },
    ],
    tickets: [
      {
        id: "FM-15",
        source: "AUD-03",
        status: "partial",
        summary: "OSNAP (End, Mid, Center, Intersect) and Ortho (F8) drafting aids",
        location: "src/viewer/cad/osnapEngine.ts",
        does: "Snaps cursor to jacket vertices, circle centers, and orthogonal axes with visual snap glyph",
        blockedBy: "FM-04",
        accept: "Enable END snap and draw LINE between two mudmat corners; coordinates match within 0.0001 m",
      },
      {
        id: "FM-16",
        source: "AUD-03",
        status: "new",
        summary: "Linear, aligned, and radial dimension chains on DIM_ANNOT layer",
        location: "src/viewer/cad/dimTools.ts",
        does: "Places associative dimensions exported directly into DXF DIMENSION / TEXT entities",
        blockedBy: "FM-15",
        accept: "Place linear dimension across 18.00 m top bay; DXF export includes exact 18.00 m annotation",
      },
      {
        id: "FM-17",
        source: "AUD-03",
        status: "partial",
        summary: "12-layer AutoCAD ACI manager matching seq_to_dxf.rs",
        location: "src/viewer/cad/layerManager.ts",
        does: "Controls visibility, lock state, and ACI color preview for all 12 standard Method-Statement layers",
        blockedBy: "FM-15",
        accept: "Lock STRUCT_MAIN and hide HIDDEN_EDGE; canvas updates immediately and preserves DXF layer tags",
      },
    ],
    states: [
      {
        state: "draft-osnap-active",
        label: "OSNAP + Layer Panel",
        entry: "1 CAD > 2D Draft mode",
        data: "design.cad + draft history",
        summary: "2D plan sheet with active END/MID/ORTHO pills, dimension chain readout, and 12-layer ACI list.",
        previewHtml: `<div class="mock-split">
          <div class="m-pane"><div class="m-hd">2D PLAN · OSNAP [END] [MID] [ORTHO F8]</div>
            <div class="m-kv"><span>Command</span><code>DIMLINEAR 0,0 18,0 → 18.000 m</code></div>
            <div class="m-kv"><span>DXF Underlay</span><b>cb12-deck-grid.dxf (412 entities)</b></div></div>
          <div class="m-pane"><div class="m-hd">LAYERS (ACI)</div>
            <div class="m-kv"><span>■ STRUCT_MAIN (ACI 7)</span><b>Visible · Unlocked</b></div>
            <div class="m-kv"><span>■ RIGGING_SLING (ACI 3)</span><b>Visible · Unlocked</b></div>
            <div class="m-kv"><span>■ COG_ENVELOPE (ACI 1)</span><b>Visible · Locked</b></div></div>
        </div>`,
      },
    ],
    controls: [
      { does: "Toggles END, MID, CEN, INT, and ORTHO snap modes", feature: "FM-15" },
      { does: "Places associative linear/radial dimension on DIM_ANNOT layer", feature: "FM-16" },
      { does: "Toggles layer visibility and lock state across all 12 ACI layers", feature: "FM-17" },
    ],
    later: ["Hatch fills and spline/polyline offset"],
  },
  {
    screen: "W-S07",
    slug: "cad-3d-step-autoload",
    title: "3D CAD Viewport, Section Planes & Auto-Load .STEP",
    area: "CAD & STEP Auto-Load",
    wave: "W3A",
    targetFile: "src/viewer/lab/stepAutoload.ts",
    maxLoc: 540,
    closestScreen: "src/viewer/lab/exchange.ts",
    auditGap:
      "3D CAD uses an SVG projection (model.ts) and exchange.ts isolates STEP/GLB in a manual modal; pressing 'Kirim .STEP ke CFD/FEA Solver' (/?mode=cad&step=<nama>.step) must auto-load geometry safely.",
    markers: [
      { kind: "NEW", feature: "FM-18", badge: "NEW · FM-18 · AUTO-LOAD ?STEP=" },
      { kind: "PARTIAL", feature: "FM-19", badge: "PARTIAL · FM-19 · 3D SECTION PLANES", gap: "SVG orbit exists in model.ts; missing WebGL clipping planes and 3D tape measure." },
      { kind: "PARTIAL", feature: "FM-20", badge: "PARTIAL · FM-20 · EMBEDDED STEP/GLB", gap: "exchange.ts runs in a modal dialog; needs docked viewport banner and metadata card." },
    ],
    tickets: [
      {
        id: "FM-18",
        source: "DIR-STEP",
        status: "new",
        summary: "Safe auto-load of /?mode=cad&step=<nama>.step from generated folders only",
        location: "src/viewer/lab/stepAutoload.ts + src/viewer/lab/workspace.ts",
        does: "Validates step filename against strict regex (no path traversal), fetches from generated folders, and mounts STEP metadata + paired GLB automatically",
        blockedBy: "None",
        accept: "Open /?mode=cad&step=jacket-demo.step; loads automatically; ?step=../etc/passwd is rejected with error banner",
      },
      {
        id: "FM-19",
        source: "AUD-03",
        status: "partial",
        summary: "Interactive X/Y/Z clipping planes and 3D point-to-point tape measure",
        location: "src/viewer/cad/viewport3dTools.ts",
        does: "Slices 3D geometry along X/Y/Z elevations and measures true 3D clearance distances",
        blockedBy: "FM-18",
        accept: "Set Z-clip to 15.0 m; internal tubular bracing is revealed cleanly",
      },
      {
        id: "FM-20",
        source: "AUD-03",
        status: "partial",
        summary: "Docked STEP AP214/AP242 schema & geometry summary banner inside CAD stage",
        location: "src/viewer/lab/stepAutoload.ts",
        does: "Reuses inspectStep() from exchangeFiles.ts to display schema, PRODUCT labels, and solid counts inline",
        blockedBy: "FM-18",
        accept: "Auto-loaded .step displays schema, MANIFOLD_SOLID_BREP count, and 'Run CFD/FEA' action",
      },
    ],
    states: [
      {
        state: "step-autoloaded",
        label: "Auto-Loaded ?step=",
        entry: "3D Studio > Click 'Kirim .STEP ke CFD/FEA Solver' (/?mode=cad&step=b04-spreader.step)",
        data: "samples/generated/b04-spreader.step + public/generated/b04-spreader.glb",
        summary: "CAD viewport automatically displays the validated generated .step geometry and AP214 metadata banner.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span class="m-pill pass">AUTO-LOADED · b04-spreader.step</span><span>Schema: AP214_IS · 4 Solids · 128 Faces</span></div>
          <div class="m-kv"><span>Validated Path</span><code>samples/generated/b04-spreader.step</code></div>
          <div class="m-kv"><span>3D Clip Plane</span><b>Y = +14.80 m (CoG Section)</b></div>
          <div class="m-kv"><span>3D Measure</span><b>Padeye-to-Padeye: 18.000 m</b></div></div>`,
      },
      {
        state: "step-traversal-blocked",
        label: "Path Traversal Blocked",
        entry: "Navigate to /?mode=cad&step=../../secret.step",
        data: "validateStepFileName() rejection",
        summary: "Rejects invalid path segments before any network or file fetch occurs.",
        previewHtml: `<div class="mock-card"><div class="m-pill fail">BLOCKED · INVALID STEP NAME</div><p class="m-note">Rejected <code>../../secret.step</code>. Only filenames inside generated folders matching <code>^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\.step$</code> are permitted.</p></div>`,
      },
    ],
    controls: [
      { does: "Validates ?step= query parameter and auto-loads geometry into CAD viewport", feature: "FM-18" },
      { does: "Adjusts X/Y/Z clipping plane and 3D tape measure", feature: "FM-19" },
      { does: "Displays inline STEP metadata banner reusing exchangeFiles.inspectStep()", feature: "FM-20" },
    ],
    later: ["Client-side OpenCascade WASM direct STEP tessellation when paired GLB is absent"],
  },
  {
    screen: "W-S08",
    slug: "screening-crane-chart",
    title: "Screening Lift Physics & Crane Chart Envelope",
    area: "Screening Physics",
    wave: "W3C",
    targetFile: "src/viewer/sim/craneChartPanel.ts",
    maxLoc: 560,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap:
      "Simulation screening only shows 3 flat progress bars with no interactive Radius-vs-SWL Crane Chart, no 4-leg skew-load check, and no API/DNV margin indicators.",
    markers: [
      { kind: "NEW", feature: "FM-21", badge: "NEW · FM-21 · CRANE CHART CURVE" },
      { kind: "PARTIAL", feature: "FM-22", badge: "PARTIAL · FM-22 · 4-LEG SKEW LOAD", gap: "Symmetric sling tension exists; missing 75/25 skew-load factor (DNV-ST-N001)." },
      { kind: "NEW", feature: "FM-23", badge: "NEW · FM-23 · OPERABILITY MARGINS" },
    ],
    tickets: [
      {
        id: "FM-21",
        source: "AUD-04",
        status: "new",
        summary: "Interactive Crane Radius vs. SWL capacity curve with live operating dot",
        location: "src/viewer/sim/craneChartPanel.ts",
        does: "Plots HLV crane capacity curve (20–65 m radius) and highlights current step operating point and reserve margin",
        blockedBy: "FM-04",
        accept: "Drag working radius from 40 m to 48 m; SWL updates from 2,500 t to 1,920 t and utilization updates live",
      },
      {
        id: "FM-22",
        source: "AUD-04",
        status: "partial",
        summary: "4-leg sling geometry, fleet angle, and DNV skew-load factor check",
        location: "src/viewer/sim/riggingCheck.ts",
        does: "Computes sling angle, DAF × skew-load leg tension, and shackle WLL utilization per corner",
        blockedBy: "FM-21",
        accept: "Apply 1.25 skew factor; peak leg tension and shackle WLL % recalculate deterministically",
      },
      {
        id: "FM-23",
        source: "AUD-04",
        status: "new",
        summary: "Traffic-light code screening summary (Hook, Sling, Axial, Bearing, Splash)",
        location: "src/viewer/sim/craneChartPanel.ts",
        does: "Summarizes all 5 screening checks with explicit PASS (<80%), WARN (80–100%), FAIL (>100%) thresholds",
        blockedBy: "FM-21",
        accept: "Lower hook limit below 1,292.5 t; Hook pill flips to FAIL and links to offending Procedure steps",
      },
    ],
    states: [
      {
        state: "crane-chart-pass",
        label: "Operating Inside Curve",
        entry: "2 Simulation > Screening > Crane Chart",
        data: "design.sim + HLV-9000 fictional chart",
        summary: "Radius 40.0 m, Hook 1,292.5 t vs SWL 2,500.0 t (51.7% utilization), all 5 checks PASS.",
        previewHtml: `<div class="mock-card"><div class="m-hd">HLV-9000 CRANE CHART · R = 40.0 m · UTIL 51.7%</div>
          <svg viewBox="0 0 320 96" class="m-svg"><path d="M24,14 Q140,20 295,82" fill="none" stroke="var(--brand-teal)" stroke-width="2"/><circle cx="152" cy="52" r="4.5" fill="var(--cad-cog-envelope)"/><text x="162" y="55" font-size="9" fill="var(--ink-primary)">1,292.5 t @ 40 m (SWL 2,500 t)</text></svg>
          <div class="m-kpis"><div><span>Hook</span><b class="ok">51.7%</b></div><div><span>Sling (SKL)</span><b class="ok">64.2%</b></div><div><span>Axial</span><b class="ok">42.0%</b></div><div><span>Splash</span><b class="ok">0.35 m/s</b></div></div></div>`,
      },
    ],
    controls: [
      { does: "Adjusts working radius on Crane Chart and recomputes SWL utilization", feature: "FM-21" },
      { does: "Toggles DNV skew-load factor (1.00 / 1.25) on 4-leg sling tensions", feature: "FM-22" },
      { does: "Jumps from any FAIL/WARN screening pill to the matching Procedure step", feature: "FM-23" },
    ],
    later: ["Multi-crane tandem lift load-sharing envelope"],
  },
  {
    screen: "W-S09",
    slug: "cfd-wave-mudmat-viewer",
    title: "Wave-Slam & Mudmat Entry Transient CFD Viewer",
    area: "Screening Physics Viewers",
    wave: "W3C",
    targetFile: "src/viewer/sim/cfdCompareView.ts",
    maxLoc: 600,
    closestScreen: "src/viewer/lab/waveView.ts",
    auditGap:
      "waveView.ts displays only one physics run at a time; engineers cannot overlay coarse/medium/fine mesh convergence curves or compare wave-slam vs. mudmat-entry side-by-side.",
    markers: [
      { kind: "PARTIAL", feature: "FM-24", badge: "PARTIAL · FM-24 · SYNCED RASTER+PLOT", gap: "Single-run sync exists in waveView.ts; needs unified time-cursor crosshair and zoom." },
      { kind: "NEW", feature: "FM-25", badge: "NEW · FM-25 · MESH CONVERGENCE OVERLAY" },
      { kind: "PARTIAL", feature: "FM-26", badge: "PARTIAL · FM-26 · CELL PROBE PIN TABLE", gap: "Single cell probe exists; missing multi-probe comparison list and CSV export." },
    ],
    tickets: [
      {
        id: "FM-24",
        source: "AUD-04",
        status: "partial",
        summary: "Synchronized alpha/pressure raster and zoomable force-time history",
        location: "src/viewer/lab/waveView.ts",
        does: "Links water-fraction / gauge-pressure raster frames with peak force & first-contact markers",
        blockedBy: "FM-04",
        accept: "Click 'Peak Fy' button; raster and history cursor jump to identical timestamp",
      },
      {
        id: "FM-25",
        source: "AUD-04",
        status: "new",
        summary: "Multi-mesh convergence curve overlay (coarse / medium / fine)",
        location: "src/viewer/sim/cfdCompareView.ts",
        does: "Plots peak force and max wall pressure across mesh levels with relative delta % badge",
        blockedBy: "FM-24",
        accept: "Toggle 'Overlay Mesh Levels'; coarse and fine histories render on shared time axis",
      },
      {
        id: "FM-26",
        source: "AUD-04",
        status: "partial",
        summary: "Multi-point cell probe table with pinned coordinates and CSV export",
        location: "src/viewer/sim/cfdCompareView.ts",
        does: "Lets engineer pin up to 6 (x, y) cells to track α and Pa across playback frames",
        blockedBy: "FM-24",
        accept: "Pin 2 probe cells and scrub time; both cells update live and export cleanly to CSV",
      },
    ],
    states: [
      {
        state: "wave-slam-peak",
        label: "Wave Slam @ Peak",
        entry: "2 Simulation > Wave slam > Click Peak |F|",
        data: "samples/physics/impact.physics.json",
        summary: "interFoam wet-bed bore impact at peak resultant force with 2 pinned wall probes and mesh delta table.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span>interFoam · Tube Wave Slam</span><span class="m-pill info">Peak @ 0.4120 s</span><span>Δ Mesh: 3.8%</span></div>
          <div class="m-kpis"><div><span>Resultant</span><b>48.20 kN/m</b></div><div><span>Max Wall p</span><b>94.60 kPa</b></div><div><span>Impulse X</span><b>11.42 kN·s/m</b></div><div><span>Max Co</span><b>0.48</b></div></div></div>`,
      },
    ],
    controls: [
      { does: "Jumps raster and history plot to Peak or First Contact timestamp", feature: "FM-24" },
      { does: "Toggles coarse/medium/fine mesh convergence overlay", feature: "FM-25" },
      { does: "Pins cell probes and exports time-history CSV", feature: "FM-26" },
    ],
    later: ["3D iso-surface VOF streaming from local OpenFOAM runs"],
  },
  {
    screen: "W-S10",
    slug: "joint-fea-studio",
    title: "Joint FEA Nodal Contour & Weld-Toe Path Studio",
    area: "Screening Physics Viewers",
    wave: "W3C",
    targetFile: "src/viewer/sim/jointFeaStudio.ts",
    maxLoc: 560,
    closestScreen: "src/viewer/lab/jointView.ts",
    auditGap:
      "jointView.ts supports axial/bending toggle but lacks multi-case envelope comparison, hot-spot extrapolation helper (CIDECT/DNV-RP-C203), and mesh-quality pass/fail badge.",
    markers: [
      { kind: "PARTIAL", feature: "FM-27", badge: "PARTIAL · FM-27 · NODAL CONTOUR", gap: "Three.js solid view exists; missing color-scale clamp and deformed-shape exaggeration slider." },
      { kind: "NEW", feature: "FM-28", badge: "NEW · FM-28 · HOT-SPOT PATH CHART" },
      { kind: "PARTIAL", feature: "FM-29", badge: "PARTIAL · FM-29 · JACOBIAN GATE", gap: "Shows raw numbers in dl; missing explicit quality threshold pill." },
    ],
    tickets: [
      {
        id: "FM-27",
        source: "AUD-04",
        status: "partial",
        summary: "3D solid nodal von Mises contour with scale clamp and displacement scale",
        location: "src/viewer/lab/jointView.ts",
        does: "Renders CalculiX solid mesh contours with interactive yield-cap slider and load-case switch",
        blockedBy: "FM-04",
        accept: "Switch Axial <-> Bending; contour ramp and peak MPa update with zero WebGL leaks",
      },
      {
        id: "FM-28",
        source: "AUD-04",
        status: "new",
        summary: "Weld-toe crown stress decay chart with 0.4t / 1.4t extrapolation markers",
        location: "src/viewer/sim/jointFeaStudio.ts",
        does: "Plots von Mises stress vs. distance from weld toe with DNV-RP-C203 read-out guides",
        blockedBy: "FM-27",
        accept: "Hover path points; displays exact distance_mm, MPa, and crown/nominal ratio",
      },
      {
        id: "FM-29",
        source: "AUD-04",
        status: "partial",
        summary: "Mesh quality & equilibrium residual verification badge",
        location: "src/viewer/sim/jointFeaStudio.ts",
        does: "Flags min scaled Jacobian, force residual, and moment residual against engineering thresholds",
        blockedBy: "FM-27",
        accept: "Displays green PASS pill when Jacobian >= 0.30 and residuals < 1e-3 relative",
      },
    ],
    states: [
      {
        state: "joint-axial",
        label: "1 MN Axial Case",
        entry: "2 Simulation > Joint FEA > 1 MN axial",
        data: "samples/physics/joint.physics.json",
        summary: "CalculiX contoured Y-joint showing crown von Mises decay and green Jacobian quality pill.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span>CalculiX · Welded Y-Joint (1 MN Axial)</span><span class="m-pill pass">Jacobian 0.64 · PASS</span></div>
          <div class="m-kpis"><div><span>Peak Mises</span><b>142.8 MPa</b></div><div><span>Max Motion</span><b>0.812 mm</b></div><div><span>Nominal</span><b>58.4 MPa</b></div><div><span>Crown/Nom</span><b>2.44×</b></div></div></div>`,
      },
    ],
    controls: [
      { does: "Switches load case and adjusts contour yield clamp", feature: "FM-27" },
      { does: "Inspects weld-toe path decay chart and exports path CSV", feature: "FM-28" },
      { does: "Expands mesh Jacobian and force/moment equilibrium diagnostics", feature: "FM-29" },
    ],
    later: ["In-plane + out-of-plane combined load superposition matrix"],
  },
  {
    screen: "W-S11",
    slug: "solver-job-queue",
    title: "Solver Job Queue & Local Docker/CLI Runner",
    area: "Screening Physics Viewers",
    wave: "W3C",
    targetFile: "src/viewer/sim/solverQueuePanel.ts",
    maxLoc: 440,
    closestScreen: "src/viewer/lab/studyPanel.ts",
    auditGap:
      "When geometry changes, saved solver runs silently mismatch until clicked; engineers need a freshness hash indicator and one-click CLI/Docker command runner.",
    markers: [
      { kind: "NEW", feature: "FM-30", badge: "NEW · FM-30 · RECIPE HASH FRESHNESS" },
      { kind: "NEW", feature: "FM-31", badge: "NEW · FM-31 · LOCAL SOLVER QUEUE" },
    ],
    tickets: [
      {
        id: "FM-30",
        source: "AUD-04",
        status: "new",
        summary: "Recipe-hash staleness badge across FEA, CFD, Wave Slam, Mudmat, and Joint runs",
        location: "src/viewer/sim/solverQueuePanel.ts",
        does: "Compares current CAD recipe hash against each loaded solver artifact and marks FRESH vs STALE",
        blockedBy: "FM-04",
        accept: "Change legWall from 50 to 55 mm; solver matrix immediately marks prior runs STALE",
      },
      {
        id: "FM-31",
        source: "AUD-04",
        status: "new",
        summary: "Local solver command builder (Gmsh, CalculiX, OpenFOAM, build123d) + dropzone",
        location: "src/viewer/sim/solverQueuePanel.ts",
        does: "Generates exact copyable CLI commands and accepts drag-drop of resulting *.physics.json runs",
        blockedBy: "FM-30",
        accept: "Click Copy CLI; exact `npm run sim:physics -- ...` command is copied to clipboard",
      },
    ],
    states: [
      {
        state: "queue-stale-check",
        label: "Freshness Matrix",
        entry: "2 Simulation > Solver Queue",
        data: "design.cad.recipe hash vs loaded solver runs",
        summary: "Shows all 5 solver cases with recipe hash match status and one-click local CLI commands.",
        previewHtml: `<div class="mock-card"><table class="m-tbl"><thead><tr><th>Case</th><th>Solver</th><th>Recipe Match</th><th>Action</th></tr></thead>
          <tbody><tr><td>Global Truss</td><td>Gmsh + CalculiX</td><td><span class="m-pill pass">FRESH</span></td><td>Inspect</td></tr>
          <tr><td>Wave Slam</td><td>OpenFOAM interFoam</td><td><span class="m-pill warn">STALE (wall Δ)</span></td><td>Copy CLI</td></tr>
          <tr><td>Welded Y-Joint</td><td>CalculiX C3D10</td><td><span class="m-pill pass">FRESH</span></td><td>Inspect</td></tr></tbody></table></div>`,
      },
    ],
    controls: [
      { does: "Checks recipe-hash freshness across all solver artifacts", feature: "FM-30" },
      { does: "Copies local CLI solver command or ingests dropped .physics.json", feature: "FM-31" },
    ],
    later: ["Live WebSocket stdout log tail from local Docker Compose solver container"],
  },
  {
    screen: "W-S12",
    slug: "procedure-multi-viewport",
    title: "Procedure 3D Playback, Multi-Viewport & Engineering HUD",
    area: "Procedure Playback",
    wave: "W3D",
    targetFile: "src/viewer/procedure/playbackStudio.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/main.ts",
    auditGap:
      "Procedure viewer has a single fixed orthographic camera, no speed multiplier, no loop-step toggle, and non-interactive telemetry HUD.",
    markers: [
      { kind: "PARTIAL", feature: "FM-32", badge: "PARTIAL · FM-32 · MULTI-VIEWPORT", gap: "Single Three.js canvas exists; missing synchronized 2D Elevation/Plan inset." },
      { kind: "NEW", feature: "FM-33", badge: "NEW · FM-33 · SPEED & STEP LOOP" },
      { kind: "PARTIAL", feature: "FM-34", badge: "PARTIAL · FM-34 · CAMERA BOOKMARKS", gap: "Static style camera only; missing per-step camera presets (Iso, Crane Tip, Seabed)." },
    ],
    tickets: [
      {
        id: "FM-32",
        source: "AUD-05",
        status: "partial",
        summary: "Synchronized 3D Procedure + live 2D Lift Elevation inset",
        location: "src/viewer/procedure/playbackStudio.ts",
        does: "Keeps 3D Three.js stage and 2D scaled elevation synced to exact timeline time t",
        blockedBy: "FM-05",
        accept: "Scrub timeline; both 3D jacket and 2D hook/sling elevation move in lockstep",
      },
      {
        id: "FM-33",
        source: "AUD-05",
        status: "new",
        summary: "Transport speed selector (0.25×..4×), loop active step, and frame-step keys",
        location: "src/viewer/procedure/transportBar.ts",
        does: "Adds speed multiplier, step loop toggle, and +/-0.1 s fine stepping to playback footer",
        blockedBy: "FM-32",
        accept: "Enable Loop Step on s3 and press Play; playback loops strictly inside s3 bounds",
      },
      {
        id: "FM-34",
        source: "AUD-05",
        status: "partial",
        summary: "Engineering camera presets (Iso, Boom Tip, Barge Deck, Seabed Target)",
        location: "src/viewer/procedure/cameraPresets.ts",
        does: "Switches deterministic camera viewpoints without mutating SceneState",
        blockedBy: "FM-32",
        accept: "Click 'Seabed Target'; camera frames mudmat touchdown zone deterministically",
      },
    ],
    states: [
      {
        state: "playback-active",
        label: "Playing Step s3 (1×)",
        entry: "3 Procedure > Play Step s3",
        data: "samples/jacket-lift.seq.json evaluated at t=14.2 s",
        summary: "3D viewport with interactive HUD (Hook 18.5 m, Slew 42°, Load 1,292 t) + speed/loop transport bar.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span>Camera: <b>Iso</b> · Boom Tip · Deck · Seabed</span><span>Overlay: <b>Sling Forces</b></span></div>
          <div class="m-kpis"><div><span>Hook Elev</span><b>+18.5 m</b></div><div><span>Slew</span><b>42°</b></div><div><span>Hook Load</span><b>1,292 t</b></div><div><span>Speed</span><b>1.0× · Loop Off</b></div></div></div>`,
      },
    ],
    controls: [
      { does: "Toggles synchronized 2D Lift Elevation picture-in-picture inset", feature: "FM-32" },
      { does: "Sets playback speed (0.25×–4×) and active-step loop toggle", feature: "FM-33" },
      { does: "Applies deterministic camera preset bookmark", feature: "FM-34" },
    ],
    later: ["One-click Blender film render queue trigger from transport bar"],
  },
  {
    screen: "W-S13",
    slug: "findings-pacing-voiceover",
    title: "Findings, Pacing Gate & Voice-Over Narration Rail",
    area: "Procedure Playback",
    wave: "W3D",
    targetFile: "src/viewer/procedure/diagnosticsRail.ts",
    maxLoc: 520,
    closestScreen: "src/viewer/main.ts",
    auditGap:
      "Right sidebar piles Steps, Findings, Pacing, Voiceover, and Assumed Values into one unstructured list; findings do not highlight 3D members or separate blockers from info.",
    markers: [
      { kind: "PARTIAL", feature: "FM-35", badge: "PARTIAL · FM-35 · TABBED INSPECTOR", gap: "Single vertical scroll dump; needs Steps / Findings / Pacing / VO tabs with badge counts." },
      { kind: "PARTIAL", feature: "FM-36", badge: "PARTIAL · FM-36 · ADR-0005 PACING BARS", gap: "Text-only pacing list; needs visual lead-in/motion/settle bar per shot." },
      { kind: "PARTIAL", feature: "FM-37", badge: "PARTIAL · FM-37 · VO CLIP PREVIEW", gap: "Only prints vo.note text; needs per-step clip duration and reading-speed indicator." },
    ],
    tickets: [
      {
        id: "FM-35",
        source: "AUD-05",
        status: "partial",
        summary: "Tabbed Procedure Inspector (Steps, Findings, Pacing, Voice-Over) with severity counts",
        location: "src/viewer/procedure/diagnosticsRail.ts",
        does: "Organizes procedure sidebar into crisp tabs and highlights offending 3D actor on Finding click",
        blockedBy: "FM-32",
        accept: "Click a warning in Findings tab; seeks to step and highlights the affected actor in 3D",
      },
      {
        id: "FM-36",
        source: "AUD-05",
        status: "partial",
        summary: "Visual ADR 0005 Pacing Gate timeline bars (lead-in / motion / settle)",
        location: "src/viewer/procedure/pacingBars.ts",
        does: "Renders proportional shot timing bars and blocks export badge whenever decideGate() === 'blocked'",
        blockedBy: "FM-35",
        accept: "Every step displays lead-in (0.5 s), motion, and settle segments matching buildPacingPlan()",
      },
      {
        id: "FM-37",
        source: "AUD-05",
        status: "partial",
        summary: "yravg-vo narration segment list with clip timing & missing-audio status",
        location: "src/viewer/procedure/diagnosticsRail.ts",
        does: "Displays each step's narration clipStart, speech duration, and 0.3 s / 0.7 s padding margins",
        blockedBy: "FM-35",
        accept: "When manifest.json is absent, shows clean 'Narration offline' state without console errors",
      },
    ],
    states: [
      {
        state: "pacing-gate-pass",
        label: "Pacing Gate PASS",
        entry: "3 Procedure > Inspector > Pacing tab",
        data: "compile().pacing + decideGate(pacing)",
        summary: "All 10 shots pass ADR 0005 reading-time and settle rules with green Export Ready badge.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span class="m-pill pass">EXPORT GATE · PASS</span><span>Findings: 0 Error · 1 Info</span><span>VO: 10/10 Clips</span></div>
          <div class="m-kv"><span>s3 Lift-off</span><b>0.5s lead · 6.0s move · 3.0s hold (9.5s)</b></div>
          <div class="m-kv"><span>s5 Splash-zone</span><b>0.5s lead · 8.0s move · 1.0s settle (9.5s)</b></div></div>`,
      },
    ],
    controls: [
      { does: "Switches inspector tabs (Steps / Findings / Pacing / VO)", feature: "FM-35" },
      { does: "Clicks a pacing bar to jump directly to shot start", feature: "FM-36" },
      { does: "Auditions individual step voice-over segment", feature: "FM-37" },
    ],
    later: ["Export gate override audit log with reviewer signature"],
  },
  {
    screen: "W-S14",
    slug: "cadswarm-split-bridge",
    title: "CadSwarmPlayer Split-Screen Authoring & TCP Live Bridge",
    area: "CadSwarmPlayer Integration",
    wave: "W3D",
    targetFile: "src/viewer/swarm/swarmBridgePanel.ts",
    maxLoc: 540,
    closestScreen: "cad-swarm-player/src/app.rs",
    auditGap:
      "Web Studio has zero visibility into CadSwarmPlayer (127.0.0.1:7890) or seq-to-dxf live streaming; engineers must switch to CLI scripts manually.",
    markers: [
      { kind: "NEW", feature: "FM-38", badge: "NEW · FM-38 · TCP BRIDGE STATUS" },
      { kind: "NEW", feature: "FM-39", badge: "NEW · FM-39 · LIVE STREAM STEP" },
      { kind: "NEW", feature: "FM-40", badge: "NEW · FM-40 · SPLIT A3 PREVIEW" },
    ],
    tickets: [
      {
        id: "FM-38",
        source: "AUD-06",
        status: "new",
        summary: "Local CadSwarmPlayer bridge status pill (port 7890) and reconnect",
        location: "src/viewer/swarm/swarmBridgePanel.ts",
        does: "Probes local bridge health and shows Connected / Not Running state with exact launch hint",
        blockedBy: "FM-04",
        accept: "When player is offline, displays clean 'Not connected' badge with zero unhandled rejections",
      },
      {
        id: "FM-39",
        source: "AUD-06",
        status: "new",
        summary: "Step & sheet selector (elevation / deck-plan / combined) + Stream Live button",
        location: "src/viewer/swarm/swarmBridgePanel.ts",
        does: "Compiles active step via seq-to-dxf bridge and streams JSONL entities to CadSwarmPlayer",
        blockedBy: "FM-38",
        accept: "Click 'Stream Step s3 (Combined)'; streams 312 entities and shows entity count + physics summary",
      },
      {
        id: "FM-40",
        source: "AUD-06",
        status: "new",
        summary: "In-browser split-screen preview of streamed 2D Method-Statement geometry",
        location: "src/viewer/swarm/swarmPreviewCanvas.ts",
        does: "Mirrors the compiled 2D elevation + deck-plan vector entities beside the .seq.json step list",
        blockedBy: "FM-39",
        accept: "Selecting Step s5 updates split preview radius, boom angle, and sling utilization immediately",
      },
    ],
    states: [
      {
        state: "swarm-connected",
        label: "Bridge Connected (:7890)",
        entry: "Header > 6 Swarm > Connected",
        data: "cad-swarm-player JSONL stream (312 entities)",
        summary: "Live split-screen showing Step s3 Combined sheet (R=40.0 m, Boom 72.1 m @ 60.9°, Util 51.7%).",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span class="m-pill pass">CadSwarmPlayer :7890 LIVE</span><span>Sheet: <b>Combined</b> · Step: <b>s3</b></span><span>312 Entities</span></div>
          <div class="m-kpis"><div><span>Radius</span><b>40.00 m</b></div><div><span>Boom</span><b>72.1 m @ 60.9°</b></div><div><span>Slings (4×)</span><b>24.0 m @ 69.3°</b></div><div><span>Leg Load</span><b>338.1 t</b></div></div></div>`,
      },
    ],
    controls: [
      { does: "Checks local CadSwarmPlayer TCP bridge connectivity", feature: "FM-38" },
      { does: "Streams selected step & sheet (elevation / deck-plan / combined) live", feature: "FM-39" },
      { does: "Toggles split-screen 2D vector preview alongside step controls", feature: "FM-40" },
    ],
    later: ["Multi-cursor playback speed scrubbing directly from web UI"],
  },
  {
    screen: "W-S15",
    slug: "a3-sheet-composer",
    title: "A3 Method-Statement Sheet Composer & Revision Block",
    area: "CadSwarmPlayer & Deliverables",
    wave: "W3D",
    targetFile: "src/viewer/swarm/sheetComposer.ts",
    maxLoc: 560,
    closestScreen: "cad-swarm-player/src/seq_to_dxf.rs",
    auditGap:
      "ISO A3 title block, revision block, BOM table, and batch lift-pack export exist only in Rust CLI flags; engineers cannot edit drawing metadata or preview A3 sheets in-browser.",
    markers: [
      { kind: "NEW", feature: "FM-41", badge: "NEW · FM-41 · A3 TITLE & REV BLOCK" },
      { kind: "NEW", feature: "FM-42", badge: "NEW · FM-42 · BATCH LIFT-PACK EXPORT" },
    ],
    tickets: [
      {
        id: "FM-41",
        source: "AUD-06",
        status: "new",
        summary: "ISO A3 (420×297 mm) sheet preview with editable Title Block & Revision rows",
        location: "src/viewer/swarm/sheetComposer.ts",
        does: "Previews 1..8 / A..F grid zones, SWL schedule, BOM, and editable Rev/Originator/Checker fields",
        blockedBy: "FM-40",
        accept: "Edit Drawing No. and Rev 0B; A3 title block preview updates live with FICTIONAL SAMPLE guard",
      },
      {
        id: "FM-42",
        source: "AUD-06",
        status: "new",
        summary: "Batch all-steps DXF / PDF Method-Statement lift-pack generator",
        location: "src/viewer/swarm/sheetComposer.ts",
        does: "Exports combined A3 sheets for all procedure steps in either paper-mm or 1:1 model-mm space",
        blockedBy: "FM-41",
        accept: "Click 'Export All 10 Steps (.dxf)'; produces clean AC1009 DXF bundle with valid TABLES",
      },
    ],
    states: [
      {
        state: "a3-preview",
        label: "ISO A3 Sheet Preview",
        entry: "6 Swarm > Sheet Composer",
        data: "A3 420x297 mm layout + Step s3 BOM",
        summary: "True-aspect ISO A3 engineering sheet with zone border, SWL schedule, BOM, and bottom-up Revision block.",
        previewHtml: `<div class="mock-card"><div class="m-a3"><div class="m-a3-main"><span>ISO A3 · 420 × 297 mm · SCALE 1:500</span><b>STEP S3 — LIFT-OFF &amp; 5 m HOLD (COMBINED ELEVATION + DECK PLAN)</b></div>
          <div class="m-a3-tb"><div><span>DWG NO</span><b>NB04-TI-MS-003</b></div><div><span>REV</span><b>0B · IFR</b></div><div><span>STATUS</span><b>FICTIONAL SAMPLE</b></div></div></div></div>`,
      },
    ],
    controls: [
      { does: "Updates A3 Title Block and bottom-up Revision Block metadata", feature: "FM-41" },
      { does: "Exports single or all-steps Method-Statement DXF bundle", feature: "FM-42" },
    ],
    later: ["Vector PDF lift-pack binder with cover sheet and table of contents"],
  },
  {
    screen: "W-S16",
    slug: "medr-register",
    title: "MEDR (Master Engineering Document Register)",
    area: "MEDR Register",
    wave: "W3E",
    targetFile: "src/viewer/medr/medrRegister.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap:
      "MEDR is completely absent; field/T&I engineers track procedures, CAD recipes, A3 DXFs, and solver runs across disconnected spreadsheets.",
    markers: [
      { kind: "NEW", feature: "FM-43", badge: "NEW · FM-43 · MEDR DELIVERABLE GRID" },
      { kind: "NEW", feature: "FM-44", badge: "NEW · FM-44 · REV & SIGN-OFF FLOW" },
      { kind: "NEW", feature: "FM-45", badge: "NEW · FM-45 · CRS COMMENT LINKING" },
    ],
    tickets: [
      {
        id: "FM-43",
        source: "AUD-07",
        status: "new",
        summary: "Master Engineering Document Register linking .seq, .cad, .dxf, and physics artifacts",
        location: "src/viewer/medr/medrRegister.ts",
        does: "Lists every project deliverable with Doc No, Discipline, Rev, Status (IFA/IFR/AFC), and one-click open",
        blockedBy: "FM-04",
        accept: "Click Doc NB04-TI-MS-003 in MEDR; opens exact Step s3 A3 sheet in Studio",
      },
      {
        id: "FM-44",
        source: "AUD-07",
        status: "new",
        summary: "Revision lifecycle tracker (0A -> 0B IFR -> 0C AFC) with Originator/Checker/Approver",
        location: "src/viewer/medr/medrModel.ts",
        does: "Enforces pure state transitions and blocks AFC issue if any Pacing Gate or Error Finding is open",
        blockedBy: "FM-43",
        accept: "Attempt AFC promotion with open error finding; blocked with explicit finding count",
      },
      {
        id: "FM-45",
        source: "AUD-07",
        status: "new",
        summary: "Open CRS (Comment Resolution Sheet) counter & filter per MEDR row",
        location: "src/viewer/medr/medrRegister.ts",
        does: "Displays open vs closed CRS comment badges and filters register by discipline or status",
        blockedBy: "FM-43",
        accept: "Filter by 'Open CRS > 0'; table isolates only deliverables awaiting engineer response",
      },
    ],
    states: [
      {
        state: "medr-populated",
        label: "MEDR Active Register",
        entry: "Header > 5 MEDR",
        data: "samples/north-basin-b04.medr.json (fictional)",
        summary: "Register of 6 linked engineering documents with IFA/IFR/AFC pills, CRS counts, and quick-open actions.",
        previewHtml: `<div class="mock-card"><table class="m-tbl"><thead><tr><th>Doc No</th><th>Title</th><th>Type</th><th>Rev</th><th>Status</th><th>CRS</th></tr></thead>
          <tbody><tr><td>NB04-ST-CD-001</td><td>Jacket 4-Leg Parametric CAD</td><td>.cad.json</td><td>0C</td><td><span class="m-pill pass">AFC</span></td><td>0 open</td></tr>
          <tr class="sel"><td>NB04-TI-PR-002</td><td>Offshore Jacket Lift Procedure</td><td>.seq.json</td><td>0B</td><td><span class="m-pill warn">IFR</span></td><td>2 open</td></tr>
          <tr><td>NB04-TI-MS-003</td><td>Step s3 Lift Elevation &amp; Plan</td><td>.dxf (A3)</td><td>0B</td><td><span class="m-pill info">IFA</span></td><td>1 open</td></tr></tbody></table></div>`,
      },
    ],
    controls: [
      { does: "Filters MEDR by discipline, status, or open CRS count and opens linked artifact", feature: "FM-43" },
      { does: "Promotes document revision with Pacing/Findings pre-check", feature: "FM-44" },
      { does: "Opens CRS comment drawer for the selected MEDR row", feature: "FM-45" },
    ],
    later: ["Import/Export Aconex & Procore MEDR CSV templates"],
  },
  {
    screen: "W-S17",
    slug: "procedure-gantt-spread",
    title: "Procedure Gantt & Marine Spread Resource Schedule",
    area: "Gantt & 4D Schedule",
    wave: "W3E",
    targetFile: "src/viewer/schedule/procedureGantt.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/main.ts",
    auditGap:
      "Procedure steps exist only as a vertical list; field engineers need a time-scaled Gantt with critical-path holds, marine spread swimlanes, and weather-window float.",
    markers: [
      { kind: "NEW", feature: "FM-46", badge: "NEW · FM-46 · PROCEDURE GANTT" },
      { kind: "NEW", feature: "FM-47", badge: "NEW · FM-47 · MARINE SPREAD LANES" },
    ],
    tickets: [
      {
        id: "FM-46",
        source: "AUD-08",
        status: "new",
        summary: "Time-scaled Procedure Gantt bidirectionally synced with .seq.json & scrubber",
        location: "src/viewer/schedule/procedureGantt.ts",
        does: "Renders step bars, hold diamonds, and live playhead synchronized with evaluate(timeline, t)",
        blockedBy: "FM-06",
        accept: "Click bar s5 in Gantt; 3D procedure seeks to s5 start and playhead aligns to T+02:15",
      },
      {
        id: "FM-47",
        source: "AUD-08",
        status: "new",
        summary: "Marine spread resource swimlanes (HLV-9000, Cargo Barge CB-12, Tugs, ROV)",
        location: "src/viewer/schedule/spreadLanes.ts",
        does: "Shows equipment occupancy, standby buffers, and weather-window contingency float",
        blockedBy: "FM-46",
        accept: "Displays total 4h 35m operational duration + 1h 30m weather contingency buffer",
      },
    ],
    states: [
      {
        state: "gantt-spread",
        label: "Gantt + Spread Lanes",
        entry: "Header > 4 Gantt & 4D > Gantt view",
        data: "compile(procedure).timeline.steps",
        summary: "Horizontal Gantt bars for s1..s10 with hold diamonds, red playhead, and vessel occupancy lanes.",
        previewHtml: `<div class="mock-card"><div class="m-gantt">
          <div class="m-g-row"><span>s1 Rigging</span><div class="m-g-track"><i style="left:0%;width:14%">20m</i></div></div>
          <div class="m-g-row"><span>s3 Lift-off ◆</span><div class="m-g-track"><i class="accent" style="left:22%;width:24%">35m · HOLD</i></div></div>
          <div class="m-g-row"><span>s5 Splash-zone</span><div class="m-g-track"><i style="left:48%;width:18%">25m</i></div></div>
          <div class="m-g-row"><span>s8 Set-down ◆</span><div class="m-g-track"><i style="left:70%;width:22%">30m</i></div></div>
        </div><div class="m-subbar"><span>Spread: HLV-9000 · CB-12 · 2× AHT · WROV</span><span>Total: 4h 35m + 1h 30m Weather Float</span></div></div>`,
      },
    ],
    controls: [
      { does: "Clicks or drags Gantt step bar to seek 3D timeline or adjust duration", feature: "FM-46" },
      { does: "Toggles marine spread resource swimlanes and weather contingency float", feature: "FM-47" },
    ],
    later: ["Primavera P6 (.xer) / Solvarium schedule interchange"],
  },
  {
    screen: "W-S18",
    slug: "fourd-clock-tide-crs",
    title: "4D Clock, Tide/Weather Window & Redline/CRS Review",
    area: "4D Clock & Field Review",
    wave: "W3E",
    targetFile: "src/viewer/schedule/fourDClockPanel.ts",
    maxLoc: 620,
    closestScreen: "sharing/team.js",
    auditGap:
      "T+HH:MM clock has no calendar/tide/weather-window context (LAT clearance, Hs/Tp limits), and team feedback lives in a disconnected Shadow DOM modal with no 2D/3D redline pins.",
    markers: [
      { kind: "NEW", feature: "FM-48", badge: "NEW · FM-48 · 4D CLOCK & TIDE CURVE" },
      { kind: "NEW", feature: "FM-49", badge: "NEW · FM-49 · HS/WIND OPERABILITY" },
      { kind: "PARTIAL", feature: "FM-50", badge: "PARTIAL · FM-50 · PINNED 2D/3D CRS", gap: "sharing/team.js captures text notes only; needs coordinate-pinned redlines linked to MEDR." },
    ],
    tickets: [
      {
        id: "FM-48",
        source: "AUD-09",
        status: "new",
        summary: "4D Calendar Clock (UTC / Local) synchronized with tidal height curve (LAT/MSL)",
        location: "src/viewer/schedule/fourDClockPanel.ts",
        does: "Maps T+HH:MM to real operational start time and plots tide level against under-keel / seabed clearance",
        blockedBy: "FM-46",
        accept: "Shift T0 start by +2 hours; tidal elevation at Step s5 splash-zone updates automatically",
      },
      {
        id: "FM-49",
        source: "AUD-09",
        status: "new",
        summary: "Weather-window operability strip (Hs, Tp, Wind kt) against lift limits",
        location: "src/viewer/schedule/weatherWindow.ts",
        does: "Overlays forecast Hs (m) and wind (kt) against max allowable lift criteria (Hs <= 1.5 m, Wind <= 20 kt)",
        blockedBy: "FM-48",
        accept: "Highlights green GO window vs amber/red NO-GO window across the 24-hour forecast",
      },
      {
        id: "FM-50",
        source: "AUD-09",
        status: "partial",
        summary: "Pinned 2D/3D engineering redline & CRS review threads (replacing team.js modal)",
        location: "src/viewer/review/crsPinLayer.ts",
        does: "Anchors CRS comments to exact (stepId, x, y, z) coordinates and syncs open count to MEDR",
        blockedBy: "FM-45",
        accept: "Drop pin on Padeye LP2 in Step s3; clicking pin later seeks to s3 and focuses LP2",
      },
    ],
    states: [
      {
        state: "fourd-go-window",
        label: "4D Clock · GO Window",
        entry: "Header > 4 Gantt & 4D > 4D Clock & Tide",
        data: "Fictional 24h tide + Hs/wind forecast + CRS pins",
        summary: "T0 = 06:00 LT, Slack High Tide +1.4 m LAT, Hs 0.9 m (GO <= 1.5 m), 2 pinned CRS threads.",
        previewHtml: `<div class="mock-card"><div class="m-subbar"><span class="m-pill pass">WEATHER GO · Hs 0.9 m / 12 kt</span><span>4D Clock: <b>07:35 LT (T+01:35)</b></span><span>Tide: <b>+1.42 m LAT</b></span></div>
          <div class="m-kv"><span>CRS-014 (Pin @ LP2, s3)</span><b>Verify 150 t shackle bow clearance · Open</b></div>
          <div class="m-kv"><span>CRS-015 (Pin @ Deck, s1)</span><b>Confirm sea-fastening cut sequence · Resolved</b></div></div>`,
      },
    ],
    controls: [
      { does: "Adjusts operational T0 start time and recomputes tidal clearance", feature: "FM-48" },
      { does: "Checks forecast Hs/Tp/Wind against allowable lift operability limits", feature: "FM-49" },
      { does: "Drops or focuses coordinate-pinned 2D/3D CRS redline threads", feature: "FM-50" },
    ],
    later: ["Live MetOcean GRIB/JSON forecast file import"],
  },
];
