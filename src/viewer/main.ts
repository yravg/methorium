import "./validation";
import {playLifts} from "./lab/liftPlayback";
import { compileFrame, loadLift, verifyLift } from "./lab/lift";
import { sampleFields, type External } from "./lab/solvers";
import { mountWorkspace } from "./lab/workspace";
import { linkProcedure, readDesign, type Design, type Stage } from "./lab/design";
import { compileLinked } from "../core/linked";
import { createEngineeringOverlay } from "../render/engineeringOverlay";
import * as THREE from "three";
import sample from "../../samples/jacket-lift.seq.json";
import {
  compile,
  decideGate,
  evaluate,
  parseProcedure,
  procedureMinutesAt,
  type SceneState,
  type Timeline,
} from "../core";
import { createSceneView, type SceneView } from "../render/scene";
import { STYLES, styleById, type Style } from "../render/styles";
import { createNarrationPlayer, loadVoiceOver } from "./narration";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function showError(title: string, detail: string, recoverable = true): void {
  $("viewer-error-title").textContent = title;
  $("viewer-error-msg").textContent = detail;
  $<HTMLButtonElement>("retry").hidden = !recoverable;
  $("viewer-error").hidden = false;
}

function clearError(): void {
  $("viewer-error").hidden = true;
}

function setControlsDisabled(disabled: boolean): void {
  for (const id of ["play", "prev-step", "next-step", "scrub", "style"]) {
    const el = document.getElementById(id) as HTMLButtonElement | HTMLInputElement | HTMLSelectElement | null;
    if (el) el.disabled = disabled;
  }
}

$("retry").onclick = () => location.reload();

const params = new URLSearchParams(location.search);
const parsed = parseProcedure(sample);
if (!parsed.ok) {
  const detail = parsed.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
  $("title").textContent = "Sample procedure is invalid";
  $("subtitle").textContent = detail;
  setControlsDisabled(true);
  showError("Sample procedure is invalid", detail, true);
  throw new Error("invalid sample");
}
const vo = await loadVoiceOver(parsed.procedure.id);
const options = vo.manifest ? { voiceOver: vo.manifest } : {};
const preview = (d: Design) => d.cad.edits?.frame
  ? compileFrame(linkProcedure(sample,d),d,options)
  : compileLinked(linkProcedure(sample, d), d.cad, d.sim, options, verifyLift);
const original = parsed.procedure;
let design = readDesign(new URLSearchParams());
let warning: string | undefined;
let stageName: Stage =
  params.get("mode") === "cad" ? "cad" : params.get("mode") === "sim" ? "sim" : "procedure";
try {
  if (params.has("parts")) await loadLift();
  design = readDesign(params);
  const result = preview(design);
  if (!result.timeline.steps.length) throw new Error(result.findings[0]?.message);
} catch {
  design = readDesign(new URLSearchParams());
  stageName = "cad";
  warning = "Invalid design link. Showing the fictional example, not the supplied inputs.";
}
let linked = params.has("mode") && ["cad", "sim", "procedure"].includes(params.get("mode")!);
let { timeline, findings, pacing } = linked ? preview(design) : compile(original, undefined, options);
let narration = createNarrationPlayer(timeline.narration, vo.base);
let gate = decideGate(pacing);

const canvas = $<HTMLCanvasElement>("canvas");
let style: Style = styleById(params.get("style"));
let renderer: THREE.WebGLRenderer | null = null;
let view: SceneView | null = null;
let t = Number(params.get("t") ?? 0) || 0;
let playing = stageName === "procedure" && params.get("play") !== "0" && !params.has("t");
let last = performance.now();
let lastActiveStepId: string | undefined;

