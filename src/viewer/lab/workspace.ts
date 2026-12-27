import { cases, type PhysicsCase } from "../../../services/solvers/study";
import { parsePhysics, type Report } from "./physicsData";
import { mountStudy } from "./studyPanel";
import { readFields, sampleFields, type External } from "./solvers";
import { toDxf } from "../../../packages/cad-core";
import { mountDraft } from "./draft";
import { compareDesigns, comparisonPanel } from "./comparison";
import { mountModel } from "./model";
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
import "./focus.css";
import { loadLift } from "./lift";
import { compareJackets } from "./jacketComparison";
import { openBuild } from "./buildMode";
import { partEditor } from "./partEditor";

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
const label = { cad: "CAD & drafting", sim: "Simulation", procedure: "Procedure" };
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
  const queryCase = new URL(location.href).searchParams.get("case");
  let study: PhysicsCase | undefined =
    initialStage === "sim" ? cases.find((k) => k === queryCase) : undefined;
  const uploaded = new Map<PhysicsCase, { file: unknown; job: Report }>();
  if (initial.cad.edits) study = undefined;
  let baseline = initial;
  if (initial.cad.edits) {
    try { baseline = solveDesign(initial.cad.recipe,initial.sim.settings); }
    catch { /* An edited footprint can pass the landing check when the original cannot. */ }
  }
  let updateScreening: ((next: Design["sim"]) => void) | undefined;
  let design = initial,
    stage = initialStage,
    showingDraft = false,
    dirty = false;
  const resultFor = (candidate = design) => {
    if (report)
      try {
        return readFields(candidate, report);
      } catch {
        /* An edit can invalidate a local result. */
      }
    return sampleFields(candidate);
  };
  const historyStack: Design[] = [],
    future: Design[] = [];
  let clearModel: (() => void) | undefined, draft: ReturnType<typeof mountDraft> | undefined;
  const lab = el("design-lab");
  lab.innerHTML = `<div class="lab-surface">
    <div class="lab-toolbar"><strong id="lab-view-name">Jacket assembly</strong>
    <div class="lab-modes" id="lab-modes"><button id="lab-3d">3D model</button><button id="lab-build">Build</button><button id="lab-2d">2D draft</button></div>
    <div id="cad-layout">
      <button id="lab-focus" type="button" aria-pressed="false" title="Toggle CAD focus mode">
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/></svg>
        <span>Focus</span></button>
      <button type="button" id="part-edit" disabled title="Select a brace or mudmat">Edit part</button>
      <button id="cad-geometry" type="button" aria-controls="cad-inspector" aria-expanded="false" hidden>Geometry</button>
    </div>
    <div class="lab-modes" id="lab-analysis" hidden><button id="lab-screen">Screening</button><button id="lab-solved">FEA &amp; CFD</button></div>
    <button id="compare-jackets" hidden>Compare jackets</button>
    <div class="study-picks" id="study-picks" hidden role="group" aria-label="Detailed cases">
    <button data-study="impact">Wave slam</button><button data-study="offshore">Mudmat entry</button><button data-study="joint">Joint FEA</button></div>
    <div class="lab-exports"><button id="lab-undo" title="Undo design edit" aria-label="Undo design edit">↶</button><button id="lab-redo" title="Redo design edit" aria-label="Redo design edit">↷</button>
    <button id="lab-files" aria-haspopup="true" aria-expanded="false">Files ▾</button>
    <div id="lab-menu" hidden><button id="lab-open">Open recipe or review…</button><button id="study-open">Open physics run…</button><button id="lab-inspect">Inspect STEP or GLB…</button><button id="lab-save">Save review (no sketch)</button><button id="lab-recipe">CAD recipe</button><button id="lab-dxf">Arrangement DXF</button><button id="lab-bom">Material take-off CSV</button><button id="lab-seq">Linked Procedure</button><button id="lab-occt" hidden>OCCT assembly ZIP</button><button id="lab-cad-json">CAD manifest</button><button id="lab-sim-json">Simulation manifest</button></div></div></div>
    <div class="lab-stage"><div id="lab-model"></div><div id="lab-draft" hidden></div><div id="study-canvas" hidden></div></div>
    <div id="lab-metrics"></div></div>
    <div class="lab-panel" id="cad-inspector"><div class="lab-scroll">
    <button type="button" id="cad-close" aria-label="Close geometry" hidden>×</button>
    <div id="lab-result"></div><form id="lab-edit"><div class="lab-row"><h2 id="lab-heading"></h2><button type="button" id="lab-reset">Reset</button></div><div id="lab-fields"></div></form>
    <details id="lab-basis"><summary>Basis & limitations</summary><p>Fictional four-leg jacket. Gross steel take-off, flooded tubes, no joint deductions. Dry four-sling lift and steady current. Part edits use Rust with a freely suspended rigid jacket and four equal-length, equally compliant taut slings. Tilt is static. Playback stays level. No skew, slack redistribution or rigging weight. The separate landed case assumes four equal-stiffness supports and full contact. Axial leg stress is not a von Mises field. Separate wave-impact and local-joint studies are available under Simulation. No buckling or soil capacity checks. Limits are inputs, not certified working values.</p><p>External Gmsh, CalculiX and OpenFOAM jobs run separately via the CLI. They do not authorize a lift or replace this estimate.</p></details>
    </div><div class="lab-action"><span id="comparison-live" role="status"></span><div role="alert" id="lab-error" hidden></div><button id="lab-next" form="lab-edit"></button></div></div>
    <input type="file" id="study-input" accept=".json" hidden><input type="file" id="lab-input" accept=".json" hidden>`;
  const form = el<HTMLFormElement>("lab-edit");
  // Layout changes never remount the model or recreate the draft and form.
  const focus = el("lab-focus"), geometry = el("cad-geometry"), close = el("cad-close");
  const inspector = el("cad-inspector");
  let focused = new URL(location.href).searchParams.get("focus") === "1";
  function layout(open: boolean) {
    const active = stage === "cad" && focused;
    lab.classList.toggle("cad-focus", active);
    el("cad-layout").hidden = stage !== "cad";
    focus.setAttribute("aria-pressed", String(active));
    focus.querySelector("span")!.textContent = active ? "Exit focus" : "Focus";
    geometry.hidden = close.hidden = !active;
    geometry.setAttribute("aria-expanded", String(active && open));
    inspector.hidden = active && !open;
    if (active) lab.scrollTop = 0;
    if (active && open) lab.querySelector(".lab-scroll")!.scrollTop = 0;
  }
  focus.onclick = () => {
    focused = !focused;
    layout(dirty || !el("lab-error").hidden);
    const url = new URL(location.href);
    if (focused) url.searchParams.set("focus", "1");
    else url.searchParams.delete("focus");
    history.replaceState(null, "", url);
  };
  geometry.onclick = () => {
    layout(!!inspector.hidden);
    if (!inspector.hidden) close.focus({ preventScroll: true });
  };
  close.onclick = () => {
    layout(false);
    geometry.focus();
  };
  inspector.addEventListener("keydown", e => {
    if (e.key === "Escape" && !close.hidden) {
      e.preventDefault();
      close.click();
    }
  });
  function error(message = "") {
    el("lab-error").textContent = message;
    el("lab-error").hidden = !message;
    if (message && inspector.hidden) layout(true);
  }
  function fail(e: unknown) {
    error(e instanceof Error ? e.message.slice(0, 240) : "Unable to read this design.");
  }
  const compare = () => {
    try { compareJackets(design,api.preview); }
    catch (e) {
      const message = "Original jacket comparison unavailable. " + String(e);
      if (parts.active) el("part-status").textContent = message;
      else error(message);
    }
  };
  el("compare-jackets").onclick = () => { if (commit()) compare(); };
  const parts = partEditor(lab, () => design, () => {
    if (dirty) {
      error("Apply or undo your geometry edits first.");
      return false;
    }
    layout(false);
    return true;
  }, () => { summary(); primary(); variantControls(); }, edits => {
    const next = solveDesign(design.cad.recipe,design.sim.settings,edits);
    const result = api.preview(next);
    if (!result.timeline.steps.length) throw Error(result.findings[0]?.message ?? "Cannot link the lift.");
    return next;
  }, next => {
    // Preserve the live drawing and its camera while applying an edit.
    change(next,true,true);
  }, compare);
  el("lab-build").onclick = () => {
    if (!parts.finish() || !commit()) return;
    const original = design;
    openBuild(original, api.preview, next => {
      if (design !== original) throw Error("The active design changed. Reopen Build.");
      showingDraft = false;
      change(next);
    });
  };
  function variantControls() {
    const variant = !!design.cad.edits;
    el("compare-jackets").hidden = !variant || parts.active;
    for (const id of ["lab-2d","lab-recipe","lab-dxf","study-open"])
      el<HTMLButtonElement>(id).disabled = variant;
    el("study-picks").hidden = stage !== "sim" || variant;
    el("lab-2d").title = variant ? "Drafting requires the original uniform sections." : "";
    el("lab-solved").title = variant ? "Saved solver runs exclude edited parts." : "";
    if (variant) showingDraft = false;
  }
  const selected = (id: string, value: boolean) => el(id).setAttribute("aria-pressed", String(value));
  function setView(plan: boolean) {
    el("study-canvas").hidden = true;
    showingDraft = plan;
    el("part-edit").hidden = plan;
    selected("lab-2d", plan);
    selected("lab-3d", !plan);
    el("lab-draft").hidden = !plan;
    el("lab-model").hidden = plan;
    if (plan && !draft) draft = mountDraft(el("lab-draft"), design.cad);
    if (!plan && !clearModel) {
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
      const model = mountModel(el("lab-model"), design.cad, stage === "sim" ? field : undefined, stage === "cad" ? parts : undefined);
      clearModel = model.dispose;
      if (stage === "sim" && !useExternal) updateScreening = model.updateScreening;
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
    if (stage === "sim") {
      const sling = form.querySelector<HTMLInputElement>('[name="slingLimit"]')!;
      const picks = document.createElement("div");
      picks.className = "sling-picks";
      picks.setAttribute("role", "group");
      picks.setAttribute("aria-label", "Example sling limits");
      for (const tonnes of [450, 400, 200]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = tonnes + " t";
        button.onclick = () => {
          sling.value = String(tonnes);
          sling.dispatchEvent(new Event("input", { bubbles: true }));
        };
        picks.append(button);
      }
      const select = () => {
        for (const button of picks.children)
          button.setAttribute("aria-pressed", String(button.textContent === sling.valueAsNumber + " t"));
      };
      sling.oninput = select;
      select();
      sling.closest("label")!.after(picks);
    }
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
    return solveDesign(r, settings, design.cad.edits);
  }
  function summary(candidate = design, compiled?: CompileResult) {
    const { cad: c, sim: s } = candidate;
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
    const external = resultFor(candidate);
    el<HTMLButtonElement>("lab-solved").disabled = !external;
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
    const findings = (compiled ?? api.preview(candidate)).findings;
    result.innerHTML = (c.edits ? '<div class="lab-kicker">Rust · Edited jacket</div><h3>Estimated tilt ' +
      s.tiltDeg!.toFixed(3) + '°</h3><p>Equal compliance · Four taut slings<br>' +
      s.tensions.map((t,i) => "LP"+(i+1)+" "+t.toFixed(2)+" t").join(" · ") + '</p>' : "") +
      comparisonPanel(baseline, candidate, dirty, [...cadFields, ...simFields]) +
      `<p>Peak axial stress ${number(Math.max(...s.stressMPa), 2)} MPa · ${external ? "Separate FEA &amp; CFD available" : "No matching solver run"}</p><div id="lab-checks"></div>`;
    el("pin-design").onclick = () => {
      baseline = design;
      summary();
    };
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
    geometry.textContent = dirty ? "Geometry •" : "Geometry";
    geometry.title = dirty ? "Unapplied geometry edits" : "Edit jacket geometry";
    el("lab-next").textContent = dirty
      ? "Apply changes"
      : stage === "cad"
        ? "Review simulation  →"
        : "Open Procedure  →";
    el<HTMLButtonElement>("lab-undo").disabled = !dirty && !historyStack.length;
    el<HTMLButtonElement>("lab-redo").disabled = dirty || !future.length;
  }
  function paint() {
    el("comparison-live").textContent = "";
    document.body.dataset.stage = stage;
    layout(false);
    lab.hidden = stage === "procedure";
    for (const id of ["procedure-main", "transport", "procedure-info"]) el(id).hidden = !lab.hidden;
    for (const s of ["cad", "sim", "procedure"] as const) {
      const b = el("stage-" + s);
      b.setAttribute("aria-current", stage === s ? "step" : "false");
      b.onclick = () => go(s);
    }
    document.title = `${label[stage]} · Methorium`;
    clearModel?.();
    clearModel = undefined;
    updateScreening = undefined;
    if (stage === "procedure") return;
    api.pause();
    el("lab-modes").hidden = stage === "sim";
    lab.dataset.external = String(useExternal && stage === "sim");
    el("lab-analysis").hidden = stage !== "sim";
    const active = stage === "sim" ? study : undefined;
    variantControls();
    el("lab-basis").hidden = !!active;
    el("lab-view-name").hidden = stage === "sim";
    lab.dataset.study = active ?? "";
    for (const b of lab.querySelectorAll<HTMLButtonElement>("[data-study]"))
      b.setAttribute("aria-pressed", String(active === b.dataset.study));
    el("lab-edit").hidden = stage === "sim" && (useExternal || !!active);
    el<HTMLButtonElement>("lab-solved").disabled = !resultFor();
    selected("lab-screen", !useExternal && !active);
    selected("lab-solved", useExternal && !active);
    if (active) {
      el("lab-draft").hidden = true;
      el("lab-model").hidden = true;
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
    setView(stage === "cad" && showingDraft);
  }
  function address() {
    const url = new URL(location.href);
    updateQuery(url, stage, design);
    if (stage === "sim" && study) url.searchParams.set("case", study);
    else if (stage === "sim" && useExternal) url.searchParams.set("case", "solved");
    else url.searchParams.delete("case");
    history.replaceState(null, "", url);
  }
  function change(next: Design, record = true, inEditor = false) {
    const result = api.preview(next);
    if (!result.timeline.steps.length)
      throw new Error(result.findings[0]?.message || "Cannot link this design.");
    if (record) {
      historyStack.push(design);
      if (historyStack.length > 40) historyStack.shift();
      future.length = 0;
    }
    design = next;
    if (design.cad.edits) { study = undefined; useExternal = false; }
    dirty = false;
    if (!resultFor()) useExternal = false;
    error();
    if (!design.cad.edits) draft?.update(next.cad);
    if (!inEditor) paint();
    address();
  }
  function commit(explicit = false) {
    if (!dirty) return true;
    if (!explicit && focused && stage === "cad") {
      layout(true);
      error("Review your geometry edits. Apply changes or undo before continuing.");
      return false;
    }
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
    if (next === stage || !parts.finish() || !commit()) return;
    stage = next;
    error();
    paint();
    address();
    lab.scrollTop = 0;
    lab.querySelector(".lab-scroll")!.scrollTop = 0;
    if (stage === "procedure") api.show(design, step, design.cad.edits ? [] : draft?.deckLines() ?? [], resultFor());
  }
  function previewScreening() {
    let candidate = design;
    let compiled: CompileResult | undefined;
    if (dirty) {
      try {
        if (!form.checkValidity()) throw new Error("Check the screening inputs.");
        const next = readEdits();
        const result = api.preview(next);
        if (!result.timeline.steps.length) throw new Error(result.findings[0]?.message || "Invalid design.");
        candidate = next;
        compiled = result;
      } catch (e) {
        error("Showing applied values. " + (e instanceof Error ? e.message.slice(0, 160) : "Invalid input."));
      }
    }
    summary(candidate, compiled);
    updateScreening?.(candidate.sim);
    const live = el("comparison-live");
    live.textContent = "";
    if (compiled) {
      const { rows } = compareDesigns(baseline, candidate);
      live.textContent = rows.map(r => r.name + " " + (r.ratio * 100).toFixed(2) + "%" +
        (r.ratio > 1 ? " over limit" : "")).join(" · ");
    }
    if (dirty && !compiled) el("lab-result").querySelector(".lab-kicker")!.textContent = "Invalid input · Applied values";
  }
  form.oninput = () => {
    dirty = true;
    error();
    primary();
    if (stage === "sim") previewScreening();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (dirty) {
      if (commit(true) && !geometry.hidden) geometry.focus();
    } else go(stage === "cad" ? "sim" : "procedure");
  };
  el("lab-reset").onclick = () => {
    const defaults = readDesign(new URLSearchParams());
    try {
      change(
        stage === "cad"
          ? solveDesign(defaults.cad.recipe, design.sim.settings)
          : solveDesign(design.cad.recipe, defaults.sim.settings, design.cad.edits),
      );
    } catch (e) {
      fail(e);
    }
  };
  el("lab-undo").onclick = () => {
    if (dirty) {
      dirty = false;
      inputs();
      if (stage === "sim") previewScreening();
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
  el("lab-screen").onclick = () => {
    if (useExternal || study) {
      study = undefined;
      useExternal = false;
      paint();
      address();
    }
  };
  el("lab-solved").onclick = () => {
    if (!commit()) return;
    if (!resultFor()) return error("No matching run for this input. Use Files to open a new solver review.");
    study = undefined;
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
      if (parts.active) return;
      if (design.cad.edits) throw Error("Physics cases require the unedited geometry.");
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
  el("lab-3d").onclick = () => setView(false);
  el("lab-2d").onclick = () => setView(true);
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
  el("lab-inspect").onclick = async () => {
    try {
      (await import("./exchange")).openExchange();
    } catch (e) {
      fail(e);
    }
  };
  el("lab-open").onclick = () => {
    if (!focused || stage !== "cad" || commit()) input.click();
  };
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 1048576) throw new Error("Select a recipe or review smaller than 1 MiB.");
      const json = JSON.parse(await file.text());
      if (parts.active) return;
      if (json?.cad?.edits) await loadLift();
      if (parts.active) return;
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
  const occt = el<HTMLButtonElement>("lab-occt");
  occt.hidden = !document.querySelector('meta[name="methorium-local-occt"]');
  occt.onclick = async () => {
    if (!commit()) return;
    if (!design.cad.edits) return error("Apply a Build frame or Focus edit before exporting this assembly.");
    const snapshot = design;
    occt.disabled = true;
    files.textContent = "Exporting…";
    try {
      const response = await fetch("/assembly", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(snapshot.cad)
      });
      if (!response.ok) throw Error(await response.text());
      const blob = await response.blob();
      if (snapshot !== design) throw Error("Design changed while exporting. Run export again.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "jacket-assembly.zip";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    } catch (e) { fail(e); }
    finally { occt.disabled = false; files.textContent = "Files ▾"; }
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
  paint();
  if (api.warning) error(api.warning);
}
