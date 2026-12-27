import { buildCad, type Cad, type Recipe } from "../../../packages/cad-core";
import type { Cad as Drawing } from "./modelDrawing";
import { partMesh, type Mesh } from "./partMesh";
import "./partEditor.css";

import { loadLift, type Edits } from "./lift";
import type { Design } from "./design";
type Variant = { format: "methorium-parts-1"; recipe: Recipe; edits: Edits };
type Result = {
  revision: number;
  cad: Cad & Drawing & { volumes: Record<string, number> };
  mesh: Mesh;
  step: Uint8Array<ArrayBuffer>;
};
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => get<HTMLButtonElement>("part-" + id);
function download(name: string, data: BlobPart) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function kernel() {
  const embedded = document.getElementById("part-kernel");
  if (!embedded) return new Worker(new URL("part-tools/worker.mjs", document.baseURI));
  const data = Uint8Array.from(atob(embedded.textContent!), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([data], { type: "text/javascript" }));
  try { return new Worker(url); }
  finally { URL.revokeObjectURL(url); }
}

export function partEditor(lab: HTMLElement, current: () => Design, begin: () => boolean, restore: () => void,
  screen: (edits:Edits) => Design, publish: (next:Design) => void, compare: () => void) {
  const base = () => current().cad.edits?.frame ? current().cad : buildCad(current().cad.recipe);
  let checked: Design | undefined;
  const panel = document.createElement("section");
  panel.id = "part-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "CAD variant");
  panel.innerHTML = `
    <div class="part-line"><small>LINKED JACKET</small><button id="part-base">Done</button></div>
    <h3 id="part-title"></h3>
    <canvas width="600" height="238" aria-label="Selected solid from Pali Ijo. Drag to orbit."></canvas>
    <div id="part-status" role="status"></div>
    <div class="part-fields">
      <label><span></span><input id="part-a" type="number" min="0.001" step="any" required>mm</label>
      <input type="range" id="part-size" aria-label="Resize selected part" min="1" step="1">
      <label><span></span><input id="part-b" type="number" min="0.001" step="any" required>mm</label>
    </div>
    <div id="part-values"></div>
    <div class="part-line"><button id="part-cancel">Cancel</button><button id="part-apply">Apply to part</button></div>
    <div class="part-line"><button id="part-undo">Undo</button><button id="part-redo">Redo</button><button id="part-step">Part STEP</button></div>
    <div class="part-line"><button id="part-save">Save variant</button><button id="part-open">Open variant</button></div>
    <input type="file" id="part-file" accept=".json" hidden>
    <div class="part-line"><button id="part-compare">Compare jackets</button></div>
    <p id="part-note"></p>`;
  lab.append(panel);
  const a = get<HTMLInputElement>("part-a"), b = get<HTMLInputElement>("part-b");
  const slider = get<HTMLInputElement>("part-size"), file = get<HTMLInputElement>("part-file");
  const state = get("part-status"), values = get("part-values"), metrics = get("lab-metrics");
  const handle = document.createElement("button");
  handle.type = "button";
  handle.id = "part-handle";
  handle.title = "Drag horizontally or use the arrow keys to resize";
  function caption() {
    handle.textContent = "↔ " + (id.startsWith("brace-") ? "Ø " : "") + (a.value || "…") + " mm";
  }
  const display = partMesh(panel.querySelector("canvas")!);
  const locked = ["stage-cad","stage-sim","stage-procedure","lab-3d","lab-2d","lab-focus",
    "cad-geometry","lab-undo","lab-redo","lab-files","part-edit"].map(id => get<HTMLButtonElement>(id));
  let previous: boolean[] = [];
  let render: (next: Drawing) => void;
  let id = "", key = "", revision = 0, dirty = false, pending = false;
  let timer = 0, timeout = 0, worker: Worker | undefined;
  let history: Edits[] = [{}], index = 0;
  let approved: Result | undefined, candidate: Result | undefined;
  const edits = () => history[index]!;
  const variant = (changes: Edits): Variant => ({ format:"methorium-parts-1", recipe:base().recipe, edits:changes });
  const valid = (name: string) => name.startsWith("brace-") || name.startsWith("plate-");
  const active = () => !panel.hidden;
  function controls() {
    const blocked = pending || dirty;
    button("undo").disabled = blocked || index === 0;
    button("redo").disabled = blocked || index === history.length - 1;
    button("save").disabled = blocked || !approved;
    button("open").disabled = blocked;
    button("step").disabled = blocked || !candidate;
    button("apply").disabled = !dirty || pending || !candidate;
    button("cancel").disabled = !dirty;
    button("compare").disabled = blocked || !current().cad.edits;
    for (const name of ["stage-sim","stage-procedure"]) get<HTMLButtonElement>(name).disabled = blocked;
    const n = Object.keys(edits()).length;
    get("part-note").textContent = `${n} edited · Applied edits update Simulation and Procedure. Save variant to keep a file.`;
  }
  function stop() {
    revision++;
    clearTimeout(timer);
    clearTimeout(timeout);
    pending = false;
  }
  function status(kind: string, text: string) {
    state.dataset.state = kind;
    state.textContent = text;
  }
  function show(cad: Result["cad"]) {
    render(cad);
    const numbers = [cad.mass.toFixed(3)+" t",cad.volume.toFixed(3)+" m³",cad.cog.y.toFixed(3)+" m"];
    metrics.querySelectorAll("strong").forEach((el,i) => { if (numbers[i]) el.textContent = numbers[i]!; });
  }
  function fail(message: string) {
    stop();
    candidate = undefined;
    if (approved) show(approved.cad);
    else { render(current().cad); restore(); }
    display(undefined, base(), id);
    values.textContent = "";
    status("error", message);
    controls();
  }
  function inputs(changes: Edits) {
    const cad = base(), m = cad.members.find(t => t.id === id);
    const edit = changes[id];
    const dims = edit && !("edges" in edit) ? edit : (m || { side: cad.recipe.mudmat, thickness: cad.recipe.matThickness });
    get("part-title").textContent = m ? id : "Mudmat " + id.slice(6);
    a.previousElementSibling!.textContent = m ? "Outer diameter" : "Side length";
    b.previousElementSibling!.textContent = m ? "Wall" : "Thickness";
    const [size, thickness] = "wall" in dims ? [dims.diameter,dims.wall] : [dims.side,dims.thickness];
    a.value = String(+(size*1000).toPrecision(12));
    b.value = String(+(thickness*1000).toPrecision(12));
    slider.min = String(Math.max(1,Math.floor(size*500)));
    slider.max = String(Math.ceil(size*1500));
    slider.value = a.value;
    caption();
  }
  function push(changes: Edits) {
    history.splice(index+1);
    history.push(changes);
    if (history.length > 51) history.shift();
    index = history.length - 1;
  }
  function request(changes: Edits, mode: "inspect" | "preview" | "open" | number) {
    stop();
    const token = revision;
    pending = true;
    candidate = undefined;
    status("busy","Building solid…");
    controls();
    timer = window.setTimeout(async () => {
      try {
        await loadLift();
        if (token !== revision || !active()) return;
        worker ??= kernel();
        worker.onerror = () => {
          worker?.terminate();
          worker = undefined;
          fail("Part tools unavailable. Run npm run cad:prepare and rebuild, or use the offline demo.");
        };
        worker.onmessage = ({ data }: MessageEvent<Result & {error?:string}>) => {
          if (token !== revision || data.revision !== token || !active()) return;
          if (data.error) return fail(data.error);
          clearTimeout(timeout);
          pending = false;
          try {
            checked = screen(changes);
            if (mode === "open" || typeof mode === "number") publish(checked);
          } catch (e) { return fail(String(e)); }
          if (mode === "open") push(changes);
          if (typeof mode === "number") index = mode;
          if (mode !== "preview") {
            inputs(changes);
            approved = data;
          }
          candidate = data;
          show(data.cad);
          display(data.mesh, data.cad, id);
          const delta = data.cad.mass - (changes.frame ? current().cad.mass : base().mass);
          const {x,y,z} = data.cad.cog;
          values.textContent = `Part  ${data.cad.volumes[id]!.toFixed(4)} m³\nJacket  ${data.cad.mass.toFixed(3)} t  (${delta >= 0 ? "+" : ""}${delta.toFixed(3)} t)\nCoG  ${[x,y,z].map(n=>n.toFixed(3)).join(" / ")} m`;
          const sim = checked.sim;
          values.textContent += "\nHook  " + sim.hookLoad.toFixed(2) + " t · Tilt " + (sim.tiltDeg ?? 0).toFixed(3) +
            "°\nPeak sling  " + Math.max(...sim.tensions).toFixed(2) + " t";
          status("ready",dirty ? "Preview · Apply to update the lift" : "Pali Ijo solid · Rust screening");
          controls();
        };
        worker.postMessage({ revision:token, variant:variant(changes), id, verify:mode==="open" });
        timeout = window.setTimeout(() => {
          worker?.terminate();
          worker = undefined;
          fail("Part calculation timed out. Retry the edit.");
        }, 15000);
      } catch (e) { if (token === revision) fail(String(e)); }
    },mode==="preview" ? 110 : 0);
  }
  function draft(): Edits {
    const size = a.valueAsNumber/1000, thickness = b.valueAsNumber/1000;
    const change = id.startsWith("plate-") ? {side:size, thickness} : {diameter:size, wall:thickness};
    return { ...edits(), [id]: change };
  }
  function preview() {
    dirty = true;
    slider.value = a.value;
    caption();
    if (!a.validity.valid || !b.validity.valid) return fail("Enter two positive dimensions in mm.");
    request(draft(),"preview");
  }
  let startX = 0, startSize = 0;
  handle.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    startX = e.clientX;
    startSize = a.valueAsNumber || slider.valueAsNumber;
    handle.setPointerCapture(e.pointerId);
  };
  function resize(size: number) {
    a.value = String(Math.max(1, Math.round(size)));
    preview();
  }
  handle.onpointermove = e => {
    if (handle.hasPointerCapture(e.pointerId))
      resize(startSize + (e.clientX-startX) * (id.startsWith("brace-") ? 2 : 20));
  };
  handle.onkeydown = e => {
    if (e.key === "Escape") button("cancel").click();
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    resize((a.valueAsNumber || slider.valueAsNumber) + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 1));
  };
  a.oninput = b.oninput = preview;
  slider.oninput = () => { a.value = slider.value; preview(); };
  button("apply").onclick = () => {
    if (!dirty || !candidate || pending) return;
    if (!checked) return;
    try { publish(checked); } catch(e) { return fail(String(e)); }
    push(draft());
    dirty = false;
    approved = candidate;
    status("ready","Applied · " + id);
    controls();
  };
  button("cancel").onclick = () => {
    dirty = false;
    inputs(edits());
    request(edits(),"inspect");
  };
  button("undo").onclick = () => request(history[index-1]!,index-1);
  button("redo").onclick = () => request(history[index+1]!,index+1);
  button("save").onclick = () => download("jacket.parts.json",JSON.stringify(variant(edits()),null,2));
  button("step").onclick = () => { if (candidate) download(id+".step",candidate.step); };
  button("open").onclick = () => file.click();
  file.onchange = async () => {
    const item = file.files?.[0], token = revision;
    file.value = "";
    if (!item) return;
    try {
      if (item.size > 65536) throw Error("Variant exceeds 64 KiB.");
      const record = JSON.parse(await item.text());
      if (token !== revision || !active()) return;
      if (record?.format !== "methorium-parts-1" || JSON.stringify(record.recipe) !== key ||
          !record.edits || Array.isArray(record.edits) || typeof record.edits !== "object")
        throw Error("Open a variant saved for this base jacket.");
      if (JSON.stringify(record.edits.frame) !== JSON.stringify(current().cad.edits?.frame))
        throw Error("Different frame. Use Files to open the complete review.");
      request(record.edits,"open");
    } catch (e) { if (token === revision) fail(String(e)); }
  };
  button("edit").onclick = () => {
    if (!valid(id) || !begin()) return;
    const next = JSON.stringify(base().recipe);
    const saved = current().cad.edits ?? {};
    if (next !== key || JSON.stringify(saved) !== JSON.stringify(edits())) {
      key = next;
      history = saved.frame ? [saved] : Object.keys(saved).length ? [{},saved] : [{}];
      index = history.length-1;
    }
    previous = locked.map(el => el.disabled);
    locked.forEach(el => el.disabled = true);
    panel.hidden = false;
    lab.classList.add("part-active");
    dirty = false;
    inputs(edits());
    request(edits(),"inspect");
    a.focus({preventScroll:true});
  };
  function leave() {
    if (dirty) { status("error","Apply or cancel your edit first."); return; }
    stop();
    worker?.terminate();
    worker = undefined;
    approved = candidate = undefined;
    panel.hidden = true;
    lab.classList.remove("part-active");
    locked.forEach((el,i) => el.disabled = previous[i]!);
    render(current().cad);
    restore();
    button("edit").focus();
  }
  button("compare").onclick = compare;
  button("base").onclick = leave;
  panel.onkeydown = e => {
    if (e.key === "Escape") dirty ? button("cancel").click() : leave();
    if (e.key === "Enter" && (e.target === a || e.target === b)) button("apply").click();
  };
  return {
    finish() {
      if (active() && !dirty && !pending) leave();
      return !active();
    },
    get active() {return active();},
    connect(draw: typeof render, root: HTMLElement) {
      root.append(handle);
      render = draw;
      id = "";
      button("edit").disabled = true;
    },
    position() {
      if (!active()) return;
      const root = handle.parentElement!;
      const pin = root.querySelector(".ml-pin");
      if (!pin) return;
      const host = root.getBoundingClientRect(), box = pin.getBoundingClientRect();
      const area = root.querySelector("svg")!.getBoundingClientRect();
      const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
      handle.style.left = Math.max(70,Math.min(host.width-70,x-host.left)) + "px";
      handle.style.top = Math.max(area.top+19,Math.min(area.bottom-19,y-32)) - host.top + "px";
    },
    select(name: string) {
      if (active()) {
        if (dirty || !valid(name)) {
          status("warning",dirty ? "Apply or cancel before changing part." : "Choose a brace or mudmat.");
          return false;
        }
        id = name;
        inputs(edits());
        request(edits(),"inspect");
      } else {
        id = name;
        button("edit").disabled = !valid(id);
      }
      return true;
    },
  };
}
