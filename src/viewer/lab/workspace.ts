import { cases, type PhysicsCase } from "../../../services/solvers/study";
import { parsePhysics, type Report } from "./physicsData";
import { mountStudy } from "./studyPanel";
import { readFields, sampleFields, type External } from "./solvers";
import { toDxf } from "../../../packages/cad-core";
import { mountDraft } from "./draft";
import { mountModel } from "./model";
import { mountStepAutoload } from "./stepAutoload";
import { mountStudioTab } from "../studioTab";
import { mountStudioShell, type StudioShellHandle } from "../shell/studioShell";
import { mountWeightControlPanel, type WeightControlHandle } from "../shell/weightControlPanel";
import { mountSeqAuthoringDrawer } from "../shell/seqAuthoringPanel";
import { mountDraftingToolsPanel, type DraftingToolsHandle } from "../shell/draftingToolsPanel";
import { mountCraneChartPanel, type CraneChartHandle } from "../shell/craneChartPanel";
import { mountCfdComparePanel, type CfdCompareHandle } from "../shell/cfdComparePanel";
import { mountJointFeaStudioPanel, type JointStudioHandle } from "../shell/jointFeaStudioPanel";
import {
  parseReview,
  readDesign,
  solveDesign,
  takeoff,
  updateQuery,
  type Design,
  type Recipe,
  type Settings,
  type Stage,
} from "./design";
import type { CompileResult, Procedure } from "../../core";
import "./workspace.css";

const number = (v: number, digits = 1) =>
  v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
