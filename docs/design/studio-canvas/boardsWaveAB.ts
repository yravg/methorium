/**
 * Methorium Wave 3G — Boards W-S01..W-S09 (Shipped Wave 3A–3F Current-Chrome Mockups)
 * Strictly fictional offshore sample data only (Four-Leg Jacket Lift, HLV-9000, CB-12).
 */

import {
  dimCallout,
  renderAppHeaderMock,
  renderProjectRailMock,
  renderSubToolbarMock,
  type BoardSpec,
} from "./boardTypes.js";

export const BOARDS_AB: readonly BoardSpec[] = [
  {
    screen: "W-S01",
    slug: "studio-shell-browser",
    title: "Three-Frame Studio Shell & Project Browser",
    wave: "W3A",
    shippedWave: "Wave 3A",
    area: "AUD-01 · Workspace Shell",
    targetFile: "src/viewer/shell/studioShell.ts",
    maxLoc: 480,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap: "Shipped in Wave 3A: collapsible left Project Browser drawer, fictional provenance badges, and ⌘K Command Palette.",
    markers: [
      { kind: "NEW", feature: "FM-01", badge: "NEW · FM-01 · PROJECT BROWSER" },
      { kind: "NEW", feature: "FM-02", badge: "NEW · FM-02 · PROVENANCE BADGE" },
      { kind: "NEW", feature: "FM-03", badge: "NEW · FM-03 · ⌘K COMMAND PALETTE" },
    ],
    tickets: [
      { id: "FM-01", source: "AUD-01", status: "new", summary: "Collapsible left Project & Asset Browser drawer", location: "src/viewer/shell/projectBrowser.ts", does: "Lists bundled fictional samples and sidecar-generated STEP/GLB/SEQ assets", blockedBy: "none", accept: "Click project row to open STEP in CAD or SEQ in Procedure; collapses cleanly on mobile" },
      { id: "FM-02", source: "AUD-01", status: "new", summary: "Fictional vs. Generated provenance pill on every project card", location: "src/viewer/shell/projectBrowser.ts", does: "Tags bundled samples as FICTIONAL SAMPLE and sidecar exports as GENERATED · FICTIONAL", blockedBy: "FM-01", accept: "Provenance badge updates live when switching active project" },
      { id: "FM-03", source: "AUD-01", status: "new", summary: "⌘K / Ctrl+K keyboard Command Palette", location: "src/viewer/shell/commandPalette.ts", does: "Multi-token fuzzy search across stages, W-S03..W-S10 tools, units, and projects", blockedBy: "FM-01", accept: "Press ⌘K, type 'crane', press Enter; navigates directly to Crane Chart" },
    ],
    states: [
      {
        state: "shell-default",
        label: "Three-Frame Shell",
        entry: "App load · Projects drawer open",
        data: "samples/jacket-lift.seq.json + :8010/projects",
        summary: "Current shipped Wave 3A–3F three-frame chrome: Project Browser rail + center CAD/Sim stage + right inspector.",
        previewHtml: `${renderAppHeaderMock("cad")}
          ${renderSubToolbarMock(["3D model", "2D draft", "Weight & CoG", "OSNAP & Layers"], "3D model")}
          <div class="mock-3frame">
            ${renderProjectRailMock("jacket")}
            <div class="m-stage">
              <div class="m-bar"><b>Four-Leg Jacket Assembly</b>${dimCallout("H", "44.0 m")}</div>
              <svg class="m-svg" viewBox="0 0 260 112" aria-label="Jacket elevation blueprint">
                <line x1="20" y1="96" x2="240" y2="96" stroke="#38bdf8" stroke-dasharray="4 3" stroke-width="1"/>
                <polygon points="92,20 168,20 194,96 66,96" fill="none" stroke="#eaf4ff" stroke-width="1.8"/>
                <line x1="92" y1="20" x2="181" y2="58" stroke="#2dd4bf" stroke-width="1.2"/>
                <line x1="168" y1="20" x2="79" y2="58" stroke="#2dd4bf" stroke-width="1.2"/>
                <line x1="79" y1="58" x2="194" y2="96" stroke="#2dd4bf" stroke-width="1.2"/>
                <line x1="181" y1="58" x2="66" y2="96" stroke="#2dd4bf" stroke-width="1.2"/>
                <text x="130" y="14" text-anchor="middle" fill="#67e8f9" font-size="8.5" font-family="ui-monospace,monospace">TOP BAY 12×12 m · BASE 22×22 m</text>
              </svg>
              <div class="m-kpis"><div><span>Dry mass</span><b>713.3 t</b></div><div><span>Volume</span><b>90.9 m³</b></div><div><span>CoG Y</span><b>19.34 m</b></div><div><span>Members</span><b>44 + 4</b></div></div>
            </div>
            <div class="m-side">
              <div class="m-hd">DESIGN BASIS / SI</div>
              <div class="m-kv"><span>Height</span><b>44 m</b></div>
              <div class="m-kv"><span>Leg OD</span><b>1.6 m</b></div>
              <div class="m-kv"><span>Sling L</span><b>24 m</b></div>
              <div class="m-btn-row"><span class="m-btn primary">Review sim →</span></div>
            </div>
          </div>`,
      },
      {
        state: "command-palette",
        label: "⌘K Command Palette",
        entry: "Header ⌘K button or Cmd+K",
        data: "Live stage, tool & project index",
        summary: "Instant keyboard navigation across all shipped Wave 3A–3F surfaces without touching the mouse.",
        previewHtml: `${renderAppHeaderMock("cad")}
          <div class="m-palette">
            <div class="m-pal-in">&gt; crane / cfd / joint / seq…</div>
            <div class="m-pal-row active"><span>Open Crane Chart &amp; DNV Skew-Load (W-S08)</span><span class="bp-tag">Tools</span></div>
            <div class="m-pal-row"><span>Open Transient CFD History &amp; Cell Probes (W-S09)</span><span class="bp-tag">Tools</span></div>
            <div class="m-pal-row"><span>Open Joint FEA Nodal &amp; Weld-Toe Studio (W-S10)</span><span class="bp-tag">Tools</span></div>
            <div class="m-pal-row"><span>Open .seq.json Procedure Authoring Editor (W-S03)</span><span class="bp-tag">Authoring</span></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-01", does: "Toggles collapsible left Project Browser drawer" },
      { feature: "FM-02", does: "Displays FICTIONAL SAMPLE / GENERATED provenance pill" },
      { feature: "FM-03", does: "Opens ⌘K fuzzy Command Palette" },
    ],
    later: ["Cloud Drive folder sync"],
  },
  {
    screen: "W-S02",
    slug: "stage-ribbon-layout",
    title: "Workspace Header, Stage Ribbon & Layout Presets",
    wave: "W3A",
    shippedWave: "Wave 3A",
    area: "AUD-01 · Navigation Ribbon",
    targetFile: "src/viewer/shell/stageRibbon.ts",
    maxLoc: 360,
    closestScreen: "index.html",
    auditGap: "Shipped in Wave 3A: unified 4-stage ribbon (0 Studio, 1 CAD, 2 Simulation, 3 Procedure) with SI/mm-t units, Single/2-Up layout, and Saved/Unsaved indicator.",
    markers: [
      { kind: "PARTIAL", feature: "FM-04", badge: "PARTIAL · FM-04 · 4-STAGE RIBBON", gap: "Extended from 3 to 4 stages with Projects, Units, and Dirty state." },
      { kind: "NEW", feature: "FM-05", badge: "NEW · FM-05 · UNITS & LAYOUT PRESETS" },
    ],
    tickets: [
      { id: "FM-04", source: "AUD-01", status: "partial", summary: "Four-stage engineering ribbon with live Saved/Unsaved pill", location: "src/viewer/shell/stageRibbon.ts", does: "Routes cleanly between 3D Studio, CAD, Simulation, and Procedure with dirty-state guard", blockedBy: "none", accept: "Editing any CAD input flips pill from Saved to Unsaved until applied" },
      { id: "FM-05", source: "AUD-01", status: "new", summary: "SI (m/kg) vs. Metric (mm/t) unit switch and Single/2-Up preset", location: "src/viewer/shell/stageRibbon.ts", does: "Updates body[data-units] and body[data-layout-preset] across workspace surfaces", blockedBy: "FM-04", accept: "Click SI · m/kg; toggles to Metric · mm/t with zero layout shift" },
    ],
    states: [
      {
        state: "ribbon-saved",
        label: "Saved · SI",
        entry: "Global #workspace-head",
        data: "body[data-units='si']",
        summary: "Unified header bar verified across 1440px, 1024px, and 390px viewports with zero horizontal overflow.",
        previewHtml: `${renderAppHeaderMock("sim", "Saved")}
          <div class="m-kpis"><div><span>Active Stage</span><b>2 Simulation</b></div><div><span>Units</span><b>SI · m/kg</b></div><div><span>Layout</span><b>Single</b></div><div><span>Dirty State</span><b class="ok">Saved</b></div></div>`,
      },
    ],
    controls: [
      { feature: "FM-04", does: "Switches active stage across 0 Studio / 1 CAD / 2 Sim / 3 Procedure" },
      { feature: "FM-05", does: "Toggles SI/Metric display units and Single/2-Up layout preset" },
    ],
    later: ["Custom keyboard shortcut editor"],
  },
  {
    screen: "W-S03",
    slug: "seq-procedure-authoring",
    title: "Local .seq.json Procedure Authoring Editor",
    wave: "W3B",
    shippedWave: "Wave 3D",
    area: "AUD-02 · In-App Authoring",
    targetFile: "src/viewer/shell/seqAuthoringPanel.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/lab/workspace.ts",
    auditGap: "Shipped in Wave 3D: modal split-pane step table + live raw JSON editor validated via src/core parseProcedure() + compile() and 5 offshore action templates.",
    markers: [
      { kind: "NEW", feature: "FM-06", badge: "NEW · FM-06 · STEP TABLE EDITOR" },
      { kind: "NEW", feature: "FM-07", badge: "NEW · FM-07 · LIVE ZOD DIAGNOSTICS" },
      { kind: "NEW", feature: "FM-08", badge: "NEW · FM-08 · 5 ACTION TEMPLATES" },
    ],
    tickets: [
      { id: "FM-06", source: "AUD-02", status: "new", summary: "Structured step table with inline edits and row reorder", location: "src/viewer/shell/seqAuthoring.ts", does: "Edits step title, duration, action parameter, and step order with delta pill", blockedBy: "FM-04", accept: "Reorder s3 and edit duration; delta pill updates immediately" },
      { id: "FM-07", source: "AUD-02", status: "new", summary: "Split raw .seq.json editor with live src/core Zod validation", location: "src/viewer/shell/seqAuthoring.ts", does: "Runs parseProcedure() + compile() live and prints exact field path diagnostics", blockedBy: "FM-06", accept: "Invalid duration triggers inline error banner without crashing" },
      { id: "FM-08", source: "AUD-02", status: "new", summary: "5 pre-validated offshore lift action templates", location: "src/viewer/shell/seqAuthoring.ts", does: "Inserts Lift-off, Slew overboard, Splash lowering, Seabed set-down, or Barge sail", blockedBy: "FM-06", accept: "Click '+ Splash-zone lowering'; appends valid step and updates total minutes" },
    ],
    states: [
      {
        state: "seq-split-dialog",
        label: "Split Table + JSON",
        entry: "Files ▾ → Author .seq.json… or ⌘K",
        data: "samples/jacket-lift.seq.json",
        summary: "Current shipped Wave 3D dialog: action template strip, structured step table on left, Zod-validated JSON on right.",
        previewHtml: `<div class="m-bar"><b>Local .seq.json Procedure Authoring</b><span class="m-pill warn">Δ +1 steps · +30 min</span><span class="m-btn primary">Apply to Timeline</span></div>
          <div class="m-btn-row"><span class="m-btn">+ Lift-off</span><span class="m-btn">+ Slew</span><span class="m-btn">+ Splash Lower</span><span class="m-btn">+ Set-down</span><span class="m-btn">+ Barge Clear</span></div>
          <div class="mock-split">
            <div class="m-pane">
              <div class="m-hd">STEP TABLE (11 STEPS · 370 MIN)</div>
              <div class="m-tbl-wrap"><table class="m-tbl"><thead><tr><th>ID</th><th>Action</th><th>Title</th><th>Min</th></tr></thead><tbody>
                <tr><td><code>s1</code></td><td>sail</td><td>Barge moored</td><td>40</td></tr>
                <tr class="sel"><td><code>s3</code></td><td>hoist</td><td>Lift off + 5m hold</td><td>45</td></tr>
                <tr><td><code>s6</code></td><td>lower</td><td>Splash zone</td><td>30</td></tr>
              </tbody></table></div>
            </div>
            <div class="m-pane">
              <div class="m-hd">RAW .SEQ.JSON · ZOD PASS</div>
              <pre class="m-code">{ "schemaVersion": "0.1", "fictional": true,
  "steps": [{ "id": "s3", "action": "hoist", "by": 5 }] }</pre>
            </div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-06", does: "Edits, reorders, or deletes procedure steps inline" },
      { feature: "FM-07", does: "Validates raw JSON via src/core parseProcedure + compile" },
      { feature: "FM-08", does: "Appends pre-validated offshore lift action templates" },
    ],
    later: ["Multi-user CRDT live editing"],
  },
  {
    screen: "W-S04",
    slug: "3d-studio-design-try-build",
    title: "3D Studio (?mode=studio): Design it · Try it · Build it",
    wave: "W3A",
    shippedWave: "Wave 3A + 3C",
    area: "DIR-3DS · Parametric CAD & MuJoCo Sidecar",
    targetFile: "src/viewer/studioTab.ts",
    maxLoc: 680,
    closestScreen: "src/viewer/studioTab.ts",
    auditGap: "Shipped in Wave 3A & 3C: sliders + offline build123d Python editor (Design it), wired POST /mujoco-test stability summary (Try it), and one-click POST /export-workflow provenance card (Build it).",
    markers: [
      { kind: "NEW", feature: "FM-09", badge: "NEW · FM-09 · DESIGN IT (SLIDERS + PYTHON)" },
      { kind: "NEW", feature: "FM-10", badge: "NEW · FM-10 · TRY IT (MUJOCO STABILITY)" },
      { kind: "NEW", feature: "FM-11", badge: "NEW · FM-11 · BUILD IT (EXPORT WORKFLOW)" },
    ],
    tickets: [
      { id: "FM-09", source: "DIR-3DS", status: "new", summary: "Real-time sliders + offline Python build123d script editor", location: "src/viewer/studioTab.ts", does: "Compiles parametric jacket/spreader via isolated :8010/compile to .glb + .step", blockedBy: "none", accept: "Edit script offline, switch tabs cleanly, and compile when sidecar is online" },
      { id: "FM-10", source: "DIR-3DS", status: "new", summary: "MuJoCo drop + lateral push stability results panel", location: "src/viewer/shell/studioTryBuild.ts", does: "Calls POST /mujoco-test and renders settling time, max tilt, residual oscillation, and pass/fail pills", blockedBy: "FM-09", accept: "Updates KPI from 'Not tested' to PASS/FAIL or honest Offline error" },
      { id: "FM-11", source: "DIR-3DS", status: "new", summary: "One-click Build it export to solver .step and fictional .seq.json", location: "src/viewer/shell/studioTryBuild.ts", does: "Calls POST /export-workflow, copies .step to services/solvers/input/, renders provenance + links", blockedBy: "FM-10", accept: "Shows EXPORTED + FICTIONAL SAMPLE badges with Open in CAD / Procedure links" },
    ],
    states: [
      {
        state: "studio-try-it",
        label: "Try it · MuJoCo",
        entry: "0 3D Studio → Try it",
        data: "POST :8010/mujoco-test",
        summary: "Current shipped Wave 3C Try it panel: lateral push force input, settling time, max tilt, residual oscillation, and pass/fail check badges.",
        previewHtml: `${renderAppHeaderMock("studio")}
          <div class="mock-split">
            <div class="m-stage">
              <div class="m-bar"><b>3D Preview · studio-jacket.glb</b><span class="m-pill pass">PASS · 2.1°</span></div>
              <div class="m-kpis"><div><span>Settle</span><b>1.45 s</b></div><div><span>Max Tilt</span><b class="ok">2.1°</b></div><div><span>Osc.</span><b class="ok">0.22°</b></div><div><span>Slip</span><b class="ok">0.06 m</b></div></div>
            </div>
            <div class="m-pane">
              <div class="m-hd">TRY IT · MUJOCO STABILITY</div>
              <div class="m-kv"><span>Lateral Push</span><b>50 kN</b></div>
              <div class="m-btn-row"><span class="m-pill pass">Tilt &lt; 10°</span><span class="m-pill pass">Osc &lt; 1.5°</span><span class="m-pill pass">Slip &lt; 0.5m</span></div>
              <div class="m-btn-row"><span class="m-btn primary">Rerun MuJoCo</span><span class="m-btn">Send .STEP to Solver</span></div>
            </div>
          </div>`,
      },
      {
        state: "studio-build-it",
        label: "Build it · Export",
        entry: "0 3D Studio → Build it",
        data: "POST :8010/export-workflow",
        summary: "Current shipped Wave 3C Build it success card with provenance badge, solver .step & .seq.json paths, and stage handoff links.",
        previewHtml: `${renderAppHeaderMock("studio")}
          <div class="m-pane">
            <div class="m-bar"><b>Workflow Exported</b><span class="m-pill pass">EXPORTED</span><span class="m-pill info">FICTIONAL SAMPLE</span></div>
            <div class="m-kv"><span>Solver STEP</span><code>services/solvers/input/studio-jacket.step</code></div>
            <div class="m-kv"><span>Linked SEQ</span><code>samples/generated/studio-jacket.seq.json</code></div>
            <div class="m-btn-row"><span class="m-btn primary">Open in CAD (?step=)</span><span class="m-btn">Open Procedure Animation</span></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-09", does: "Compiles sliders or Python script via :8010/compile" },
      { feature: "FM-10", does: "Runs MuJoCo drop + push stability check via :8010/mujoco-test" },
      { feature: "FM-11", does: "Exports .step + fictional .seq.json via :8010/export-workflow" },
    ],
    later: ["Parametric rigging hardware library"],
  },
  {
    screen: "W-S05",
    slug: "weight-control-cog",
    title: "Interactive CAD Take-Off, Weight Control & CoG Envelope",
    wave: "W3B",
    shippedWave: "Wave 3D",
    area: "AUD-03 · Weight Control & MTO",
    targetFile: "src/viewer/shell/weightControlPanel.ts",
    maxLoc: 520,
    closestScreen: "src/viewer/lab/design.ts",
    auditGap: "Shipped in Wave 3D: interactive sortable MTO table + CSV export, Dry/+5% Growth/Rigging/DAF/SWL breakdown, and SVG plan-view CoG ellipse with 4-leg load split.",
    markers: [
      { kind: "NEW", feature: "FM-12", badge: "NEW · FM-12 · SORTABLE MTO + CSV" },
      { kind: "NEW", feature: "FM-13", badge: "NEW · FM-13 · GROWTH & DAF ROLLUP" },
      { kind: "NEW", feature: "FM-14", badge: "NEW · FM-14 · COG ELLIPSE & SLING SPLIT" },
    ],
    tickets: [
      { id: "FM-12", source: "AUD-03", status: "new", summary: "Interactive MTO table matching takeoff() to <0.01 t", location: "src/viewer/shell/weightControl.ts", does: "Filters/sorts legs, braces, and mudmats with one-click CSV export", blockedBy: "FM-04", accept: "Total dry mass matches design.ts#takeoff() within 0.01 t" },
      { id: "FM-13", source: "AUD-03", status: "new", summary: "Weight control rollup (Dry, +5% Growth, Rigging, DAF, SWL%)", location: "src/viewer/shell/weightControl.ts", does: "Computes lifted hook weight, submerged weight, and crane utilization", blockedBy: "FM-12", accept: "Adjusting DAF updates lifted weight and SWL % live" },
      { id: "FM-14", source: "AUD-03", status: "new", summary: "SVG plan-view CoG shift ellipse & 4-leg bilinear sling split", location: "src/viewer/shell/weightControl.ts", does: "Shifts CoG ±0.5m and computes P1..P4 tensions and skew factor", blockedBy: "FM-12", accept: "Zero SVG label clipping across 1440px, 1024px, and 390px" },
    ],
    states: [
      {
        state: "weight-cog-default",
        label: "Weight & CoG Tab",
        entry: "1 CAD & drafting → Weight & CoG",
        data: "design.cad.members + takeoff()",
        summary: "Current shipped Wave 3D CAD sub-tab combining MTO rollup with live CoG tolerance ellipse and 4-leg sling split.",
        previewHtml: `${renderAppHeaderMock("cad")}
          ${renderSubToolbarMock(["3D model", "2D draft", "Weight & CoG", "OSNAP & Layers"], "Weight & CoG")}
          <div class="m-kpis"><div><span>Dry Steel</span><b>713.3 t</b></div><div><span>+5% Growth</span><b>749.0 t</b></div><div><span>Hook (DAF)</span><b>861.3 t</b></div><div><span>Skew</span><b class="ok">1.04×</b></div></div>
          <div class="mock-split">
            <div class="m-pane"><div class="m-hd">COG ENVELOPE (±0.5M)</div><div class="m-kv"><span>P1 / P2</span><b>224 t / 206 t</b></div><div class="m-kv"><span>P3 / P4</span><b>218 t / 213 t</b></div></div>
            <div class="m-pane"><div class="m-hd">MTO GROUPS (CSV READY)</div><div class="m-kv"><span>Main Legs (12)</span><b>412.6 t</b></div><div class="m-kv"><span>Braces + Mats</span><b>300.7 t</b></div></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-12", does: "Sorts/filters MTO rows and exports jacket-takeoff.csv" },
      { feature: "FM-13", does: "Adjusts fabrication growth % and rigging allowance" },
      { feature: "FM-14", does: "Shifts CoG X/Z sliders to recompute 4-leg sling split" },
    ],
    later: ["Weighing-cell import (.xlsx)"],
  },
  {
    screen: "W-S06",
    slug: "drafting-osnap-layers",
    title: "2D Drafting Sheet, OSNAP & Layer/ACI Manager",
    wave: "W3B",
    shippedWave: "Wave 3E",
    area: "AUD-03 · Precision 2D Drafting",
    targetFile: "src/viewer/shell/draftingToolsPanel.ts",
    maxLoc: 620,
    closestScreen: "src/viewer/lab/draft.ts",
    auditGap: "Shipped in Wave 3E: pure OSNAP (END/MID/CEN/INT) + F8 Ortho lock, associative linear dimension chains with DIM_ANNOT DXF export, and 12-layer AutoCAD ACI manager.",
    markers: [
      { kind: "NEW", feature: "FM-15", badge: "NEW · FM-15 · OSNAP + F8 ORTHO" },
      { kind: "NEW", feature: "FM-16", badge: "NEW · FM-16 · DIM_ANNOT DXF CHAINS" },
      { kind: "NEW", feature: "FM-17", badge: "NEW · FM-17 · 12-LAYER ACI MANAGER" },
    ],
    tickets: [
      { id: "FM-15", source: "AUD-03", status: "new", summary: "Pure OSNAP target engine (END/MID/CEN/INT) + F8 Ortho lock", location: "src/viewer/shell/draftingTools.ts", does: "Extracts plan-view snap vertices and toggles F8 orthogonal constraint", blockedBy: "FM-04", accept: "Press F8 to toggle ORTHO; nearest snap badge updates live" },
      { id: "FM-16", source: "AUD-03", status: "new", summary: "Associative linear dimension chains + ASCII DXF export", location: "src/viewer/shell/draftingTools.ts", does: "Adds top/base/diagonal dimensions on DIM_ANNOT and exports jacket-dims.dxf", blockedBy: "FM-15", accept: "Click '+ Diagonal Dim' and 'Export DXF Dims'; emits valid LINE+TEXT entities" },
      { id: "FM-17", source: "AUD-03", status: "new", summary: "12-layer AutoCAD ACI visibility & lock manager", location: "src/viewer/shell/draftingTools.ts", does: "Mirrors seq_to_dxf.rs layers (STRUCT_MAIN..TITLE_BLOCK) with Show/Hide & Lock toggles", blockedBy: "FM-15", accept: "Toggling Show/Hide updates visible layer counter live" },
    ],
    states: [
      {
        state: "osnap-layers-active",
        label: "OSNAP & Layers Tab",
        entry: "1 CAD & drafting → OSNAP & Layers",
        data: "design.cad + 12 ACI layers",
        summary: "Current shipped Wave 3E CAD sub-tab with OSNAP toggles, associative dimension chains, and 12-layer ACI table.",
        previewHtml: `${renderAppHeaderMock("cad")}
          ${renderSubToolbarMock(["3D model", "2D draft", "Weight & CoG", "OSNAP & Layers"], "OSNAP & Layers")}
          <div class="m-bar"><span class="m-btn-row"><span class="m-btn primary">END</span><span class="m-btn primary">MID</span><span class="m-btn primary">CEN</span><span class="m-btn">INT</span><span class="m-btn primary">ORTHO (F8)</span></span><span class="m-pill pass">END · (14.0, 14.0)m</span></div>
          <div class="mock-split">
            <div class="m-pane"><div class="m-hd">DIM_ANNOT CHAINS</div><div class="m-kv"><code>DIM-TOP-X</code><b>16.00 m</b></div><div class="m-kv"><code>DIM-BASE-X</code><b>28.00 m</b></div></div>
            <div class="m-pane"><div class="m-hd">12-LAYER ACI (12/12)</div><div class="m-kv"><code>STRUCT_MAIN</code><b>ACI 7 · 12</b></div><div class="m-kv"><code>RIGGING_SLING</code><b>ACI 5 · 4</b></div></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-15", does: "Toggles END/MID/CEN/INT OSNAP and F8 Ortho lock" },
      { feature: "FM-16", does: "Appends diagonal dimension and exports DIM_ANNOT DXF" },
      { feature: "FM-17", does: "Toggles visibility and lock state on all 12 ACI layers" },
    ],
    later: ["Direct canvas click-to-dimension drafting"],
  },
  {
    screen: "W-S07",
    slug: "cad-3d-step-autoload",
    title: "3D CAD Viewport, Section Planes & Auto-Load .STEP",
    wave: "W3A",
    shippedWave: "Wave 3A",
    area: "DIR-STEP · Safe Generated STEP Auto-Load",
    targetFile: "src/viewer/lab/stepAutoload.ts",
    maxLoc: 540,
    closestScreen: "src/viewer/lab/exchange.ts",
    auditGap: "Shipped in Wave 3A: strict filename validation and automatic fetch from /generated/step/<name>.step when visiting ?mode=cad&step=<name>.step.",
    markers: [
      { kind: "NEW", feature: "FM-18", badge: "NEW · FM-18 · ?MODE=CAD&STEP= AUTOLOAD" },
      { kind: "PARTIAL", feature: "FM-19", badge: "PARTIAL · FM-19 · STEP METADATA CARD", gap: "Displays AP214 schema, entity count, and Return to Jacket CAD banner." },
      { kind: "NEW", feature: "FM-20", badge: "NEW · FM-20 · PATH TRAVERSAL GUARD" },
    ],
    tickets: [
      { id: "FM-18", source: "DIR-STEP", status: "new", summary: "URL query ?mode=cad&step=<name>.step automatic loader", location: "src/viewer/lab/stepAutoload.ts", does: "Fetches generated STEP from sidecar or public/generated/ without manual picker", blockedBy: "none", accept: "Opening ?mode=cad&step=studio-demo.step mounts STEP Ready card directly" },
      { id: "FM-19", source: "AUD-03", status: "partial", summary: "Docked STEP metadata inspector and return banner", location: "src/viewer/lab/stepAutoload.ts", does: "Shows ISO-10303-21 schema, entity breakdown, and one-click Return to Jacket CAD", blockedBy: "FM-18", accept: "Banner stays single-row at 1024px/1440px and wraps cleanly at 390px" },
      { id: "FM-20", source: "DIR-STEP", status: "new", summary: "Strict flat-filename allowlist blocking path traversal", location: "src/viewer/lab/stepAutoload.ts", does: "Rejects ../, slashes, and non-.step extensions on both client and sidecar", blockedBy: "FM-18", accept: "Traversal query string shows explicit validation alert and makes zero fetch" },
    ],
    states: [
      {
        state: "step-autoload-ready",
        label: "STEP Auto-Loaded",
        entry: "/?mode=cad&step=studio-demo.step",
        data: "samples/generated/studio-demo.step",
        summary: "Current shipped Wave 3A STEP auto-load banner + ISO-10303-21 AP214 inspector inside the CAD stage.",
        previewHtml: `${renderAppHeaderMock("cad")}
          <div class="m-pane">
            <div class="m-bar"><b>STEP Auto-Loaded · studio-demo.step</b><span class="m-pill pass">ISO-10303-21 AP214</span><span class="m-btn">Return to Jacket CAD</span></div>
            <div class="m-kpis"><div><span>Schema</span><b>AP214</b></div><div><span>Source</span><b>generated/</b></div><div><span>Provenance</span><b class="ok">FICTIONAL</b></div><div><span>Guard</span><b class="ok">FLAT ONLY</b></div></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-18", does: "Auto-loads validated generated .step file from URL query" },
      { feature: "FM-19", does: "Inspects STEP schema/entities and returns to parametric jacket" },
      { feature: "FM-20", does: "Rejects path traversal outside generated allowlist" },
    ],
    later: ["Interactive 3-axis WebGL clipping planes"],
  },
  {
    screen: "W-S08",
    slug: "screening-crane-chart",
    title: "Screening Lift Physics & Crane Chart Envelope",
    wave: "W3C",
    shippedWave: "Wave 3E",
    area: "AUD-04 · Crane Chart & Rigging",
    targetFile: "src/viewer/shell/craneChartPanel.ts",
    maxLoc: 560,
    closestScreen: "services/solvers/index.ts",
    auditGap: "Shipped in Wave 3E: fictional HLV-9000 Radius-vs-SWL SVG curve, DNV-ST-N001 75/25 skew-load toggle (1.00×/1.25×), and 5-check traffic-light grid with jump-to-step.",
    markers: [
      { kind: "NEW", feature: "FM-21", badge: "NEW · FM-21 · HLV-9000 SWL CURVE" },
      { kind: "NEW", feature: "FM-22", badge: "NEW · FM-22 · DNV 75/25 SKEW-LOAD" },
      { kind: "NEW", feature: "FM-23", badge: "NEW · FM-23 · 5-CHECK TRAFFIC LIGHT" },
    ],
    tickets: [
      { id: "FM-21", source: "AUD-04", status: "new", summary: "Interactive HLV-9000 Radius-vs-SWL SVG capacity curve", location: "src/viewer/shell/craneChart.ts", does: "Interpolates SWL across 20–65m radius with live hook-load operating dot", blockedBy: "FM-04", accept: "At 40m radius, SWL = 2500 t and reserve updates live as slider moves" },
      { id: "FM-22", source: "AUD-04", status: "new", summary: "4-leg rigging angle & DNV-ST-N001 75/25 skew-load check", location: "src/viewer/shell/craneChart.ts", does: "Switches 1.00× symmetric vs 1.25× skew and evaluates shackle WLL %", blockedBy: "FM-21", accept: "Peak skewed leg tension equals 1.25 × nominal leg tension" },
      { id: "FM-23", source: "AUD-04", status: "new", summary: "5-check code screening grid with jump-to-step", location: "src/viewer/shell/craneChart.ts", does: "Flags Hook, Sling, Axial, Bearing, Splash as PASS/WARN/FAIL and jumps to procedure step", blockedBy: "FM-21", accept: "Clicking 'Inspect step S3 →' opens Procedure at step s3" },
    ],
    states: [
      {
        state: "crane-chart-40m",
        label: "Crane Chart @ 40m",
        entry: "2 Simulation → Crane Chart",
        data: "HLV-9000 curve + POST :8010/crane/evaluate",
        summary: "Current shipped Wave 3E Simulation sub-tab with teal radius slider, SVG envelope, DNV skew toggle, and 5-check summary.",
        previewHtml: `${renderAppHeaderMock("sim")}
          ${renderSubToolbarMock(["Screening", "Crane Chart", "CFD Compare", "Joint Studio", "FEA & CFD"], "Crane Chart")}
          <div class="m-bar"><b>HLV-9000 Crane Chart (Fictional)</b>${dimCallout("R", "40 m")}<span class="m-pill pass">PASS · 51.7% SWL</span></div>
          <div class="m-kpis"><div><span>Chart SWL</span><b>2500 t</b></div><div><span>Hook Load</span><b>1292.5 t</b></div><div><span>Peak Sling</span><b>457.9 t</b></div><div><span>Skew</span><b>1.25×</b></div></div>`,
      },
    ],
    controls: [
      { feature: "FM-21", does: "Scrubs crane radius 20–65m on HLV-9000 SWL envelope" },
      { feature: "FM-22", does: "Toggles Symmetric (1.00×) vs DNV 75/25 Skew (1.25×)" },
      { feature: "FM-23", does: "Jumps from any traffic-light check directly to governing step" },
    ],
    later: ["Multi-crane tandem lift chart"],
  },
  {
    screen: "W-S09",
    slug: "cfd-wave-slam-compare",
    title: "Wave-Slam & Mudmat Entry Transient CFD Viewer",
    wave: "W3C",
    shippedWave: "Wave 3F",
    area: "AUD-04 · Transient CFD",
    targetFile: "src/viewer/shell/cfdComparePanel.ts",
    maxLoc: 600,
    closestScreen: "src/viewer/lab/waveView.ts",
    auditGap: "Shipped in Wave 3F: synchronized force-time history with Peak |F| / First Contact jumps, coarse/medium/fine mesh convergence overlay, and 6-cell probe table + CSV export.",
    markers: [
      { kind: "PARTIAL", feature: "FM-24", badge: "PARTIAL · FM-24 · SYNCED HISTORY", gap: "Shipped unified time cursor + Peak |F| & First Contact jumps in cfdCompare.ts." },
      { kind: "NEW", feature: "FM-25", badge: "NEW · FM-25 · MESH CONVERGENCE OVERLAY" },
      { kind: "PARTIAL", feature: "FM-26", badge: "PARTIAL · FM-26 · CELL PROBE PIN TABLE", gap: "Shipped up to 6 pinned (x,y) probes with live α/Pa and CSV export." },
    ],
    tickets: [
      { id: "FM-24", source: "AUD-04", status: "partial", summary: "Synchronized force-time history with Peak |F| & First Contact jumps", location: "src/viewer/shell/cfdCompare.ts", does: "Scrubs Wave Slam or Mudmat Entry history with crisp SVG cursor and KPIs", blockedBy: "FM-04", accept: "Click Peak |F|; cursor jumps to exact peak timestamp" },
      { id: "FM-25", source: "AUD-04", status: "new", summary: "Coarse / medium / fine mesh convergence curve overlay", location: "src/viewer/shell/cfdCompare.ts", does: "Plots 3 mesh levels with Fine-vs-Medium delta % badge and convergence table", blockedBy: "FM-24", accept: "Toggle Overlay Mesh Levels; all 3 curves render on shared time axis" },
      { id: "FM-26", source: "AUD-04", status: "partial", summary: "Multi-point cell probe table (up to 6 cells) + CSV export", location: "src/viewer/shell/cfdCompare.ts", does: "Tracks α water fraction and Pa pressure per pinned coordinate and exports CSV", blockedBy: "FM-24", accept: "Pin extra probes up to 6 and export cfd-probes-*.csv cleanly" },
    ],
    states: [
      {
        state: "wave-slam-peak",
        label: "CFD Compare Tab",
        entry: "2 Simulation → CFD Compare",
        data: "POST :8010/cfd/convergence",
        summary: "Current shipped Wave 3F Simulation sub-tab with 3-level mesh convergence overlay and 6-probe table.",
        previewHtml: `${renderAppHeaderMock("sim")}
          ${renderSubToolbarMock(["Screening", "Crane Chart", "CFD Compare", "Joint Studio", "FEA & CFD"], "CFD Compare")}
          <div class="m-bar"><b>Wave Slam Transient CFD</b><span class="m-pill pass">Fine vs Med Δ 2.2%</span></div>
          <div class="m-kpis"><div><span>Peak |F|</span><b>445.0 kN</b></div><div><span>Max p</span><b>132.2 kPa</b></div><div><span>Wetted α</span><b>65%</b></div><div><span>Probes</span><b>3 / 6</b></div></div>`,
      },
    ],
    controls: [
      { feature: "FM-24", does: "Jumps history cursor to First Contact or Peak |F|" },
      { feature: "FM-25", does: "Toggles coarse / medium / fine mesh convergence overlay" },
      { feature: "FM-26", does: "Pins/removes cell probes and exports time-history CSV" },
    ],
    later: ["Live OpenFOAM VTK slice streaming"],
  },
];
