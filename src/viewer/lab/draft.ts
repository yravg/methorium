/// <reference types="vite/client" />
import "./draft.css";
import { command, examples, isShape, maxBytes, readDxf, verb, writeDxf, type Entry, type Point } from "./draft-model";
import { drawPlan, elevation, fmt, svg, type Cad, type Layers } from "./draft-plan";

function element<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, name = "") {
  const el = document.createElement(tag);
  if (name) el.className = name;
  parent.append(el);
  return el;
}
function button(parent: Element, title: string, click: () => void, hint = title) {
  const el = element(parent,"button");
  el.type = "button"; el.title = hint; el.textContent = title; el.onclick = click;
  return el;
}
const paths = {
  LINE: "M3 12L13 3M2 11h2v2H2zM12 2h2v2h-2z", CIRCLE: "M14 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0M7 8h2",
  OFFSET: "M2 10l8-8M6 14l8-8", MEASURE: "M2 11l9-9 3 3-9 9zM5 8l2 2M8 5l2 2",
  EXTRUDE: "M2 5l6-3 6 3v7l-6 3-6-3zM2 5l6 3 6-3M8 8v7",
};
type Tool = keyof typeof examples;
export function mountDraft(host: HTMLElement, cad: Cad): (() => void) & { update(next: Cad): void; deckLines(): number[] } {
  const history: Entry[] = [];
  const layers: Layers = { Jacket:true, Labels:true, Sketch:true, DXF:true };
  const view = { x:0, z:0, scale:0 };
  let autoFit = true, alive = true, tool: Tool | undefined, first: Point | undefined;
  const root = element(host,"div","lab-draft");
  const tools = element(root,"div","draft-tools");
  const actions = element(tools,"div");
  const buttons = new Map<Tool, HTMLButtonElement>();
  for (const op of Object.keys(examples) as Tool[]) {
    const btn = button(actions, op[0]+op.slice(1).toLowerCase(), () => choose(op), `${op} (${op === "EXTRUDE" ? "EXT" : op[0]}) · ${op} ${examples[op]}`);
    const icon = svg(btn,"svg",{width:16,height:16,viewBox:"0 0 16 16","aria-hidden":"true"});
    svg(icon,"path",{d:paths[op],stroke:"currentColor","stroke-width":1.5,fill:"none"});
    buttons.set(op, btn);
  }
  const files = element(tools,"div");
  const undo = button(files,"Undo",() => run("UNDO"),"Undo last operation (Ctrl/Cmd+Z)");
  const file = element(files,"input");
  file.type = "file"; file.accept = ".dxf"; file.hidden = true;
  const open = button(files,"Import DXF",() => file.click(),"ASCII LINE / CIRCLE · 1 MiB · 2,000 shapes · unitless = m");
  const save = button(files,"Export DXF",download,"Download sketch only · metres · Y north");
  const bar = element(root,"div","draft-bar");
  const switches = new Map<keyof Layers, HTMLInputElement>();
  for (const key of Object.keys(layers) as (keyof Layers)[]) {
    const label = element(bar,"label"), box = element(label,"input");
    box.type = "checkbox"; box.checked = true; label.append(key); switches.set(key,box);
    box.onchange = () => { layers[key] = box.checked; render(); };
  }
  const zooms = element(bar,"div");
  button(zooms,"−",() => zoom(.8),"Zoom out").setAttribute("aria-label","Zoom out");
  button(zooms,"Fit",() => run("FIT"),"Fit visible layers");
  button(zooms,"+",() => zoom(1.25),"Zoom in").setAttribute("aria-label","Zoom in");
  const sheet = svg(root,"svg",{class:"draft-sheet",role:"img","aria-label":"Jacket plan · X east, Z south · metres"});
  const proof = element(root,"div","draft-proof");
  const form = element(root,"form","draft-command");
  const input = element(form,"input");
  input.placeholder = "LINE 0,0 3,4"; input.setAttribute("aria-label","Draft command");
  input.autocomplete = "off"; input.spellcheck = false; input.maxLength = 128;
  const submit = element(form,"button"); submit.textContent = "Run";
  const status = element(root,"div","draft-status"); status.setAttribute("role","status");
  const summary = (s: string, error = false) => {
    status.textContent = s; status.classList.toggle("invalid",error);
  };
  const fail = (e: unknown) => summary(e instanceof Error ? e.message : "Invalid input.",true);
  let preview: SVGGElement | undefined;
  function rubberBand(cursor?: Point) {
    preview?.remove();
    if (!first || !view.scale) return;
    const cx = sheet.clientWidth/2+(first.x-view.x)*view.scale;
    const cy = sheet.clientHeight/2+(first.z-view.z)*view.scale;
    preview = svg(sheet,"g",{ stroke:"#bc501e", "pointer-events":"none" });
    svg(preview,"circle",{cx,cy,r:3,fill:"#bc501e"});
    if (!cursor) return;
    const x = cursor.x + sheet.clientWidth/2, y = cursor.z + sheet.clientHeight/2;
    const r = Math.hypot(x-cx, y-cy);
    svg(preview,"line",{x1:cx,y1:cy,x2:x,y2:y,"stroke-dasharray":"4 2"});
    if (tool === "CIRCLE") svg(preview,"circle",{cx,cy,r});
    svg(preview,"text",{x:Math.max(34,Math.min(x,sheet.clientWidth-34)),y:y>25?y-14:y+17,fill:"#98401c"}).textContent = fmt(r/view.scale)+" m";
  }
  function paint() {
    drawPlan(sheet, cad, history, layers, view);
    rubberBand();
  }
  function render() {
    if (autoFit) view.scale = 0;
    undo.disabled = !history.length;
    save.disabled = !history.some(isShape);
    for (const [key, box] of switches) box.checked = layers[key];
    const latest = history.filter(e => e.kind === "extrude").at(-1);
    proof.replaceChildren(); proof.hidden = !latest || !layers.Sketch;
    if (latest && layers.Sketch) elevation(proof,latest);
    paint();
  }
  function choose(op?: Tool) {
    tool = op; first = undefined;
    for (const [key, btn] of buttons) btn.setAttribute("aria-pressed",String(key === op));
    const pick = op === "LINE" || op === "MEASURE" || op === "CIRCLE";
    sheet.classList.toggle("pick",pick);
    input.value = op ? `${op} ${examples[op]}` : "";
    if (op) {
      input.focus(); input.setSelectionRange(op.length+1,input.value.length);
      summary(pick ? "Pick two points or edit X,Z in metres. Esc cancels." : `${op === "OFFSET" ? "Offset (+ right or out)" : "Height"} in metres · last sketch profile.`);
    }
    rubberBand();
  }
  function push(e: Entry) {
    if (history.length >= 1000) throw Error("History full. Undo an operation first.");
    if (e.kind === "underlay" && history.filter(s => s.kind === "underlay").length >= 10) throw Error("Undo a DXF import first (10 retained).");
    history.push(e);
    if (e.kind === "underlay") { layers.DXF = true; autoFit = true; }
    else layers.Sketch = true;
  }
  function run(text: string) {
    const op = verb(text.trim());
    try {
      if (Object.hasOwn(examples,op)) return choose(op as Tool);
      if (op === "UNDO") {
        const e = history.pop();
        summary(e ? `Undid ${e.kind}.` : "Nothing to undo.");
      } else if (op === "FIT") {
        autoFit = true; summary("Fitted visible layers.");
      } else {
        const e = command(text,history);
        push(e);
        const detail = e.kind === "extrude" ? `height ${fmt(e.height)} m` : e.kind === "circle" ? `R ${fmt(e.radius)} m` : `${fmt(e.length)} m`;
        const [name, distance] = text.trim().split(/[,\s]+/);
        const action = verb(name!);
        summary(`${action === "OFFSET" ? `OFFSET ${distance} m` : action} · ${detail}`);
      }
      choose(); render();
    } catch (e) { fail(e); }
  }
  form.onsubmit = event => { event.preventDefault(); run(input.value); };
  root.onkeydown = event => {
    if (event.target === input) event.stopPropagation();
    if (event.key === "Escape") { choose(); summary("Cancelled."); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !input.value) {
      event.preventDefault(); event.stopPropagation(); run("UNDO");
    }
  };
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = "";
    if (!f) return;
    open.disabled = true;
    try {
      if (f.size > maxBytes) throw Error("ASCII DXF limit: 1 MiB.");
      const text = await f.text();
      if (!alive) return;
      const shapes = readDxf(text);
      push({kind:"underlay",shapes}); render();
      summary(`DXF underlay · ${shapes.length} LINE / CIRCLE · Y north`);
    } catch (e) { fail(e); } finally { open.disabled = false; }
  };
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([writeDxf(history)],{type:"application/dxf"}));
    a.download = "sketch.dxf"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),1000);
    summary(`Sketch DXF · ${history.filter(isShape).length} profiles · metres`);
  }
  function zoom(factor: number, u = 0, v = 0) {
    if (!view.scale) return;
    autoFit = false;
    const next = Math.min(1e5, Math.max(1e-5,view.scale*factor));
    view.x += u*(1/view.scale-1/next); view.z += v*(1/view.scale-1/next);
    view.scale = next; paint();
  }
  const local = (e: MouseEvent) => {
    const r = sheet.getBoundingClientRect();
    return { x:e.clientX-r.left-r.width/2, z:e.clientY-r.top-r.height/2 };
  };
  sheet.onwheel = e => {
    e.preventDefault(); const p = local(e); zoom(e.deltaY < 0 ? 1.15 : 1/1.15,p.x,p.z);
  };
  let drag: Point | undefined;
  sheet.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    const p = local(e);
    if (tool === "LINE" || tool === "CIRCLE" || tool === "MEASURE") {
      const x = +(view.x+p.x/view.scale).toFixed(4), z = +(view.z+p.z/view.scale).toFixed(4);
      if (!first) {
        first = {x,z};
        input.value = `${tool} ${x},${z} `;
        summary(tool === "CIRCLE" ? "Pick radius point or type radius." : "Pick endpoint or type X,Z.");
        rubberBand();
      } else run(`${tool} ${first.x},${first.z} ${tool === "CIRCLE" ? Math.hypot(x-first.x,z-first.z) : `${x},${z}`}`);
    } else { drag = p; sheet.setPointerCapture(e.pointerId); }
  };
  sheet.onpointermove = e => {
    if (first && e.isPrimary) return rubberBand(local(e));
    if (!drag || !sheet.hasPointerCapture(e.pointerId)) return;
    const p = local(e); autoFit = false;
    view.x += (drag.x-p.x)/view.scale; view.z += (drag.z-p.z)/view.scale; drag = p; paint();
  };
  sheet.onpointerleave = () => { if (first) rubberBand(); };
  sheet.onlostpointercapture = () => { drag = undefined; };
  const observer = new ResizeObserver(render); observer.observe(sheet);
  summary("Plan · X east, Z south (m) · Drag to pan"); render();
  return Object.assign(() => { alive = false; observer.disconnect(); root.remove(); }, {
    update(next: Cad) { cad = next; render(); },
    deckLines(){
      const edges:number[]=[];
      const sketch=layers.Sketch?history.filter(isShape):[];
      const dxf=layers.DXF?history.filter(e=>e.kind==='underlay').at(-1)?.shapes??[]:[];
      for(const shape of [...sketch,...dxf]){
        const {x,z}=shape.a;
        if(shape.kind==='line')edges.push(x,0,z,shape.b.x,0,shape.b.z);
        else {
          const point=(i:number)=>[x+shape.radius*Math.cos(i*Math.PI/16),0,z+shape.radius*Math.sin(i*Math.PI/16)];
          for(let i=0;i<32;i++)edges.push(...point(i),...point(i+1));
        }
      }
      return edges;
    },
  });
}
