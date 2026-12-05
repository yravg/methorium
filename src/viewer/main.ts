import * as THREE from "three";
import sample from "../../samples/jacket-lift.seq.json";
import { compile, decideGate, evaluate, parseProcedure, procedureMinutesAt, type SceneState, type Timeline } from "../core";
import { createSceneView, type SceneView } from "../render/scene";
import { STYLES, styleById, type Style } from "../render/styles";
import { createNarrationPlayer, loadVoiceOver } from "./narration";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const params = new URLSearchParams(location.search);
const parsed = parseProcedure(sample);
if (!parsed.ok) {
  $("title").textContent = "Sample procedure is invalid";
  $("subtitle").textContent = parsed.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
  throw new Error("invalid sample");
}
const vo = await loadVoiceOver(parsed.procedure.id);
const { timeline, findings, pacing } = compile(parsed.procedure, undefined, vo.manifest ? { voiceOver: vo.manifest } : {});
const narration = createNarrationPlayer(timeline.narration, vo.base);
const gate = decideGate(pacing);

const canvas = $<HTMLCanvasElement>("canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

let style: Style = styleById(params.get("style"));
let view: SceneView = createSceneView(timeline, style);
let t = Number(params.get("t") ?? 0) || 0;
let playing = params.get("play") !== "0" && !params.has("t");
let last = performance.now();

function fmtProc(tl: Timeline, screen: number): string {
  const min = procedureMinutesAt(tl, screen);
  const h = Math.floor(min / 60);
  const m = Math.floor(min % 60);
  return `T+${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function setupStatic(): void {
  $("title").textContent = timeline.title;
  $("subtitle").textContent = `Water depth ${timeline.site.waterDepth} m · ${timeline.steps.length} steps · ${timeline.procedureDuration} min of work in ${timeline.duration.toFixed(0)} s`;
  const sel = $<HTMLSelectElement>("style");
  for (const s of Object.values(STYLES)) sel.add(new Option(s.name, s.id, false, s.id === style.id));
  sel.onchange = () => setStyle(sel.value);
  const ol = $("steps");
  ol.replaceChildren(
    ...timeline.steps.map((s) => {
      const li = document.createElement("li");
      li.textContent = `${s.title} (${s.procEnd - s.procStart} min)`;
      li.dataset.id = s.id;
      li.onclick = () => seek(s.start + 0.001);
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
    ...(pacing.length ? pacing : [{ severity: "info", ruleId: "none", subject: { id: "" }, message: "No pacing results: every step has lead-in, settle and reading time." }]).map((r) => {
      const li = document.createElement("li");
      li.className = r.severity;
      li.textContent = r.ruleId === "none" ? r.message : `[${r.ruleId} · ${r.subject.id}] ${r.message}`;
      return li;
    }),
  );
  $("assumed").textContent = timeline.assumed.join(", ") || "None";
  $("voiceover").textContent = vo.note;
  $("play").onclick = () => {
    narration.unlock();
    if (t >= timeline.duration) t = 0;
    playing = !playing;
    last = performance.now();
    if (playing) narration.jump(t, true);
    else narration.pause();
  };
  $<HTMLInputElement>("scrub").oninput = (e) => {
    playing = false;
    seek((Number((e.target as HTMLInputElement).value) / 1000) * timeline.duration);
  };
}

function setStyle(id: string): void {
  style = styleById(id);
  view = createSceneView(timeline, style);
  document.body.classList.toggle("dark", style.id === "blueprint");
  resize();
  renderAt(t);
}

function resize(): void {
  const stage = $("stage");
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  view.resize(w, h);
}

function updateOverlay(s: SceneState): void {
  $("caption").textContent = s.caption?.text ?? "";
  const crane = Object.values(s.cranes)[0];
  const load = Object.values(s.loads)[0];
  $("hud").innerHTML = [
    crane ? `Hook elevation ${crane.hookElevation.toFixed(1)} m` : "",
    crane ? `Slew ${crane.slew.toFixed(0)}°` : "",
    crane ? `Hook load ${crane.hookLoad.toFixed(0)} t` : "",
    load ? `Jacket base ${load.base.y.toFixed(1)} m` : "",
  ]
    .filter(Boolean)
    .join("<br>");
  for (const li of $("steps").children) {
    (li as HTMLElement).classList.toggle("active", (li as HTMLElement).dataset.id === s.step?.id);
  }
  $("clock").textContent = `${s.t.toFixed(1)} / ${timeline.duration.toFixed(1)} s · ${fmtProc(timeline, s.t)}`;
  $<HTMLInputElement>("scrub").value = String(Math.round((s.t / timeline.duration) * 1000));
  $("play").textContent = playing ? "Pause" : "Play";

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const labels = $("labels");
  const anchors = view.anchors();
  labels.replaceChildren(
    ...Object.entries(anchors).map(([id, p]) => {
      const v = p.clone().project(view.camera);
      const el = document.createElement("div");
      el.className = "label";
      el.textContent = timeline.actors[id]?.label ?? id;
      el.style.left = `${((v.x + 1) / 2) * w}px`;
      el.style.top = `${((1 - v.y) / 2) * h}px`;
      return el;
    }),
  );
}

/** Deterministic: the frame depends only on t, the timeline and the style. Used by capture. */
function renderAt(time: number): void {
  t = Math.min(Math.max(time, 0), timeline.duration);
  const s = evaluate(timeline, t);
  view.apply(s);
  renderer.render(view.scene, view.camera);
  updateOverlay(s);
}

function seek(time: number): void {
  renderAt(time);
  narration.jump(t, playing);
}

function frame(now: number): void {
  if (playing) {
    t += (now - last) / 1000;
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

setupStatic();
document.body.classList.toggle("dark", style.id === "blueprint");
window.addEventListener("resize", () => {
  resize();
  renderAt(t);
});
resize();
renderAt(t);
window.methorium = { renderAt, duration: timeline.duration, ready: true };
requestAnimationFrame(frame);
