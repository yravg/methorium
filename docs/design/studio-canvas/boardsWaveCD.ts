/**
 * Methorium Wave 3G — Boards W-S10..W-S18 (Shipped W-S10 + Remaining W3C/W3D/W3E Blueprint Mocks)
 * Strictly fictional offshore sample data only (Four-Leg Jacket Lift, HLV-9000, CB-12).
 */

import {
  dimCallout,
  renderAppHeaderMock,
  renderSubToolbarMock,
  type BoardSpec,
} from "./boardTypes.js";

export const BOARDS_CD: readonly BoardSpec[] = [
  {
    screen: "W-S10",
    slug: "joint-fea-weld-studio",
    title: "Joint FEA Nodal Contour & Weld-Toe Path Studio",
    wave: "W3C",
    shippedWave: "Wave 3F",
    area: "AUD-04 · Tubular Joint FEA",
    targetFile: "src/viewer/shell/jointFeaStudioPanel.ts",
    maxLoc: 560,
    closestScreen: "src/viewer/lab/jointView.ts",
    auditGap: "Shipped in Wave 3F: Axial/Bending load-case switch, yield-cap & displacement sliders, DNV-RP-C203 0.4t/1.4t hot-spot extrapolation SVG + CSV, and mesh Jacobian gate.",
    markers: [
      { kind: "PARTIAL", feature: "FM-27", badge: "PARTIAL · FM-27 · NODAL CONTOUR", gap: "Shipped yield-cap clamp, disp. scale, and Axial/Bending switch in jointFeaStudio.ts." },
      { kind: "NEW", feature: "FM-28", badge: "NEW · FM-28 · HOT-SPOT PATH CHART" },
      { kind: "PARTIAL", feature: "FM-29", badge: "PARTIAL · FM-29 · JACOBIAN GATE", gap: "Shipped explicit PASS/WARN/FAIL Jacobian & residual verification gate." },
    ],
    tickets: [
      { id: "FM-27", source: "AUD-04", status: "partial", summary: "Nodal von Mises contour ramp with yield-cap & displacement scale", location: "src/viewer/shell/jointFeaStudio.ts", does: "Switches 1.0 MN Axial vs 0.8 MN·m Bending with interactive clamp sliders", blockedBy: "FM-04", accept: "Switching load cases updates peak MPa, utilization %, and hot-spot SCF live" },
      { id: "FM-28", source: "AUD-04", status: "new", summary: "DNV-RP-C203 weld-toe stress decay chart (0.4t / 1.4t) + CSV", location: "src/viewer/shell/jointFeaStudio.ts", does: "Extrapolates σ_hs = 1.4·σ(0.4t) - 0.4·σ(1.4t), computes SCF, exports CSV", blockedBy: "FM-27", accept: "Displays exact 0.4t=22mm, 1.4t=77mm, σ_hs=189.4 MPa (SCF 3.24)" },
      { id: "FM-29", source: "AUD-04", status: "partial", summary: "Mesh scaled Jacobian & force/moment residual verification gate", location: "src/viewer/shell/jointFeaStudio.ts", does: "Flags Jacobian >= 0.30 and residuals < 1e-3 with PASS/WARN/FAIL badge", blockedBy: "FM-27", accept: "Displays green PASS pill when Jacobian=0.41 and residuals < 1e-3" },
    ],
    states: [
      {
        state: "joint-axial",
        label: "Joint Studio · Axial",
        entry: "2 Simulation → Joint Studio",
        data: "POST :8010/joint/hotspot",
        summary: "Current shipped Wave 3F Simulation sub-tab with DNV-RP-C203 weld-toe path and Jacobian gate.",
        previewHtml: `${renderAppHeaderMock("sim")}
          ${renderSubToolbarMock(["Screening", "Crane Chart", "CFD Compare", "Joint Studio", "FEA & CFD"], "Joint Studio")}
          <div class="m-bar"><b>1.0 MN Brace Axial · CalculiX (Fictional)</b><span class="m-pill pass">GATE PASS · J=0.41</span></div>
          <div class="m-kpis"><div><span>Peak vM</span><b>214.6 MPa</b></div><div><span>σ_hs</span><b>189.4 MPa</b></div><div><span>SCF</span><b>3.24</b></div><div><span>Residuals</span><b class="ok">2.4e-4</b></div></div>`,
      },
    ],
    controls: [
      { feature: "FM-27", does: "Switches Axial/Bending and adjusts yield-cap & disp. scale" },
      { feature: "FM-28", does: "Inspects 0.4t/1.4t DNV-RP-C203 decay chart and exports CSV" },
      { feature: "FM-29", does: "Verifies mesh Jacobian and force/moment equilibrium gate" },
    ],
    later: ["Direct CalculiX .frd WebGL mesh uploader"],
  },
  {
    screen: "W-S11",
    slug: "solver-job-queue",
    title: "Solver Job Queue & Local Docker/CLI Runner",
    wave: "W3C",
    area: "AUD-04 · Solver Orchestration",
    targetFile: "src/viewer/shell/solverQueuePanel.ts",
    maxLoc: 440,
    closestScreen: "src/viewer/lab/studyPanel.ts",
    auditGap: "No recipe-hash freshness check or local solver job queue showing Gmsh / CalculiX / OpenFOAM CLI status.",
    markers: [
      { kind: "NEW", feature: "FM-30", badge: "NEW · FM-30 · RECIPE HASH FRESHNESS" },
      { kind: "NEW", feature: "FM-31", badge: "NEW · FM-31 · LOCAL SOLVER QUEUE" },
    ],
    tickets: [
      { id: "FM-30", source: "AUD-04", status: "new", summary: "Recipe SHA-256 freshness badge flagging stale solver runs", location: "src/viewer/shell/solverQueuePanel.ts", does: "Compares current CAD recipe hash against saved FEA/CFD run metadata", blockedBy: "FM-04", accept: "Editing leg OD flips CalculiX run badge from FRESH to STALE" },
      { id: "FM-31", source: "AUD-04", status: "new", summary: "Local Docker/CLI solver job queue with copyable commands", location: "src/viewer/shell/solverQueuePanel.ts", does: "Lists queued/completed Gmsh, CalculiX, and OpenFOAM jobs with duration and exit status", blockedBy: "FM-30", accept: "Displays exact local CLI invocation without spawning unauthorized remote jobs" },
    ],
    states: [
      {
        state: "solver-queue-active",
        label: "Queue & Freshness",
        entry: "2 Simulation → FEA & CFD → Queue",
        data: "services/solvers/manifests",
        summary: "Blueprint mock of recipe-hash freshness badges and local Docker/CLI solver queue inside current Simulation chrome.",
        previewHtml: `${renderAppHeaderMock("sim")}
          ${renderSubToolbarMock(["Screening", "Crane Chart", "CFD Compare", "Joint Studio", "FEA & CFD"], "FEA & CFD")}
          <div class="m-tbl-wrap"><table class="m-tbl"><thead><tr><th>Job</th><th>Solver</th><th>Hash</th><th>Status</th></tr></thead><tbody>
            <tr><td><code>J-01</code></td><td>Gmsh + CalculiX</td><td><code>a4f9c1</code></td><td><span class="m-pill pass">FRESH</span></td></tr>
            <tr class="sel"><td><code>J-02</code></td><td>OpenFOAM interFoam</td><td><code>88b2e0</code></td><td><span class="m-pill warn">STALE</span></td></tr>
          </tbody></table></div>`,
      },
    ],
    controls: [
      { feature: "FM-30", does: "Compares CAD recipe SHA-256 against saved solver outputs" },
      { feature: "FM-31", does: "Copies local Docker/CLI command for stale solver case" },
    ],
    later: ["Remote HPC cluster submission"],
  },
  {
    screen: "W-S12",
    slug: "procedure-multi-viewport",
    title: "Procedure 3D Playback, Multi-Viewport & Engineering HUD",
    wave: "W3D",
    area: "AUD-05 · Procedure Playback",
    targetFile: "src/viewer/procedure/playbackStudio.ts",
    maxLoc: 640,
    closestScreen: "src/viewer/main.ts",
    auditGap: "Single fixed orthographic Three.js viewport; missing synchronized 2D elevation inset, playback speed/step loop, and per-step camera bookmarks.",
    markers: [
      { kind: "PARTIAL", feature: "FM-32", badge: "PARTIAL · FM-32 · MULTI-VIEWPORT", gap: "Adds synced 2D Elevation/Plan inset alongside 3D Three.js stage." },
      { kind: "NEW", feature: "FM-33", badge: "NEW · FM-33 · SPEED & STEP LOOP" },
      { kind: "PARTIAL", feature: "FM-34", badge: "PARTIAL · FM-34 · CAMERA BOOKMARKS", gap: "Adds Iso / Crane Tip / Seabed per-step camera presets." },
    ],
    tickets: [
      { id: "FM-32", source: "AUD-05", status: "partial", summary: "Synchronized 3D stage + 2D elevation inset viewport", location: "src/viewer/procedure/playbackStudio.ts", does: "Renders live elevation clearance lines alongside Three.js playback", blockedBy: "FM-05", accept: "Scrubbing step s3 updates 3D jacket and 2D hook-height inset together" },
      { id: "FM-33", source: "AUD-05", status: "new", summary: "Playback speed selector (0.25×–4×) and single-step loop toggle", location: "src/viewer/procedure/playbackStudio.ts", does: "Controls playback rate and loops active step for toolbox-talk briefing", blockedBy: "FM-32", accept: "Enabling Step Loop repeats s3 cleanly at selected speed" },
      { id: "FM-34", source: "AUD-05", status: "partial", summary: "Per-step camera bookmarks (Iso, Crane Tip, Splash Zone, Seabed)", location: "src/viewer/procedure/playbackStudio.ts", does: "Interpolates Three.js camera smoothly between saved engineering viewpoints", blockedBy: "FM-32", accept: "Clicking Crane Tip frames boom tip and rigging hook cleanly" },
    ],
    states: [
      {
        state: "procedure-dual-view",
        label: "3D + 2D Inset",
        entry: "3 Procedure → 2-Up Split",
        data: "samples/jacket-lift.seq.json",
        summary: "Current Procedure header with 3D playback stage, synchronized 2D elevation inset, and speed/loop transport.",
        previewHtml: `${renderAppHeaderMock("procedure")}
          <div class="mock-split">
            <div class="m-stage"><div class="m-hd">3D STAGE · STEP S3 HOIST</div>${dimCallout("HOOK", "1,292.5 t")} ${dimCallout("CLR", "+5.0 m")}<div class="m-btn-row"><span class="m-btn primary">Iso</span><span class="m-btn">Crane Tip</span><span class="m-btn">Seabed</span></div></div>
            <div class="m-pane"><div class="m-hd">2D ELEVATION INSET</div><div class="m-kv"><span>Boom Angle</span><b>60.9°</b></div><div class="m-kv"><span>Transport</span><b>1.0× · Loop OFF</b></div></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-32", does: "Toggles synchronized 2D elevation inset viewport" },
      { feature: "FM-33", does: "Sets playback speed (0.25×–4×) and step loop" },
      { feature: "FM-34", does: "Switches camera between Iso, Crane Tip, and Seabed bookmarks" },
    ],
    later: ["MP4 video capture export"],
  },
  {
    screen: "W-S13",
    slug: "diagnostics-pacing-vo-rail",
    title: "Findings, Pacing Gate & Voice-Over Narration Rail",
    wave: "W3D",
    area: "AUD-05 · Procedure Inspector",
    targetFile: "src/viewer/procedure/diagnosticsRail.ts",
    maxLoc: 520,
    closestScreen: "src/viewer/narration.ts",
    auditGap: "Procedure sidebar dumps Steps, Findings, Pacing, and VO into one long vertical scroll; needs tabbed rail with ADR-0005 pacing bars.",
    markers: [
      { kind: "PARTIAL", feature: "FM-35", badge: "PARTIAL · FM-35 · TABBED INSPECTOR", gap: "Splits Steps / Findings / Pacing / VO into tabs with badge counts." },
      { kind: "PARTIAL", feature: "FM-36", badge: "PARTIAL · FM-36 · ADR-0005 PACING BARS", gap: "Visual lead-in / motion / settle bar per shot." },
      { kind: "PARTIAL", feature: "FM-37", badge: "PARTIAL · FM-37 · VO CLIP PREVIEW", gap: "Shows clip duration and WPM reading-speed indicator." },
    ],
    tickets: [
      { id: "FM-35", source: "AUD-05", status: "partial", summary: "Tabbed Procedure inspector (Steps / Findings / Pacing / VO)", location: "src/viewer/procedure/diagnosticsRail.ts", does: "Groups right-rail diagnostics into 4 scannable tabs with live counts", blockedBy: "FM-04", accept: "Switching tabs preserves active step selection without scrolling" },
      { id: "FM-36", source: "AUD-05", status: "partial", summary: "Visual ADR-0005 lead-in / motion / settle pacing bars", location: "src/viewer/procedure/diagnosticsRail.ts", does: "Renders proportional shot timing bars from src/core/pacing/", blockedBy: "FM-35", accept: "Flags shots under minimum dwell threshold in amber" },
      { id: "FM-37", source: "AUD-05", status: "partial", summary: "Voice-over clip duration and WPM reading-speed gauge", location: "src/viewer/procedure/diagnosticsRail.ts", does: "Estimates narration duration against shot length to catch clipped VO", blockedBy: "FM-35", accept: "Displays green WPM badge when narration fits inside shot window" },
    ],
    states: [
      {
        state: "rail-pacing-tab",
        label: "Pacing & VO Rail",
        entry: "3 Procedure → Right Rail → Pacing",
        data: "src/core/pacing/ + vo.note",
        summary: "Tabbed right inspector replacing the vertical scroll dump with visual ADR-0005 pacing bars and VO WPM gauge.",
        previewHtml: `${renderSubToolbarMock(["Steps (11)", "Findings (2)", "Pacing", "VO"], "Pacing")}
          <div class="m-pane">
            <div class="m-kv"><span>s3 · Lift off &amp; 5m hold</span><span class="m-pill pass">1.5s / 6.0s / 2.5s · 142 WPM</span></div>
            <div class="m-kv"><span>s6 · Splash zone</span><span class="m-pill warn">1.0s / 4.2s / 1.5s · 168 WPM</span></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-35", does: "Switches inspector between Steps, Findings, Pacing, and VO" },
      { feature: "FM-36", does: "Inspects ADR-0005 lead-in/motion/settle shot timing" },
      { feature: "FM-37", does: "Audits VO clip duration vs. shot length" },
    ],
    later: ["In-browser WebSpeech TTS preview"],
  },
  {
    screen: "W-S14",
    slug: "cadswarm-live-bridge",
    title: "CadSwarmPlayer Split-Screen Authoring & TCP Live Bridge",
    wave: "W3D",
    area: "AUD-06 · Rust Swarm Bridge",
    targetFile: "src/viewer/swarm/swarmBridgePanel.ts",
    maxLoc: 540,
    closestScreen: "cad-swarm-player/src/app.rs",
    auditGap: "Standalone Rust CadSwarmPlayer listens on 127.0.0.1:7890 with no web bridge status or one-click step streaming.",
    markers: [
      { kind: "NEW", feature: "FM-38", badge: "NEW · FM-38 · TCP :7890 BRIDGE STATUS" },
      { kind: "NEW", feature: "FM-39", badge: "NEW · FM-39 · LIVE STREAM STEP" },
      { kind: "NEW", feature: "FM-40", badge: "NEW · FM-40 · SPLIT A3 PREVIEW" },
    ],
    tickets: [
      { id: "FM-38", source: "AUD-06", status: "new", summary: "TCP 127.0.0.1:7890 live-bridge connection pill", location: "src/viewer/swarm/swarmBridgePanel.ts", does: "Reports connected/offline status and last streamed entity count (e.g. 312 entities)", blockedBy: "FM-04", accept: "Shows honest Offline state when CadSwarmPlayer is not running" },
      { id: "FM-39", source: "AUD-06", status: "new", summary: "Stream active procedure step as JSONL primitives", location: "src/viewer/swarm/swarmBridgePanel.ts", does: "Triggers compile-seq bridge for active step s3/s6/s8", blockedBy: "FM-38", accept: "Streams 312 entities (313 JSONL messages incl. Reset) to :7890" },
      { id: "FM-40", source: "AUD-06", status: "new", summary: "Split-screen A3 drafting preview synced to active step", location: "src/viewer/swarm/swarmBridgePanel.ts", does: "Shows live elevation + plan drafting sheet next to procedure controls", blockedBy: "FM-38", accept: "Switching step updates boom angle, radius, and hook load callouts" },
    ],
    states: [
      {
        state: "swarm-bridge-live",
        label: "TCP :7890 Live",
        entry: "3 Procedure → CadSwarm Bridge",
        data: "127.0.0.1:7890 JSONL stream",
        summary: "Bridge status bar + one-click step stream to native Rust CadSwarmPlayer with 312-entity telemetry.",
        previewHtml: `${renderAppHeaderMock("procedure")}
          <div class="m-pane">
            <div class="m-bar"><b>CadSwarmPlayer Bridge · 127.0.0.1:7890</b><span class="m-pill pass">CONNECTED · 312 ENTITIES</span></div>
            <div class="m-kpis"><div><span>Step</span><b>s3</b></div><div><span>Radius</span><b>40.0 m</b></div><div><span>Hook</span><b>1,292.5 t</b></div><div><span>Util</span><b class="ok">51.7%</b></div></div>
          </div>`,
      },
    ],
    controls: [
      { feature: "FM-38", does: "Probes local CadSwarmPlayer TCP :7890 health" },
      { feature: "FM-39", does: "Streams current step JSONL entities to CadSwarmPlayer" },
      { feature: "FM-40", does: "Previews compiled combined A3 drafting sheet" },
    ],
    later: ["Bidirectional selection from egui back to web"],
  },
  {
    screen: "W-S15",
    slug: "a3-sheet-composer",
    title: "A3 Method-Statement Sheet Composer & Revision Block",
    wave: "W3D",
    area: "AUD-06 · ISO A3 Deliverables",
    targetFile: "src/viewer/swarm/sheetComposer.ts",
    maxLoc: 560,
    closestScreen: "cad-swarm-player/src/seq_to_dxf.rs",
    auditGap: "No in-browser ISO A3 Title/Revision Block editor or batch lift-pack DXF exporter.",
    markers: [
      { kind: "NEW", feature: "FM-41", badge: "NEW · FM-41 · A3 TITLE & REV BLOCK" },
      { kind: "NEW", feature: "FM-42", badge: "NEW · FM-42 · BATCH LIFT-PACK EXPORT" },
    ],
    tickets: [
      { id: "FM-41", source: "AUD-06", status: "new", summary: "ISO A3 title & revision block editor (Doc No, Rev, Scale, Checker)", location: "src/viewer/swarm/sheetComposer.ts", does: "Edits drawing metadata and previews live A3 border + title block", blockedBy: "FM-16", accept: "All title-block fields stay fictional-tagged and export verbatim into DXF" },
      { id: "FM-42", source: "AUD-06", status: "new", summary: "Batch multi-step lift-pack DXF/PDF sheet bundler", location: "src/viewer/swarm/sheetComposer.ts", does: "Queues selected steps (s1..s8) into a numbered A3 sheet set", blockedBy: "FM-41", accept: "Generates deterministic sheet index SH-01..SH-04" },
    ],
    states: [
      {
        state: "a3-sheet-preview",
        label: "ISO A3 Sheet",
        entry: "1 CAD & drafting → Files ▾ → A3 Composer",
        data: "ISO A3 420×297mm · 1:250",
        summary: "ISO A3 Method-Statement sheet composer with live revision block and fictional document number.",
        previewHtml: `<div class="m-a3">
          <div class="m-a3-main"><b>METHOD STATEMENT · LIFT STEP S3</b><span class="m-note">FICTIONAL SAMPLE · HLV-9000 R=40.0m · SWL 2500t · UTIL 51.7%</span>${dimCallout("SCALE", "1:250 A3")}</div>
          <div class="m-a3-tb"><div><span>DOC NO</span><b>MTH-FICT-001</b></div><div><span>REV</span><b>0A · IFR</b></div><div><span>SHEET</span><b>01 OF 04</b></div></div>
        </div>`,
      },
    ],
    controls: [
      { feature: "FM-41", does: "Edits ISO A3 title block and revision metadata" },
      { feature: "FM-42", does: "Exports multi-step A3 lift-pack DXF set" },
    ],
    later: ["Vector PDF direct plot export"],
  },
  {
    screen: "W-S16",
    slug: "medr-document-register",
    title: "MEDR (Master Engineering Document Register)",
    wave: "W3E",
    area: "AUD-07 · Document Control",
    targetFile: "src/viewer/medr/medrRegister.ts",
    maxLoc: 640,
    closestScreen: "src/core/manifests.ts",
    auditGap: "No MEDR grid linking .seq.json, .cad.json, A3 DXF, and physics runs to revision status (0A/0B/IFA/IFR/AFC) and CRS counts.",
    markers: [
      { kind: "NEW", feature: "FM-43", badge: "NEW · FM-43 · MEDR DELIVERABLE GRID" },
      { kind: "NEW", feature: "FM-44", badge: "NEW · FM-44 · REV & SIGN-OFF FLOW" },
      { kind: "NEW", feature: "FM-45", badge: "NEW · FM-45 · CRS COMMENT LINKING" },
    ],
    tickets: [
      { id: "FM-43", source: "AUD-07", status: "new", summary: "Filterable MEDR table of project CAD, SEQ, DXF, and physics deliverables", location: "src/viewer/medr/medrRegister.ts", does: "Tracks doc number, title, discipline, revision, and freshness hash", blockedBy: "FM-01", accept: "Filters by discipline/status and exports MEDR CSV" },
      { id: "FM-44", source: "AUD-07", status: "new", summary: "Revision progression pills (0A → 0B → IFR → IFA → AFC)", location: "src/viewer/medr/medrRegister.ts", does: "Records originator, checker, and approver sign-off milestones", blockedBy: "FM-43", accept: "Blocks AFC promotion when open critical CRS count > 0" },
      { id: "FM-45", source: "AUD-07", status: "new", summary: "Linked CRS comment counts per deliverable row", location: "src/viewer/medr/medrRegister.ts", does: "Cross-links open redline comments directly to 2D/3D coordinates", blockedBy: "FM-43", accept: "Clicking CRS pill opens pinned comments on target board" },
    ],
    states: [
      {
        state: "medr-grid",
        label: "MEDR Register",
        entry: "Project Browser → MEDR Register",
        data: "Fictional MEDR manifest",
        summary: "Master Engineering Document Register tracking revisions, freshness, and open CRS counts.",
        previewHtml: `<div class="m-tbl-wrap"><table class="m-tbl"><thead><tr><th>Doc No</th><th>Deliverable</th><th>Rev</th><th>Status</th><th>CRS</th></tr></thead><tbody>
          <tr><td><code>MTH-FICT-001</code></td><td>Jacket Lift Procedure (.seq.json)</td><td>0B</td><td><span class="m-pill info">IFR</span></td><td>2 open</td></tr>
          <tr class="sel"><td><code>MTH-FICT-002</code></td><td>A3 Lift Arrangement (.dxf)</td><td>0A</td><td><span class="m-pill pass">IFA</span></td><td>0 open</td></tr>
          <tr><td><code>MTH-FICT-003</code></td><td>Wave Slam CFD Screening</td><td>0A</td><td><span class="m-pill warn">STALE</span></td><td>1 open</td></tr>
        </tbody></table></div>`,
      },
    ],
    controls: [
      { feature: "FM-43", does: "Filters MEDR deliverables by discipline and revision" },
      { feature: "FM-44", does: "Advances revision gate with checker/approver validation" },
      { feature: "FM-45", does: "Jumps from MEDR row to open CRS comment threads" },
    ],
    later: ["Aconex / Procore transmittal export"],
  },
  {
    screen: "W-S17",
    slug: "procedure-gantt-spread",
    title: "Procedure Gantt & Marine Spread Resource Schedule",
    wave: "W3E",
    area: "AUD-08 · Offshore Scheduling",
    targetFile: "src/viewer/schedule/procedureGantt.ts",
    maxLoc: 640,
    closestScreen: "src/core/timeline.ts",
    auditGap: "Procedure steps lack time-scaled Gantt bars, hold-point diamonds, and marine spread occupancy swimlanes (HLV, barge, tugs, ROV).",
    markers: [
      { kind: "NEW", feature: "FM-46", badge: "NEW · FM-46 · PROCEDURE GANTT" },
      { kind: "NEW", feature: "FM-47", badge: "NEW · FM-47 · MARINE SPREAD LANES" },
    ],
    tickets: [
      { id: "FM-46", source: "AUD-08", status: "new", summary: "Time-scaled Procedure Gantt derived from src/core/timeline.ts", location: "src/viewer/schedule/procedureGantt.ts", does: "Plots step bars, hold-point diamonds, and total operation duration", blockedBy: "FM-06", accept: "Editing step duration in W-S03 updates Gantt bar widths immediately" },
      { id: "FM-47", source: "AUD-08", status: "new", summary: "Marine spread swimlanes (HLV-9000, CB-12 Barge, AHT Tugs, ROV)", location: "src/viewer/schedule/procedureGantt.ts", does: "Visualizes vessel occupancy and weather contingency buffer", blockedBy: "FM-46", accept: "Highlights overlapping vessel critical-path commitments" },
    ],
    states: [
      {
        state: "gantt-marine-spread",
        label: "Marine Spread Gantt",
        entry: "3 Procedure → Gantt Schedule",
        data: "timeline.steps (370 min total)",
        summary: "Time-scaled offshore installation Gantt with HLV-9000, CB-12 barge, and ROV swimlanes.",
        previewHtml: `<div class="m-gantt">
          <div class="m-g-row"><b>HLV-9000</b><div class="m-g-track"><i style="left:12%;width:58%" class="accent">s2–s7 Lift &amp; Lower (215m)</i></div></div>
          <div class="m-g-row"><b>Barge CB-12</b><div class="m-g-track"><i style="left:0%;width:34%">s1–s3 Moor &amp; Lift-off</i></div></div>
          <div class="m-g-row"><b>WROV-01</b><div class="m-g-track"><i style="left:55%;width:36%">s6–s8 Seabed Guide</i></div></div>
        </div>`,
      },
    ],
    controls: [
      { feature: "FM-46", does: "Scrubs time-scaled procedure Gantt and hold points" },
      { feature: "FM-47", does: "Filters marine spread occupancy swimlanes" },
    ],
    later: [".slv / .yrm interchange with Solvarium & Milestonium"],
  },
  {
    screen: "W-S18",
    slug: "fourd-clock-weather-crs",
    title: "4D Clock, Tide/Weather Window & Redline/CRS Review",
    wave: "W3E",
    area: "AUD-09 · 4D Weather & Pinned CRS",
    targetFile: "src/viewer/schedule/fourDClockPanel.ts",
    maxLoc: 620,
    closestScreen: "sharing/team.js",
    auditGap: "T+HH:MM clock has no tidal/weather operability strip (Hs/Tp/wind GO/NO-GO) and sharing/team.js lacks coordinate-pinned 2D/3D CRS redlines.",
    markers: [
      { kind: "NEW", feature: "FM-48", badge: "NEW · FM-48 · 4D CLOCK & TIDE CURVE" },
      { kind: "NEW", feature: "FM-49", badge: "NEW · FM-49 · HS/WIND OPERABILITY" },
      { kind: "PARTIAL", feature: "FM-50", badge: "PARTIAL · FM-50 · PINNED 2D/3D CRS", gap: "Upgrades sharing/team.js notes into coordinate-pinned CRS threads." },
    ],
    tickets: [
      { id: "FM-48", source: "AUD-09", status: "new", summary: "4D calendar clock synced to LAT/MSL tidal elevation curve", location: "src/viewer/schedule/fourDClockPanel.ts", does: "Maps T+HH:MM onto real UTC/local tide height for under-keel clearance", blockedBy: "FM-46", accept: "Scrubbing 4D clock updates tide elevation and clearance margin" },
      { id: "FM-49", source: "AUD-09", status: "new", summary: "Hs / Tp / Wind GO/NO-GO weather window operability strip", location: "src/viewer/schedule/fourDClockPanel.ts", does: "Flags forecast windows exceeding Hs <= 1.5m or wind <= 20 kt limits", blockedBy: "FM-48", accept: "Displays green GO window and amber/red NO-GO exceedance bands" },
      { id: "FM-50", source: "AUD-09", status: "partial", summary: "Coordinate-pinned 2D/3D CRS redlines linked to MEDR", location: "src/viewer/schedule/fourDClockPanel.ts", does: "Pins reviewer comments to (x,y,z) coordinates with Open/Resolved state", blockedBy: "FM-45", accept: "Clicking pinned CRS row focuses viewport on target coordinate" },
    ],
    states: [
      {
        state: "4d-weather-crs",
        label: "4D Window & CRS",
        entry: "3 Procedure → 4D Clock & CRS",
        data: "Fictional tide + metocean + CRS pins",
        summary: "4D tidal/weather GO/NO-GO strip paired with coordinate-pinned CRS redline threads.",
        previewHtml: `<div class="m-kpis"><div><span>4D Clock</span><b>T+02:15</b></div><div><span>Tide (LAT)</span><b>+1.4 m</b></div><div><span>Hs / Wind</span><b class="ok">1.1m · 14kt</b></div><div><span>Window</span><b class="ok">GO (14h)</b></div></div>
          <div class="m-pane"><div class="m-hd">PINNED CRS REDLINES (2 OPEN)</div><div class="m-kv"><span><code>CRS-01</code> Padeye clearance @ (6.0, 44.0, 6.0)</span><span class="m-pill warn">OPEN</span></div><div class="m-kv"><span><code>CRS-02</code> Splash speed limit verify</span><span class="m-pill pass">CLOSED</span></div></div>`,
      },
    ],
    controls: [
      { feature: "FM-48", does: "Scrubs 4D clock across LAT/MSL tide curve" },
      { feature: "FM-49", does: "Audits Hs/Tp/wind GO/NO-GO weather operability window" },
      { feature: "FM-50", does: "Pins and resolves coordinate-linked 2D/3D CRS redlines" },
    ],
    later: ["Live metocean GRIB forecast feed"],
  },
];
