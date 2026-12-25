/// <reference types="vite/client" />
import { Box3, DirectionalLight, Group, HemisphereLight, Line, Mesh, PerspectiveCamera, Points, Scene, SkinnedMesh, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ExchangeError, maxMiB, readExchange, type inspectStep } from "./exchangeFiles";
import "./exchange.css";

function stepDetails(host: HTMLElement, { schema, counts, labels }: ReturnType<typeof inspectStep>) {
  host.innerHTML = `<p>STEP metadata only. No geometry is rendered.</p><strong>File schema</strong>
    <code></code><div class="ex-columns"><div><strong>Geometry records</strong><dl></dl></div>
    <div><strong>PRODUCT labels</strong><ol></ol></div></div>`;
  host.querySelector("code")!.textContent = schema;
  const list = host.querySelector("ol")!;
  for (const label of labels) list.appendChild(document.createElement("li")).textContent = label;
  if (!labels.length) list.textContent = "No labels found";
  if ((counts.PRODUCT ?? 0) > labels.length) list.after(`Showing ${labels.length} labels of ${counts.PRODUCT} records`);
  const table = host.querySelector("dl")!;
  for (const key of ["PRODUCT", "MANIFOLD_SOLID_BREP", "CLOSED_SHELL", "ADVANCED_FACE", "EDGE_CURVE", "VERTEX_POINT", "CARTESIAN_POINT"]) {
    table.appendChild(document.createElement("dt")).textContent = key;
    table.appendChild(document.createElement("dd")).textContent = (counts[key] ?? 0).toLocaleString();
  }
}

function dispose(model: Group) {
  model.traverse(object => {
    if (object instanceof SkinnedMesh) object.skeleton?.dispose();
    if (object instanceof Mesh || object instanceof Line || object instanceof Points) {
      object.geometry.dispose();
      [object.material].flat().forEach(material => material.dispose());
    }
  });
}

function orbit(host: HTMLElement, model: Group, fail: (error: unknown) => void) {
  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  const radius = size.length() / 2;
  if (!Number.isFinite(radius) || !radius) throw new ExchangeError("No visible geometry found in the GLB scene.");
  host.innerHTML = `<div class="ex-stage"></div><div class="ex-tools"><span>Drag to orbit · Scroll or pinch to zoom</span>
    <button type="button">Reset view</button></div><code></code>`;
  host.querySelector("code")!.textContent = `GLB bounds (X × Y × Z)   ${size.toArray().map(v => v.toFixed(3)).join(" × ")} m`;
  const stage = host.querySelector<HTMLElement>(".ex-stage")!;
  const scene = new Scene();
  model.position.sub(bounds.getCenter(new Vector3()));
  const light = new DirectionalLight(0xfffcf4, 2.3);
  light.position.set(5, 9, 4);
  scene.add(model, light, new HemisphereLight(0xffffff, 0xcbdeeb, 2));
  const camera = new PerspectiveCamera(38, 1, radius / 1000, radius * 100);
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true }); }
  catch { throw new ExchangeError("GLB preview requires WebGL 2. Check browser graphics support and try again."); }
  const canvas = stage.appendChild(renderer.domElement);
  canvas.setAttribute("aria-label", "GLB orbit preview");
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = radius * 0.05;
  controls.maxDistance = radius * 30;
  let active = true;
  function draw() {
    if (!active) return;
    try { renderer.render(scene, camera); } catch (error) { fail(error); }
  }
  function fit() {
    camera.position.set(1, 0.55, 1.3).setLength(3.4 * radius / Math.min(1, camera.aspect));
    controls.target.set(0, 0, 0);
    controls.update();
  }
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!active || !w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    fit();
    draw();
  });
  observer.observe(stage);
  host.querySelector("button")!.onclick = fit;
  controls.addEventListener("change", draw);
  canvas.addEventListener("webglcontextlost", fail);
  return () => {
    active = false;
    observer.disconnect();
    controls.dispose();
    canvas.removeEventListener("webglcontextlost", fail);
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

export function openExchange(file?: File): void {
  document.querySelector<HTMLDialogElement>("dialog.lab-exchange[open]")?.close();
  const dialog = document.createElement("dialog");
  dialog.className = "lab-exchange";
  dialog.setAttribute("aria-label", "Exchange inspector");
  dialog.innerHTML = `<div class="ex-head"><div><small>LOCAL FILES / READ ONLY</small><h3>Exchange inspector</h3></div>
    <button type="button" aria-label="Close inspector">Close</button></div>
    <div class="ex-picker"><button type="button" autofocus>Choose file</button>
    <input type="file" accept=".step,.stp,.glb" aria-label="Choose STEP or GLB" hidden>
    <span role="status">No file selected</span></div>
    <div class="ex-view"><div class="ex-columns"><div><strong>STEP · Metadata</strong>
    <p>Read the schema, product labels and geometry counts from a .step or .stp file. No 3D preview.</p></div>
    <div><strong>GLB · 3D preview</strong><p>Orbit an embedded model. External files, URIs and images are blocked.</p></div></div></div>
    <div class="ex-foot">Up to ${maxMiB} MiB · Files stay on this device. Inspection does not change the model or load a Procedure.</div>`;
  const input = dialog.querySelector("input")!;
  const status = dialog.querySelector<HTMLElement>("[role=status]")!;
  const host = dialog.querySelector<HTMLElement>(".ex-view")!;
  let release: (() => void) | undefined;
  let request = 0;
  function clear() {
    release?.();
    release = undefined;
    host.replaceChildren();
  }
  async function inspect(selected: File) {
    const id = ++request;
    clear();
    status.textContent = `Reading ${selected.name}…`;
    function fail(error: unknown) {
      if (id !== request || !dialog.open) return;
      clear();
      status.textContent = selected.name;
      const alert = host.appendChild(document.createElement("div"));
      alert.setAttribute("role", "alert");
      alert.textContent = error instanceof ExchangeError ? error.message : "Preview unavailable. Check file access and WebGL support, then try again.";
    }
    try {
      const result = await readExchange(selected);
      if (!dialog.open || id !== request) {
        if (result instanceof Group) dispose(result);
        return;
      }
      status.textContent = selected.name;
      if (result instanceof Group) {
        let stop: (() => void) | undefined;
        release = () => { stop?.(); dispose(result); };
        stop = orbit(host, result, fail);
      } else stepDetails(host, result);
    } catch (error) { fail(error); }
  }
  dialog.querySelector<HTMLButtonElement>(".ex-head button")!.onclick = () => dialog.close();
  dialog.querySelector<HTMLButtonElement>(".ex-picker button")!.onclick = () => input.click();
  input.onchange = () => {
    const selected = input.files?.[0];
    input.value = "";
    if (selected) void inspect(selected);
  };
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => { clear(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  if (file) void inspect(file);
}
