/// <reference types="vite/client" />
import { draw, type Cad, type Camera, type Sim } from "./modelDrawing";
import { legIndex, offset, ramp, xyz, type P } from "./modelMath";
import "./model.css";

const presets = { Iso: [.61,.42], Front: [0,0], Plan: [0,Math.PI / 2] } as const;
const clamp = (n: number, min: number, max: number) => Math.max(min,Math.min(n,max));
const mm = (v: number) => +(v * 1000).toFixed(2);
let sequence = 0;

function detail(cad: Cad, sim: Sim | undefined, i: number) {
  const { members, recipe: r } = cad;
  const density = `Steel · ${r.density} t/m³`;
  const part = members[i];
  if (!part) {
    const mat = cad.plates?.[i - members.length], side = mat?.side ?? r.mudmat;
    return [`Mudmat ${i - members.length + 1}`, `${side} × ${side} m · ${mm(mat?.thickness ?? r.matThickness)} mm`, density];
  }
  const { id,a,b,diameter,wall } = part;
  const leg = legIndex(a,b,cad.liftPoints);
  const length = Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const load = sim?.byMember ? ` · ${sim.stressMPa[i]!.toFixed(3)} MPa` : sim && leg >= 0 ? ` · LP${leg+1} · ${sim.stressMPa[leg]!.toFixed(2)} MPa` : "";
  return [id,`Ø${mm(diameter)} × ${mm(wall)} mm · ${length.toFixed(2)} m`,density + load];
}