function save(name: string, content: unknown) {
  const url = URL.createObjectURL(
    new Blob([typeof content === "string" ? content : JSON.stringify(content, null, 2)], {
      type: "application/octet-stream",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cadFields = [
  ["height", "Height", "m"],
  ["topX", "Top width", "m"],
  ["topZ", "Top depth", "m"],
  ["baseX", "Base width", "m"],
  ["baseZ", "Base depth", "m"],
  ["levels", "Ring levels", ""],
  ["legDiameter", "Leg diameter", "m"],
  ["legWall", "Leg wall", "mm"],
  ["braceDiameter", "Brace diameter", "m"],
  ["braceWall", "Brace wall", "mm"],
  ["mudmat", "Mudmat side", "m"],
  ["matThickness", "Plate thickness", "mm"],
  ["density", "Steel density", "t/m³"],
  ["slingLength", "Sling length", "m"],
] as const;
const simFields = [
  ["daf", "Dynamic factor", "×"],
  ["current", "Current", "m/s"],
  ["hookLimit", "Hook limit", "t"],
  ["slingLimit", "Limit per sling", "t"],
  ["yieldMPa", "Yield strength", "MPa"],
  ["speedLimit", "Splash rate limit", "m/s"],
] as const;
const label = { studio: "3D Studio", cad: "CAD & drafting", sim: "Simulation", procedure: "Procedure" };
export function mountWorkspace(
  initial: Design,
  initialStage: Stage,
  api: {
    preview: (design: Design) => CompileResult;
    document: (design: Design) => Procedure;
    show: (design: Design | null, step?: string, deckLines?: number[], results?: External) => void;
    pause: () => void;
    warning?: string;
  },
) {
  let report: External | undefined,
    useExternal =
      initialStage === "sim" &&
      new URLSearchParams(location.search).get("case") === "solved" &&
      !!sampleFields(initial);
  const initialParams = new URL(location.href).searchParams;
  const queryCase = initialParams.get("case");
  let activeStepParam: string | null = initialStage === "cad" ? initialParams.get("step") : null;
  let study: PhysicsCase | undefined =
    initialStage === "sim" ? cases.find((k) => k === queryCase) : undefined;
  const uploaded = new Map<PhysicsCase, { file: unknown; job: Report }>();
  let design = initial,
    stage = initialStage,
    cadView: "3d" | "2d" | "weight" | "layers" = "3d",
    simSubView: "screen" | "crane" | "cfd" | "joint" = "screen",
    dirty = false;
  let releaseStudio: (() => void) | undefined,
    releaseStepAutoload: (() => void) | undefined,
    weightPanel: WeightControlHandle | undefined,
    draftToolsPanel: DraftingToolsHandle | undefined,
    cranePanel: CraneChartHandle | undefined,
    cfdPanel: CfdCompareHandle | undefined,
    jointPanel: JointStudioHandle | undefined,
    shell: StudioShellHandle | undefined;
  const resultFor = () => {
    if (report)
      try {
        return readFields(design, report);
      } catch {
        /* An edit can invalidate a local result. */
      }
    return sampleFields(design);
  };
  const historyStack: Design[] = [],
    future: Design[] = [];
  let clearModel: (() => void) | undefined, draft: ReturnType<typeof mountDraft> | undefined;
  const lab = el("design-lab");
  lab.innerHTML = `<div class="lab-surface">
    <div class="lab-toolbar"><strong id="lab-view-name">Jacket assembly</strong>
    <div class="lab-modes" id="lab-modes"><button id="lab-3d">3D model</button><button id="lab-2d">2D draft</button><button id="lab-weight">Weight &amp; CoG</button><button id="lab-layers">OSNAP &amp; Layers</button></div>
    <div class="lab-modes" id="lab-analysis" hidden><button id="lab-screen">Screening</button><button id="lab-crane">Crane Chart</button><button id="lab-cfd">CFD Compare</button><button id="lab-joint">Joint Studio</button><button id="lab-solved">FEA &amp; CFD</button></div>
    <div class="study-picks" id="study-picks" hidden role="group" aria-label="Detailed cases">
    <button data-study="impact">Wave slam</button><button data-study="offshore">Mudmat entry</button><button data-study="joint">Joint FEA</button></div>
    <div class="lab-exports"><button id="lab-undo" title="Undo design edit" aria-label="Undo design edit">↶</button><button id="lab-redo" title="Redo design edit" aria-label="Redo design edit">↷</button>
    <button id="lab-files" aria-haspopup="true" aria-expanded="false">Files ▾</button>
    <div id="lab-menu" hidden><button id="lab-open">Open recipe or review…</button><button id="study-open">Open physics run…</button><button id="lab-inspect">Inspect STEP or GLB…</button><button id="lab-author-seq">Author .seq.json…</button><button id="lab-save">Save review (no sketch)</button><button id="lab-recipe">CAD recipe</button><button id="lab-dxf">Arrangement DXF</button><button id="lab-bom">Material take-off CSV</button><button id="lab-seq">Linked Procedure</button><button id="lab-cad-json">CAD manifest</button><button id="lab-sim-json">Simulation manifest</button></div></div></div>
    <div class="lab-stage"><div id="lab-model"></div><div id="lab-draft" hidden></div><div id="lab-weight-view" hidden></div><div id="lab-draft-tools" hidden></div><div id="lab-crane-view" hidden></div><div id="lab-cfd-view" hidden></div><div id="lab-joint-view" hidden></div><div id="study-canvas" hidden></div></div>
    <div id="lab-metrics"></div></div>
    <div class="lab-panel"><div class="lab-scroll">
    <div id="lab-result"></div><form id="lab-edit"><div class="lab-row"><h2 id="lab-heading"></h2><button type="button" id="lab-reset">Reset</button></div><div id="lab-fields"></div></form>
    <details id="lab-basis"><summary>Basis & limitations</summary><p>Fictional four-leg jacket. Gross steel take-off, flooded tubes, no joint deductions. Symmetric lift and steady current. Axial leg stress is not a von Mises field. Separate wave-impact and local-joint studies are available under Simulation. No buckling or soil capacity checks. Limits are inputs, not certified working values.</p><p>External Gmsh, CalculiX and OpenFOAM jobs run separately via the CLI. They do not authorize a lift or replace this estimate.</p></details>
    </div><div class="lab-action"><div role="alert" id="lab-error" hidden></div><button id="lab-next" form="lab-edit"></button></div></div>
    <input type="file" id="study-input" accept=".json" hidden><input type="file" id="lab-input" accept=".json" hidden>`;
  const form = el<HTMLFormElement>("lab-edit");
  function error(message = "") {
    el("lab-error").textContent = message;
    el("lab-error").hidden = !message;
  }
  function fail(e: unknown) {
    error(e instanceof Error ? e.message.slice(0, 240) : "Unable to read this design.");
  }
  const selected = (id: string, value: boolean) => el(id).setAttribute("aria-pressed", String(value));
  function setView(mode: "3d" | "2d" | "weight" | "layers") {
    el("study-canvas").hidden = true;
    el("lab-crane-view").hidden = true;
    el("lab-cfd-view").hidden = true;
    el("lab-joint-view").hidden = true;
    cadView = mode;
    selected("lab-3d", mode === "3d");
    selected("lab-2d", mode === "2d");
    selected("lab-weight", mode === "weight");
    selected("lab-layers", mode === "layers");
    el("lab-model").hidden = mode !== "3d";
    el("lab-draft").hidden = mode !== "2d";
    el("lab-weight-view").hidden = mode !== "weight";
    el("lab-draft-tools").hidden = mode !== "layers";
    if (mode === "2d" && !draft) draft = mountDraft(el("lab-draft"), design.cad);
    if (mode === "weight") {
      if (!weightPanel) {
        weightPanel = mountWeightControlPanel(el("lab-weight-view"), {
          cad: design.cad,
          daf: design.sim.settings.daf,
          hookLimitTonnes: design.sim.settings.hookLimit,
          onExportCsv: () => save("jacket-takeoff.csv", takeoff(design.cad)),
        });
      } else {
        weightPanel.update(design.cad, design.sim.settings.daf, design.sim.settings.hookLimit);
      }
    }
    if (mode === "layers") {
      if (!draftToolsPanel) {
        draftToolsPanel = mountDraftingToolsPanel(el("lab-draft-tools"), {
          cad: design.cad,
          onExportDimsDxf: (name, content) => save(name, content),
        });
      } else {
        draftToolsPanel.update(design.cad);
      }
    }
    if (mode === "3d" && !clearModel) {
      const results = useExternal && stage === "sim" ? resultFor() : undefined;
      const field = results
        ? {
            byMember: true,
            stressMPa: design.cad.members.map(
              (m) => results.fea.members.find((v) => v.id === m.id)!.stressMPa,
            ),
            tensions: [],
          }
        : design.sim;
      clearModel = mountModel(el("lab-model"), design.cad, stage === "sim" ? field : undefined);
    }
  }
  function inputs() {
    const r = design.cad.recipe;
    const values: Record<string, unknown> =
      stage === "sim"
        ? { ...design.sim.settings }
        : { ...r, topX: r.topBay[0], topZ: r.topBay[1], baseX: r.baseBay[0], baseZ: r.baseBay[1] };
    const fields = stage === "sim" ? simFields : cadFields;
    el("lab-fields").innerHTML = fields
      .map(
        ([key, name, unit]) =>
          `<label><span>${name}</span><input type="number" name="${key}" aria-label="${name}" required step="${key === "levels" ? 1 : "any"}" min="${key === "levels" ? 2 : key === "current" ? 0 : key === "daf" ? 1 : 0.000001}" value="${Number((Number(values[key]) * (unit === "mm" ? 1000 : 1)).toPrecision(12))}"><small>${unit}</small></label>`,
      )
      .join("");
  }
  function readEdits() {
    const data = new FormData(form);
    const value = (name: string) => Number(data.get(name));
    const r: Recipe = { ...design.cad.recipe };
    const settings: Settings = { ...design.sim.settings };
    if (stage === "sim") for (const [k] of simFields) settings[k] = value(k);
    else {
      r.topBay = [value("topX"), value("topZ")];
      r.baseBay = [value("baseX"), value("baseZ")];
      for (const [key, , unit] of cadFields)
        if (key in r) Object.assign(r, { [key]: value(key) / (unit === "mm" ? 1000 : 1) });
    }
    return solveDesign(r, settings);
  }
  function summary() {
    const { cad: c, sim: s } = design;
    const sim = stage === "sim";
    const metrics = sim
      ? [
          ["Hook load", number(s.hookLoad) + " t"],
          ["Peak sling", number(Math.max(...s.tensions)) + " t"],
          ["Current drag", number(s.dragKN) + " kN"],
          ["Mat pressure", number(s.bearingKPa) + " kPa"],
        ]
      : [
          ["Dry mass", number(c.mass) + " t"],
          ["Steel volume", number(c.volume) + " m³"],
          ["CoG height", number(c.cog.y, 2) + " m"],
          ["Members", c.members.length + " + 4 mats"],
        ];
    el("lab-metrics").innerHTML = metrics
      .map(([name, v]) => `<div>${name}<strong>${v}</strong></div>`)
      .join("");
    const result = el("lab-result");
    if (!sim) {
      result.innerHTML =
        '<div class="lab-kicker">DESIGN BASIS &nbsp; / &nbsp; SI</div><h3>Four-leg jacket</h3><p>Dimensions drive the model, its mass and the linked lift sequence.</p>';
      return;
    }
    const external = resultFor();
    if (useExternal && external) {
      const { fea, flow } = external;
      result.innerHTML = `<div class="lab-kicker">${report ? "REVIEW" : "SAVED"} SOLVER RUN</div>
      <h3>Suspended lift</h3><p>Gmsh + CalculiX · ${fea.mesh.nodes} nodes, ${fea.mesh.elements} truss elements. All four lift points restrained. Select a member to inspect its signed axial stress.</p>
      <dl><dt>Peak |axial stress|</dt><dd>${number(fea.maxAbsStressMPa, 3)} MPa</dd><dt>Max displacement</dt><dd>${number(fea.maxDisplacementMm, 3)} mm</dd></dl>
      <h3>Steady crossflow</h3><p>OpenFOAM · one Ø${number(flow.diameterM, 2)} m member at ${number(flow.currentMps, 2)} m/s, ${flow.iterations} iterations.</p>
      <dl><dt>Section drag</dt><dd>${number(flow.dragNPerM)} N/m</dd><dt>Drag coefficient</dt><dd>${number(flow.cd, 3)}</dd><dt>Min wall pressure</dt><dd>${number(flow.wallPressureMinPa, 0)} Pa</dd><dt>Max wall pressure</dt><dd>${number(flow.wallPressureMaxPa, 0)} Pa</dd></dl>
      <p>Gauge pressure relative to outlet. This global truss and steady section exclude local bending and wave impact. See Joint FEA and Wave slam for separate cases. Procedure checks use the separate screening model.</p>`;
      el("lab-metrics").innerHTML = [
        ["Peak axial", number(fea.maxAbsStressMPa, 2) + " MPa"],
        ["Displacement", number(fea.maxDisplacementMm, 3) + " mm"],
        ["Section drag", number(flow.dragNPerM) + " N/m"],
        ["Drag coefficient", number(flow.cd, 3)],
      ]
        .map(([k, v]) => `<div>${k}<strong>${v}</strong></div>`)
        .join("");
      return;
    }
    const findings = api.preview(design).findings;
    const factors: [string, number][] = [
      ["Hook", s.hookLoad / s.settings.hookLimit],
      ["Max sling", Math.max(...s.tensions) / s.settings.slingLimit],
      ["Axial stress", s.utilization],
    ];
    result.innerHTML = `<div class="lab-kicker">ANALYTICAL ONLY</div><h3>Lift & current</h3><p>Estimated demand / input limit. Dry jacket only, excluding rigging mass. ${external ? "See FEA &amp; CFD for the separate solver cases." : "No matching solver run. Import a new solver review via Files."}</p>${factors.map(([k, v]) => `<div class="lab-ratio" data-over="${v > 1}"><span>${k}</span><strong>${number(v * 100)}%</strong><i><b style="width:${Math.min(100, v * 100)}%"></b></i></div>`).join("")}<p>Peak axial stress ${number(Math.max(...s.stressMPa), 2)} MPa</p><div id="lab-checks"></div>`;
    const checks = el("lab-checks");
    if (!findings.length) checks.textContent = "No findings within this screening model.";
    for (const f of findings) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "lab-finding";
      item.dataset.level = f.severity;
      item.textContent = `${f.stepId ? f.stepId.toUpperCase() + " · " : ""}${f.message}`;
      item.onclick = () => go("procedure", f.stepId);
      checks.append(item);
    }
  }
  function primary() {
    el("lab-next").textContent = dirty
      ? "Apply changes"
      : stage === "cad"
        ? "Review simulation  →"
        : "Open Procedure  →";
    el<HTMLButtonElement>("lab-undo").disabled = !dirty && !historyStack.length;
    el<HTMLButtonElement>("lab-redo").disabled = dirty || !future.length;
    shell?.setDirty(dirty);
  }
  function paint() {
    document.body.dataset.stage = stage;
    const studioHost = el("studio-lab");
    studioHost.hidden = stage !== "studio";
    lab.hidden = stage === "procedure" || stage === "studio";
    for (const id of ["procedure-main", "transport", "procedure-info"]) el(id).hidden = stage !== "procedure";
    for (const s of ["studio", "cad", "sim", "procedure"] as const) {
      const b = el("stage-" + s);
      b.setAttribute("aria-current", stage === s ? "step" : "false");
      b.onclick = () => go(s);
    }
    document.title = `${label[stage]} · Methorium`;
    clearModel?.();
    clearModel = undefined;
    releaseStepAutoload?.();
    releaseStepAutoload = undefined;
    if (stage !== "studio") {
      releaseStudio?.();
      releaseStudio = undefined;
    }
    if (stage === "studio") {
      api.pause();
      if (!releaseStudio) {
        releaseStudio = mountStudioTab(studioHost, {
          openCadStep(stepFileName) {
            activeStepParam = stepFileName;
            go("cad");
          },
          openProcedure() {
            go("procedure");
          },
        });
      }
      return;
    }
    if (stage === "procedure") return;
    api.pause();
    el("lab-modes").hidden = stage === "sim";
    lab.dataset.external = String(useExternal && stage === "sim");
    el("lab-analysis").hidden = stage !== "sim";
    const active = stage === "sim" ? study : undefined;
    el("study-picks").hidden = stage !== "sim";
    el("lab-basis").hidden = !!active;
    el("lab-view-name").hidden = stage === "sim";
    lab.dataset.study = active ?? "";
    for (const b of lab.querySelectorAll<HTMLButtonElement>("[data-study]"))
      b.setAttribute("aria-pressed", String(active === b.dataset.study));
    el("lab-edit").hidden = stage === "sim" && (useExternal || !!active);
    el<HTMLButtonElement>("lab-solved").disabled = !resultFor();
    selected("lab-screen", !useExternal && !active && simSubView === "screen");
    selected("lab-crane", stage === "sim" && simSubView === "crane" && !useExternal && !active);
    selected("lab-cfd", stage === "sim" && simSubView === "cfd" && !useExternal && !active);
    selected("lab-joint", stage === "sim" && simSubView === "joint" && !useExternal && !active);
    selected("lab-solved", useExternal && !active);
    if (active) {
      for (const id of ["lab-draft", "lab-weight-view", "lab-draft-tools", "lab-crane-view", "lab-cfd-view", "lab-joint-view", "lab-model"]) el(id).hidden = true;
      el("study-canvas").hidden = false;
      primary();
      clearModel = mountStudy({
        host: el("study-canvas"),
        panel: el("lab-result"),
        metrics: el("lab-metrics"),
        kind: active,
        recipe: design.cad.recipe,
        local: uploaded.get(active),
        save,
        restore: () => {
          uploaded.delete(active);
          paint();
          lab.querySelector(".lab-scroll")!.scrollTop = 0;
          lab.scrollTop = 0;
        },
        open: () => el("study-input").click(),
      });
      return;
    }
    el("lab-view-name").textContent =
      stage === "cad" ? "Jacket assembly" : useExternal ? "Member stress" : "Leg stress & reactions";
    el("lab-heading").textContent = stage === "cad" ? "Geometry" : "Screening inputs";
    inputs();
    summary();
    primary();
    if (stage === "sim" && simSubView !== "screen" && !useExternal) {
      for (const id of ["lab-model", "lab-draft", "lab-weight-view", "lab-draft-tools", "lab-crane-view", "lab-cfd-view", "lab-joint-view", "study-canvas"]) el(id).hidden = true;
      if (simSubView === "crane") {
        el("lab-crane-view").hidden = false;
        if (!cranePanel) cranePanel = mountCraneChartPanel(el("lab-crane-view"), { cad: design.cad, sim: design.sim, onJumpStep: (stepId) => go("procedure", stepId) });
        else cranePanel.update(design.cad, design.sim);
      } else if (simSubView === "cfd") {
        el("lab-cfd-view").hidden = false;
        if (!cfdPanel) cfdPanel = mountCfdComparePanel(el("lab-cfd-view"), { onExportCsv: (name, csv) => save(name, csv) });
      } else if (simSubView === "joint") {
        el("lab-joint-view").hidden = false;
        if (!jointPanel) jointPanel = mountJointFeaStudioPanel(el("lab-joint-view"), { onExportCsv: (name, csv) => save(name, csv) });
      }
    } else {
      setView(stage === "cad" ? cadView : "3d");
    }
    if (stage === "cad" && activeStepParam) {
      const stageHost = lab.querySelector<HTMLElement>(".lab-stage")!;
      releaseStepAutoload = mountStepAutoload(stageHost, activeStepParam, () => {
        activeStepParam = null;
        releaseStepAutoload?.();
        releaseStepAutoload = undefined;
        address();
      });
    }
  }
  function address() {
    const url = new URL(location.href);
    updateQuery(url, stage, design);
    if (stage === "cad" && activeStepParam) url.searchParams.set("step", activeStepParam);
    else url.searchParams.delete("step");
    if (stage === "sim" && study) url.searchParams.set("case", study);
    else if (stage === "sim" && useExternal) url.searchParams.set("case", "solved");
    else url.searchParams.delete("case");
    history.replaceState(null, "", url);
  }
  function change(next: Design, record = true) {
    const result = api.preview(next);
    if (!result.timeline.steps.length)
      throw new Error(result.findings[0]?.message || "Cannot link this design.");
    if (record) {
      historyStack.push(design);
      if (historyStack.length > 40) historyStack.shift();
      future.length = 0;
    }
    design = next;
    dirty = false;
    if (!resultFor()) useExternal = false;
    error();
    draft?.update(next.cad);
    paint();
    address();
  }
  function commit() {
    if (!dirty) return true;
    if (!form.reportValidity()) return false;
    try {
      change(readEdits());
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }
  function go(next: Stage, step?: string) {
    if (next === stage || !commit()) return;
    stage = next;
    error();
    paint();
    address();
    lab.scrollTop = 0;
    lab.querySelector(".lab-scroll")!.scrollTop = 0;
    if (stage === "procedure") api.show(design, step, draft?.deckLines() ?? [], resultFor());
  }
  form.oninput = () => {
    dirty = true;
    error();
    primary();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (dirty) commit();
    else go(stage === "cad" ? "sim" : "procedure");
  };
  el("lab-reset").onclick = () => {
    const baseline = readDesign(new URLSearchParams());
    try {
      change(
        stage === "cad"
          ? solveDesign(baseline.cad.recipe, design.sim.settings)
          : solveDesign(design.cad.recipe, baseline.sim.settings),
      );
    } catch (e) {
      fail(e);
    }
  };
  el("lab-undo").onclick = () => {
    if (dirty) {
      dirty = false;
      inputs();
      error();
      primary();
      return;
    }
    const prev = historyStack.pop();
    if (prev) {
      future.push(design);
      change(prev, false);
    }
  };
  el("lab-redo").onclick = () => {
    const next = future.pop();
    if (next) {
      historyStack.push(design);
      change(next, false);
    }
  };
  const openSimSubView = (view: "screen" | "crane" | "cfd" | "joint") => {
    if (!commit()) return;
    study = undefined;
    useExternal = false;
    simSubView = view;
    paint();
    address();
  };
  el("lab-screen").onclick = () => {
    if (useExternal || study || simSubView !== "screen") openSimSubView("screen");
  };
  el("lab-crane").onclick = () => openSimSubView("crane");
  el("lab-cfd").onclick = () => openSimSubView("cfd");
  el("lab-joint").onclick = () => openSimSubView("joint");
  el("lab-solved").onclick = () => {
    if (!commit()) return;
    if (!resultFor()) return error("No matching run for this input. Use Files to open a new solver review.");
    study = undefined;
    simSubView = "screen";
    useExternal = true;
    paint();
    address();
    lab.querySelector(".lab-scroll")!.scrollTop = 0;
  };
  for (const button of lab.querySelectorAll<HTMLButtonElement>("button[data-study]")) {
    button.onclick = () => {
      if (!commit()) return;
      study = cases.find((v) => v === button.dataset.study);
      useExternal = false;
      error();
      paint();
      address();
      lab.scrollTop = 0;
      lab.querySelector(".lab-scroll")!.scrollTop = 0;
    };
  }
  const studyFile = el<HTMLInputElement>("study-input");
  el("study-open").onclick = () => {
    if (commit()) studyFile.click();
  };
  studyFile.onchange = async () => {
    const file = studyFile.files?.[0];
    studyFile.value = "";
    if (!file) return;
    try {
      if (file.size > 32 * 1024 * 1024) throw Error("Physics file exceeds 32 MiB.");
      const raw = JSON.parse(await file.text());
      const job = parsePhysics(raw, design.cad.recipe);
      study = job.kind;
      uploaded.set(study, { job, file: raw });
      useExternal = false;
      stage = "sim";
      error();
      paint();
      address();
      lab.scrollTop = 0;
      lab.querySelector(".lab-scroll")!.scrollTop = 0;
    } catch (e) {
      fail(e);
    }
  };
  el("lab-3d").onclick = () => setView("3d");
  el("lab-2d").onclick = () => setView("2d");
  el("lab-weight").onclick = () => setView("weight");
  el("lab-layers").onclick = () => setView("layers");
  const menu = el("lab-menu"),
    files = el("lab-files"),
    input = el<HTMLInputElement>("lab-input");
  function toggle(open: boolean) {
    menu.hidden = !open;
    files.setAttribute("aria-expanded", String(open));
  }
  files.onclick = () => toggle(!!menu.hidden);
  document.addEventListener("click", (e) => {
    if (e.target !== files) toggle(false);
  });
  lab.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {
      toggle(false);
      files.focus();
    }
  });
  const seqAuthoring = mountSeqAuthoringDrawer({
    getBaseline: () => api.document(design),
    onDownload: (filename, content) => save(filename, content),
  });
  el("lab-author-seq").onclick = () => seqAuthoring.open();
  el("lab-inspect").onclick = async () => {
    try {
      (await import("./exchange")).openExchange();
    } catch (e) {
      fail(e);
    }
  };
  el("lab-open").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 1048576) throw new Error("Select a recipe or review smaller than 1 MiB.");
      const json = JSON.parse(await file.text());
      const next = json?.cad ? parseReview(json) : solveDesign(json, design.sim.settings);
      study = undefined;
      report = json?.fea || json?.flow ? readFields(next, json) : undefined;
      if (report) {
        stage = "sim";
        useExternal = true;
      }
      change(next);
    } catch (e) {
      fail(e);
    }
  };
  const exports: Record<string, () => [string, unknown]> = {
    save: () => ["jacket.review.json", { ...design, ...resultFor() }],
    recipe: () => ["jacket-lift.cad.json", design.cad.recipe],
    dxf: () => ["jacket-ga.dxf", toDxf(design.cad)],
    bom: () => ["jacket-takeoff.csv", takeoff(design.cad)],
    seq: () => ["jacket-linked.seq.json", api.document(design)],
    "cad-json": () => ["cad-manifest.json", design.cad],
    "sim-json": () => ["sim-manifest.json", design.sim],
  };
  for (const [key, make] of Object.entries(exports))
    el("lab-" + key).onclick = () => {
      if (commit()) save(...make());
    };
  shell = mountStudioShell({
    getStage: () => stage,
    goStage: (next) => go(next),
    openCadStep: (stepName) => {
      activeStepParam = stepName;
      if (stage === "cad") {
        paint();
        address();
      } else {
        go("cad");
      }
    },
    openWeightControl: () => {
      cadView = "weight";
      if (stage === "cad") setView("weight");
      else go("cad");
    },
    openDraftingTools: () => {
      cadView = "layers";
      if (stage === "cad") setView("layers");
      else go("cad");
    },
    openCraneChart: () => {
      study = undefined;
      useExternal = false;
      simSubView = "crane";
      if (stage === "sim") paint();
      else go("sim");
    },
    openCfdCompare: () => {
      study = undefined;
      useExternal = false;
      simSubView = "cfd";
      if (stage === "sim") paint();
      else go("sim");
    },
    openJointStudio: () => {
      study = undefined;
      useExternal = false;
      simSubView = "joint";
      if (stage === "sim") paint();
      else go("sim");
    },
    openSeqAuthoring: () => seqAuthoring.open(),
  });
  paint();
  if (api.warning) error(api.warning);
}