let deckLines: number[] = [];
let external: External | undefined = sampleFields(design);
let diagnostic: ReturnType<typeof createEngineeringOverlay> | undefined;
const field = $<HTMLSelectElement>("field-mode");
field.onchange = () => renderAt(t);
function rebuild() {
  diagnostic?.dispose();
  view?.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      obj.geometry.dispose();
      for (const m of [obj.material].flat()) m.dispose();
    }
  });
  view = createSceneView(timeline, style, linked ? {...design.cad.recipe, resolved:design.cad} : undefined);
  const results = external;
  $("field-fea").hidden = !results;
  if (!results && field.value === "fea") field.value = "off";
  const members = results
    ? design.cad.members.map((m) => ({
        ...m,
        stressMPa: results.fea.members.find((v) => v.id === m.id)!.stressMPa,
      }))
    : undefined;
  diagnostic = linked
    ? createEngineeringOverlay(view, design.cad, design.sim, { deckLines, members })
    : undefined;
}
function initRenderer(): boolean {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rebuild();
    clearError();
    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    renderer = null;
    view = null;
    playing = false;
    showError(
      "3D renderer unavailable",
      `${detail}. Steps and findings remain available in the side panel.`,
      true,
    );
    return false;
  }
}

function fmtProc(tl: Timeline, screen: number): string {
  const min = procedureMinutesAt(tl, screen);
  const h = Math.floor(min / 60);
  const m = Math.floor(min % 60);
  return `T+${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function setupStatic(): void {
  $("overlay-control").hidden = !linked;
  $("watch-lifts").hidden = !linked || !design.cad.edits;
  $("watch-lifts").onclick = () => {
    playing=false;
    narration.pause();
    syncPlayButton();
    playLifts(design,preview,t);
  };
  $("title").textContent = linked && design.cad.edits ? "Edited jacket · Linked Procedure" : linked ? "Jacket lift · CAD-linked Procedure" : timeline.title;
  $("subtitle").textContent = (linked && design.cad.edits ? "Dry tilt " + design.sim.tiltDeg!.toFixed(3) + "° · " : "") +
    `${linked ? design.cad.mass.toFixed(1) + " t gross steel · " : ""}Water depth ${timeline.site.waterDepth} m · ${timeline.steps.length} steps · ${timeline.procedureDuration} min of work in ${timeline.duration.toFixed(0)} s`;
  const sel = $<HTMLSelectElement>("style");
  sel.replaceChildren();
  for (const s of Object.values(STYLES)) sel.add(new Option(s.name, s.id, false, s.id === style.id));
  sel.onchange = () => setStyle(sel.value);
  const ol = $("steps");
  ol.replaceChildren(
    ...timeline.steps.map((s, idx) => {
      const li = document.createElement("li");
      li.dataset.id = s.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step-btn";
      btn.textContent = `${s.title} (${s.procEnd - s.procStart} min)`;
      btn.setAttribute(
        "aria-label",
        `Step ${idx + 1} of ${timeline.steps.length}: ${s.title}, ${s.procEnd - s.procStart} minutes`,
      );
      btn.onclick = () => seek(s.start + 0.001);
      li.append(btn);
      return li;
    }),
  );
  $("findings").replaceChildren(
    ...(findings.length ? findings : [{ severity: "info", code: "none", message: "No findings." }]).map((f) => {
      const li = document.createElement("li");
      li.className = f.severity;
      li.textContent = `${"stepId" in f && f.stepId ? `[${f.stepId}] ` : ""}${f.message}`;
      return li;
    }),
  );
  const badge = $("pacing-gate");
  badge.textContent = gate.status === "pass" ? "pass" : "blocked";
  badge.className = `badge ${gate.status === "pass" ? "pass" : "blocked"}`;
  $("pacing").replaceChildren(
    ...(pacing.length
      ? pacing
      : [
          {
            severity: "info",
            ruleId: "none",
            subject: { id: "" },
            message: "No pacing results: every step has lead-in, settle and reading time.",
          },
        ]
    ).map((r) => {
      const li = document.createElement("li");
      li.className = r.severity;
      li.textContent = r.ruleId === "none" ? r.message : `[${r.ruleId} · ${r.subject.id}] ${r.message}`;
      return li;
    }),
  );
  $("assumed").textContent = timeline.assumed.join(", ") || "None";
  $("voiceover").textContent = vo.note;
  $("play").onclick = () => togglePlay();
  $("prev-step").onclick = () => stepBy(-1);
  $("next-step").onclick = () => stepBy(1);
  $("retry").onclick = () => {
    if (!renderer && initRenderer()) {
      resize();
      renderAt(t);
      return;
    }
    location.reload();
  };
  $<HTMLInputElement>("scrub").oninput = (e) => {
    playing = false;
    narration.pause();
    seek((Number((e.target as HTMLInputElement).value) / 1000) * timeline.duration);
  };
}

function syncPlayButton(): void {
  const btn = $<HTMLButtonElement>("play");
  btn.textContent = playing ? "Pause" : "Play";
  btn.setAttribute("aria-pressed", String(playing));
}

function togglePlay(): void {
  narration.unlock();
  if (t >= timeline.duration) {
    t = 0;
    renderAt(0);
  }
  playing = !playing;
  last = performance.now();
  if (playing) narration.jump(t, true);
  else narration.pause();
  syncPlayButton();
}

function stepIndexAt(stepId: string | undefined, time: number): number {
  if (stepId) {
    const byId = timeline.steps.findIndex((step) => step.id === stepId);
    if (byId >= 0) return byId;
  }
  let idx = -1;
  for (const [i, step] of timeline.steps.entries()) {
    if (step.start <= time + 1e-6) idx = i;
  }
  return idx;
}

function stepBy(delta: -1 | 1): void {
  if (!timeline.steps.length) return;
  const current = evaluate(timeline, t);
  const idx = stepIndexAt(current.step?.id, t);
  if (delta < 0 && idx <= 0) return seek(0);
  const step = timeline.steps[idx + delta];
  if (step) seek(step.start + 0.001);
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target.isContentEditable;
}

function setupKeyboard(): void {
  window.addEventListener("keydown", (e) => {
    if (document.body.dataset.stage !== "procedure" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey)
      return;
    if (isInteractiveTarget(e.target)) return;
    if (e.code === "Space") {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      togglePlay();
    } else if (e.key === "k" || e.key === "K") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      playing = false;
      narration.pause();
      seek(t - (e.shiftKey ? 5 : 1));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      playing = false;
      narration.pause();
      seek(t + (e.shiftKey ? 5 : 1));
    } else if (e.key === "[" || e.key === "PageUp") {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === "]" || e.key === "PageDown") {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === "Home") {
      e.preventDefault();
      playing = false;
      narration.pause();
      seek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      playing = false;
      narration.pause();
      seek(timeline.duration);
    }
  });
}

function setStyle(id: string): void {
  style = styleById(id);
  $<HTMLSelectElement>("style").value = style.id;
  document.body.classList.toggle("dark", style.id === "blueprint");
  if (renderer) {
    rebuild();
    resize();
  }
  renderAt(t);
}

function resize(): void {
  if (!renderer || !view) return;
  const stage = $("stage");
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  if (w <= 0 || h <= 0) return;
  renderer.setSize(w, h, false);
  view.resize(w, h);
}

function revealStep(item: Element | null | undefined): void {
  const panel = item?.closest("aside");
  if (!item || !panel || panel.contains(document.activeElement)) return;
  const bounds = item.getBoundingClientRect();
  const area = panel.getBoundingClientRect();
  if (bounds.top < area.top || bounds.bottom > area.bottom) {
    panel.scrollTop += bounds.top - area.top - (area.height - bounds.height) / 2;
  }
}

function updateOverlay(s: SceneState): void {
  const captionText = s.caption?.text?.trim() ?? "";
  const captionEl = $("caption");
  captionEl.textContent = captionText;
  captionEl.hidden = captionText.length === 0;

  const crane = Object.values(s.cranes)[0];
  const load = Object.values(s.loads)[0];
  const hudLines = [
    crane ? `Hook elevation ${crane.hookElevation.toFixed(1)} m` : "",
    crane ? `Slew ${crane.slew.toFixed(0)}°` : "",
    crane && linked && design.cad.edits ? "Static hook incl. rigging " + crane.hookLoad.toFixed(1) + " t" :
    crane ? `Hook load ${crane.hookLoad.toFixed(0)} t` : "",
    linked && design.cad.edits && crane?.hookLoad ? "Dry factored steel " + design.sim.hookLoad.toFixed(1) + " t" : "",
    load ? `Jacket base ${load.base.y.toFixed(1)} m` : "",
  ].filter(Boolean);
  if (load?.pose) {
    hudLines.push("Tilt " + load.pose.tiltDeg.toFixed(3) + "°");
    hudLines.push("Factored slings · t");
    for (const i of [0,2]) hudLines.push("LP"+(i+1)+" "+load.pose.tensions[i]!.toFixed(2)+
      "  LP"+(i+2)+" "+load.pose.tensions[i+1]!.toFixed(2));
  }
  const hudEl = $("hud");
  hudEl.replaceChildren(
    ...hudLines.map((line) => {
      const div = document.createElement("div");
      div.textContent = line;
      return div;
    }),
  );
  hudEl.hidden = hudLines.length === 0;

  const activeIdx = stepIndexAt(s.step?.id, s.t);
  const activeStep = activeIdx >= 0 ? timeline.steps[activeIdx] : undefined;
  const activeId = activeStep?.id;
  let activeLi: HTMLElement | null = null;
  for (const child of $("steps").children) {
    const li = child as HTMLElement;
    const isActive = li.dataset.id === activeId;
    li.classList.toggle("active", isActive);
    const btn = li.querySelector("button");
    if (btn) {
      if (isActive) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    }
    if (isActive) activeLi = li;
  }
  if (activeId !== lastActiveStepId) {
    lastActiveStepId = activeId;
    revealStep(activeLi);
  }

  const totalSteps = timeline.steps.length;
  const stepLabel = activeStep
    ? `Step ${activeIdx + 1}/${totalSteps} · ${activeStep.title}`
    : totalSteps > 0
      ? `Step 0/${totalSteps}`
      : "No steps";
  const stepStatus = $("step-status");
  if (stepStatus.textContent !== stepLabel) stepStatus.textContent = stepLabel;
  stepStatus.title = stepLabel;

  $<HTMLButtonElement>("prev-step").disabled = activeIdx <= 0;
  $<HTMLButtonElement>("next-step").disabled = totalSteps === 0 || activeIdx >= totalSteps - 1;

  const ratio = timeline.duration > 0 ? s.t / timeline.duration : 0;
  const pct = Math.round(ratio * 100);
  $("clock").textContent =
    `${s.t.toFixed(1)} / ${timeline.duration.toFixed(1)} s (${pct}%) · ${fmtProc(timeline, s.t)}`;
  const scrub = $<HTMLInputElement>("scrub");
  scrub.value = String(Math.round(ratio * 1000));
  scrub.setAttribute(
    "aria-valuetext",
    `${s.t.toFixed(1)} of ${timeline.duration.toFixed(1)} seconds (${pct}%), ${stepLabel}`,
  );
  syncPlayButton();

  const labels = $("labels");
  const activeView = view;
  if (!activeView) {
    labels.replaceChildren();
    return;
  }
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const anchors = activeView.anchors();
  labels.replaceChildren(
    ...Object.entries(anchors).flatMap(([id, p]) => {
      const v = p.clone().project(activeView.camera);
      if (v.z < -1 || v.z > 1) return [];
      const x = ((v.x + 1) / 2) * w;
      const y = ((1 - v.y) / 2) * h;
      if (x < -40 || x > w + 40 || y < -20 || y > h + 40) return [];
      const el = document.createElement("div");
      el.className = "label";
      el.textContent = timeline.actors[id]?.label ?? id;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      return [el];
    }),
  );
}

/** Deterministic: the frame depends only on t, the timeline and the style. Used by capture. */
function renderAt(time: number): void {
  const safe = Number.isFinite(time) ? time : 0;
  t = Math.min(Math.max(safe, 0), timeline.duration);
  const s = evaluate(timeline, t);
  if (renderer && view) {
    view.apply(s);
    const mode = field.value as "off" | "stress" | "forces" | "plan" | "fea";
    diagnostic?.apply(s, mode);
    const key = $("field-key");
    key.hidden = !linked || mode === "off";
    if (!key.hidden) {
      const suspended = Object.values(s.loads).some((l) => l.support === "hook");
      key.textContent =
        mode === "plan"
          ? "Deck · blue / footprint · amber / target · teal" + (deckLines.length ? " / drawing · purple" : "")
          : !suspended
            ? "Overlay available while suspended"
            : mode === "fea" && external
              ? "Static truss |stress| · blue 0 to red " +
                external.fea.maxAbsStressMPa.toFixed(2) +
                " MPa · not a time history"
              : mode === "stress"
                ? "Axial estimate " +
                  Math.max(...design.sim.stressMPa).toFixed(2) +
                  " MPa · yield ratio: teal <50%, blue <80%, amber <100%, red ≥100%"
                : "Sling estimate " +
                  Math.max(...(Object.values(s.loads)[0]?.pose?.tensions ?? design.sim.tensions)).toFixed(1) +
                  " t max · blue within / red above limit";
    }
    renderer.render(view.scene, view.camera);
  }
  updateOverlay(s);
}

function seek(time: number): void {
  renderAt(time);
  narration.jump(t, playing);
}

function frame(now: number): void {
  if (playing) {
    const dt = Math.max((now - last) / 1000, 0);
    t += dt;
    if (t >= timeline.duration) {
      t = timeline.duration;
      playing = false;
      narration.pause();
    }
    renderAt(t);
    if (playing) narration.tick(t);
  }
  last = now;
  requestAnimationFrame(frame);
}

declare global {
  interface Window {
    methorium: { renderAt: (t: number) => void; duration: number; ready: boolean };
  }
}

mountWorkspace(design, stageName, {
  preview,
  document: (d) => linkProcedure(sample, d),
  warning,
  pause() {
    playing = false;
    narration.pause();
    syncPlayButton();
  },
  show(d, step, lines, results) {
    deckLines = lines ?? [];
    external = results;
    linked = !!d;
    if (d) design = d;
    ({ timeline, findings, pacing } = d ? preview(d) : compile(original, undefined, options));
    gate = decideGate(pacing);
    narration.pause();
    narration = createNarrationPlayer(timeline.narration, vo.base);
    setupStatic();
    lastActiveStepId = undefined;
    if (renderer) rebuild();
    else initRenderer();
    resize();
    window.methorium.duration = timeline.duration;
    const match = timeline.steps.find((s) => s.id === step);
    seek(match ? (match.motionStart + match.motionEnd) / 2 : 0);
  },
});
setupStatic();
setupKeyboard();
document.body.classList.toggle("dark", style.id === "blueprint");
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  playing = false;
  narration.pause();
  syncPlayButton();
  showError("3D view interrupted", "WebGL context was lost. Click Retry to restore the view.", true);
});
canvas.addEventListener("webglcontextrestored", () => {
  if (renderer) {
    rebuild();
    clearError();
    resize();
    renderAt(t);
  }
});
if (stageName === "procedure") initRenderer();
const handleResize = () => {
  resize();
  renderAt(t);
  revealStep(document.querySelector("#steps li.active"));
};
window.addEventListener("resize", handleResize);
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(handleResize).observe($("stage"));
}
resize();
renderAt(t);
window.methorium = { renderAt, duration: timeline.duration, ready: true };
requestAnimationFrame(frame);