/** Own only the drawing surface. Disposing leaves the host and sibling controls intact. */
export function mountModel(host: HTMLElement, cad: Cad, sim?: Sim, editor?: {
  select(id: string): boolean;
  connect(render: (next: Cad) => void, root: HTMLElement): void;
  position(): void;
}) {
  const prefix = `ml-${++sequence}-`;
  const root = document.createElement("div");
  root.className = "ml-model";
  const peak = Math.max(0,...sim?.stressMPa.map(Math.abs) ?? []);
  const stops = ramp.map(rgb => `rgb(${rgb.join(",")})`).join(",");
  root.innerHTML = `<div class="ml-tools" role="group" aria-label="Model view">
    <div>${Object.keys(presets).map(name => `<button type="button" data-view="${name}">${name}</button>`).join("")}</div>
    <button type="button" data-view="Explode" title="Separate components">Explode</button>
    <div><button type="button" data-view="out" aria-label="Zoom out">−</button>
      <button type="button" data-view="Fit" title="Fit geometry to view">Fit</button>
      <button type="button" data-view="in" aria-label="Zoom in">+</button></div></div>
    <svg tabindex="0" role="group" aria-label="Jacket model. Drag or use arrow keys to orbit. Scroll or pinch to zoom. Use brackets to inspect components and Escape to clear."></svg>
    ${sim ? `<div class="ml-key">${sim.byMember?"|Axial|":"Leg stress"} · MPa <span>0</span><i style="background:linear-gradient(to right,${stops})"></i><span>${peak.toFixed(2)} peak</span></div>` : ""}
    <div class="ml-info"><strong></strong><span></span><span></span></div>`;
  host.append(root);
  const picker = document.createElement("select");
  picker.id = "cad-part";
  picker.setAttribute("aria-label", "Inspect component");
  picker.add(new Option("Select part", "-1"));
  cad.members.forEach((member, i) => picker.add(new Option(member.id, String(i))));
  for (let i = 0; i < 4; i++) picker.add(new Option(`Mudmat ${i+1}`, String(cad.members.length+i)));
  root.querySelector(".ml-tools")!.prepend(picker);
  const svg = root.querySelector("svg")!;
  const info = root.querySelector<HTMLElement>(".ml-info")!;
  const buttons = root.querySelectorAll("button");
  const view: Camera = { yaw: presets.Iso[0], pitch: presets.Iso[1], zoom: 1, dx: 0, dy: 0, exploded: false };
  let selected = -1, hover = -1, raf = 0;

  editor?.connect(next => { cad = next; schedule(); }, root);
  let last = -1;
  picker.onchange = () => {
    selected = Number(picker.value);
    hover = -1;
    inspect();
  };
  function inspect() {
    if (last !== selected) {
      const id = selected < 0 ? "" : cad.members[selected]?.id ?? `plate-${selected - cad.members.length + 1}`;
      if (editor && !editor.select(id)) selected = last;
      last = selected;
    }
    picker.value = String(selected);
    const active = hover < 0 ? selected : hover;
    for (const g of svg.querySelectorAll<SVGGElement>("[data-part]")) {
      const i = Number(g.dataset.part);
      g.classList.toggle("ml-pin",i === selected);
      g.classList.toggle("ml-over",i === hover);
    }
    const { x,y,z } = cad.cog;
    const values = active < 0 ? [view.exploded ? "Exploded" : `${Math.round(view.zoom * 100)}%`,
      `CoG (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) m`, "Drag to orbit · Select a part"] : detail(cad,sim,active);
    info.classList.toggle("ml-idle",active < 0);
    values.forEach((text,i) => { info.children[i]!.textContent = text; });
  }
  function paint() {
    raf = 0;
    if (svg.clientWidth < 240 || svg.clientHeight < 120) return;
    svg.innerHTML = draw(cad,sim,view,svg.clientWidth,svg.clientHeight,prefix);
    for (const btn of buttons) {
      const name = btn.dataset.view!;
      if (name in presets) {
        const [yaw,pitch] = presets[name as keyof typeof presets];
        btn.setAttribute("aria-pressed",String(view.yaw === yaw && view.pitch === pitch));
      }
      if (name === "Explode") btn.setAttribute("aria-pressed",String(view.exploded));
    }
    inspect();
    editor?.position();
  }
  function schedule() {
    hover = -1;
    if (!raf) raf = requestAnimationFrame(paint);
  }
  function fit() {
    view.zoom = 1;
    view.dx = view.dy = 0;
    schedule();
  }
  function zoom(factor: number, point = xyz(0,0,0)) {
    const next = clamp(view.zoom * factor,.45,6);
    const ratio = next / view.zoom;
    view.dx = point.x + (view.dx - point.x) * ratio;
    view.dy = point.y + (view.dy - point.y) * ratio;
    view.zoom = next;
    schedule();
  }
  function orbit(dx: number,dy: number) {
    view.yaw -= dx * .009;
    view.pitch = clamp(view.pitch + dy * .009,0,Math.PI/2);
    schedule();
  }
  for (const button of buttons) button.onclick = () => {
    const name = button.dataset.view!;
    if (name === "in" || name === "out") return zoom(name === "in" ? 1.25 : .8);
    if (name === "Explode") view.exploded = !view.exploded;
    if (name in presets) [view.yaw,view.pitch] = presets[name as keyof typeof presets];
    fit();
  };
  const hit = (e: PointerEvent) => Number((e.target as Element).closest<SVGGElement>("[data-part]")?.dataset.part ?? -1);
  const point = (e: PointerEvent | WheelEvent) => {
    const box = svg.getBoundingClientRect();
    return xyz(e.clientX - box.left - box.width / 2,e.clientY - box.top - box.height / 2,0);
  };
  const fingers = new Map<number,P>();
  const gap = () => {
    const [a,b] = fingers.values();
    return Math.max(1, Math.hypot(a!.x-b!.x,a!.y-b!.y));
  };
  let start = xyz(0,0,0), candidate = -1, drag = false;
  svg.onpointerdown = e => {
    if (e.button !== 0) return;
    candidate = hit(e);
    svg.setPointerCapture(e.pointerId);
    start = point(e);
    fingers.set(e.pointerId,start);
    drag = fingers.size > 1;
  };
  svg.onpointermove = e => {
    const prev = fingers.get(e.pointerId);
    if (!prev) {
      const part = hit(e);
      if (part !== hover && !fingers.size) { hover = part; inspect(); }
      return;
    }
    const p = point(e);
    if (!drag && Math.hypot(p.x-start.x,p.y-start.y) < 4) return;
    drag = true;
    const before = fingers.size === 2 ? gap() : 0;
    fingers.set(e.pointerId,p);
    if (before) {
      const [a,b] = fingers.values();
      zoom(gap()/before,offset(xyz(0,0,0),offset(a!,b!),.5));
    } else if (fingers.size === 1) orbit(p.x-prev.x,p.y-prev.y);
  };
  svg.onpointerleave = () => { hover = -1; inspect(); };
  svg.onpointerup = e => {
    if (!fingers.delete(e.pointerId) || drag) return;
    selected = candidate === selected ? -1 : candidate;
    hover = -1;
    inspect();
  };
  svg.onpointercancel = svg.onlostpointercapture = e => { fingers.delete(e.pointerId); };
  svg.onwheel = e => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? .04 : .002),-.5,.5)),point(e));
  };
  svg.onkeydown = e => {
    const count = cad.members.length + 4;
    switch (e.key) {
      case "ArrowLeft": orbit(-12,0); break;
      case "ArrowRight": orbit(12,0); break;
      case "ArrowUp": orbit(0,12); break;
      case "ArrowDown": orbit(0,-12); break;
      case "+": case "=": zoom(1.25); break;
      case "-": zoom(.8); break;
      case "0": fit(); break;
      case "Escape": selected = -1; break;
      case "[": selected = (Math.max(selected,0) + count - 1) % count; break;
      case "]": selected = (selected+1) % count; break;
      default: return;
    }
    e.preventDefault();
    hover = -1;
    inspect();
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(svg);
  paint();
  return {
    updateScreening(next: Sim) {
      sim = next;
      root.querySelector(".ml-key span:last-child")!.textContent =
        Math.max(...next.stressMPa.map(Math.abs)).toFixed(2) + " peak";
      schedule();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(raf);
      root.remove();
    },
  };
}
