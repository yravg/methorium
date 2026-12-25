import { type Entry, type Extrusion, type Point, type Shape } from "./draft-model";

type P = Point & { y: number };
export type Cad = {
  recipe: { baseBay: [number, number]; legDiameter: number; mudmat: number; height: number };
  liftPoints: P[]; cog: P; members: { a: P; b: P; diameter: number }[];
};
export type Layers = { Jacket: boolean; Labels: boolean; Sketch: boolean; DXF: boolean };
export type View = { x: number; z: number; scale: number };
export const fmt = (v: number) => v && Math.abs(v) < 0.005 ? v.toExponential(2) : v.toFixed(2);
export function svg<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, number | string> = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent.append(el);
  return el;
}

export function drawPlan(sheet: SVGSVGElement, cad: Cad, history: Entry[], layers: Layers, view: View) {
  const w = sheet.clientWidth, h = sheet.clientHeight;
  if (!w || !h) return;
  const { baseBay: [bx, bz], legDiameter, mudmat, height } = cad.recipe;
  const underlay = history.filter(e => e.kind === "underlay").at(-1);
  const items = history.filter(e => e.kind !== "underlay" && e.kind !== "extrude");
  const dx = bx + mudmat, dz = bz + mudmat;
  if (!view.scale) {
    const points: Point[] = [];
    if (layers.Jacket) points.push({ x: -dx/2, z: -dz/2 }, { x: dx/2, z: dz/2 });
    for (const s of [...(layers.Sketch ? items : []), ...(layers.DXF ? underlay?.shapes ?? [] : [])]) {
      const { x, z } = s.a;
      if (s.kind === "circle") points.push({ x: x-s.radius, z: z-s.radius }, { x: x+s.radius, z: z+s.radius });
      else points.push(s.a, s.b);
    }
    if (!points.length) points.push({ x: -dx/2, z: -dz/2 }, { x: dx/2, z: dz/2 });
    const xs = points.map(p => p.x), zs = points.map(p => p.z);
    const x = Math.min(...xs), z = Math.min(...zs), X = Math.max(...xs), Z = Math.max(...zs);
    view.x = (x+X)/2; view.z = (z+Z)/2;
    view.scale = Math.min(Math.max(w-70, 40)/Math.max(X-x, .1), Math.max(h-66, 40)/Math.max(Z-z, .1));
  }
  sheet.replaceChildren();
  const k = view.scale;
  const x = (v: number) => w/2 + (v-view.x)*k, y = (v: number) => h/2 + (v-view.z)*k;
  const step = 10 ** Math.floor(Math.log10(36/k));
  const grid = step*k * (step*k < 9 ? 5 : step*k < 18 ? 2 : 1);
  sheet.style.backgroundSize = `${grid}px ${grid}px`;
  sheet.style.backgroundPosition = `${x(0)%grid-grid/2}px ${y(0)%grid-grid/2}px`;
  const label = (u: number, v: number, text: string, color = "#425d68", angle = 0) => {
    svg(sheet, "text", { transform: `translate(${u} ${v}) rotate(${angle})`, fill: color }).textContent = text;
  };
  const line = (group: Element, a: Point, b: Point) => svg(group, "line", { x1:x(a.x), y1:y(a.z), x2:x(b.x), y2:y(b.z) });
  const shape = (s: Shape, stroke: string, width: number) => {
    const node = s.kind === "line" ? line(sheet, s.a, s.b) : svg(sheet, "circle", { cx:x(s.a.x), cy:y(s.a.z), r:s.radius*k });
    node.setAttribute("stroke", stroke); node.setAttribute("stroke-width", String(width));
  };
  if (layers.DXF) underlay?.shapes.forEach(s => shape(s, "#9872bc", 1.5));
  if (layers.Jacket) {
    const base = svg(sheet, "g", { stroke: "#94acb3", fill: "#e3edf0", "fill-opacity": .76 });
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const u = x(i*bx/2), v = y(j*bz/2), r = mudmat*k/2;
      svg(base, "rect", { x:u-r, y:v-r, width:r*2, height:r*2 });
      svg(base, "path", { d:`M${u-r} ${v-r}l${2*r} ${2*r}m0 ${-2*r}l${-2*r} ${2*r}` });
      svg(base, "circle", { cx:u, cy:v, r:legDiameter*k/2, fill:"#fff" });
    }
    const frame = svg(sheet, "g", { stroke:"#8ca3ac", "stroke-width":1.1 });
    const deck = svg(sheet, "g", { stroke:"#254955", "stroke-linecap":"round" });
    for (const {a,b,diameter} of cad.members) {
      if (a.y === height && b.y === height || diameter === legDiameter) line(deck,a,b).setAttribute("stroke-width", String(Math.max(1.6, diameter*k*.66)));
      else line(frame,a,b);
    }
    const detail = Math.min(bx,bz)*k > 186;
    cad.liftPoints.forEach((p,i) => {
      const cx = x(p.x), cy = y(p.z), r = Math.max(3, legDiameter*k/2);
      svg(sheet,"circle",{cx,cy,r,stroke:"#007565","stroke-width":2,fill:"#fff"});
      svg(sheet,"circle",{cx,cy,r:r*.44,fill:"#007565"});
      if (layers.Labels && detail) label(cx-Math.sign(p.x)*(r+14),cy-Math.sign(p.z)*(r+8),`LP${i+1}`,"#007565");
    });
    if (layers.Labels && bx*k > 55) {
      const u=x(-bx/2), v=y(-bz/2), top=y(-dz/2)-15, left=x(-dx/2)-15;
      svg(sheet,"path",{stroke:"#627c87",d:`M${u} ${top}h${bx*k}m0 -5v10M${u} ${top-5}v10 M${left} ${v}v${bz*k}m-5 0h10M${left-5} ${v}h10`});
      label(x(0),top,`${fmt(bx)} m`); label(left,y(0),`${fmt(bz)} m`,"#425d68",-90);
      const cx=x(cad.cog.x), cy=y(cad.cog.z);
      svg(sheet,"circle",{cx,cy,r:5,stroke:"#344e59",fill:"white"});
      svg(sheet,"path",{d:`M${cx-9} ${cy}h18m-9 -9v18`,stroke:"#344e59"});
      if (detail) label(cx,cy+16,"CoG");
    }
  }
  if (layers.Sketch) for (const s of items) {
    if (s.kind !== "measure") shape(s,"#bc501e",2.4);
    else {
      const dim = svg(sheet,"g",{stroke:"#225ab5","stroke-width":1.6});
      line(dim,s.a,s.b).setAttribute("stroke-dasharray","5 3");
      for (const p of [s.a,s.b]) svg(dim,"circle",{cx:x(p.x),cy:y(p.z),r:3,fill:"white"});
      label(x((s.a.x+s.b.x)/2),y((s.a.z+s.b.z)/2)-9,`${fmt(s.length)} m`,"#225ab5");
    }
  }
  svg(sheet,"path",{d:`M${w-23} 13l5 14-5-4-5 4Z`,fill:"#34535c"});
  label(w-23,37,"N");
  const length = grid/k * 3;
  svg(sheet,"path",{d:`M12 ${h-12}v-4m0 4h${3*grid}v-4`,stroke:"#34535c"});
  label(12+1.5*grid,h-24,`${Number(length.toPrecision(3))} m`);
}

// Oblique projection of the swept line or circular profile, at a uniform fit scale.
export function elevation(parent: HTMLElement, e: Extrusion) {
  const p = e.profile, width = p.kind === "circle" ? p.radius*2 : p.length;
  const scale = Math.min(74/width, 40/(e.height + width*.28));
  const w = width*scale, h = e.height*scale, r = w/2, rise = w*.14, y = 22-h/2;
  const drawing = svg(parent, "svg", { viewBox:"0 0 82 44", width:82, height:44, role:"img", "aria-label":"Extrusion projection", stroke:"#007565", fill:"#b5ded7" });
  if (p.kind === "circle") {
    svg(drawing,"path",{d:`M${41-r} ${y}v${h}a${r} ${rise} 0 0 0 ${w} 0v${-h}Z`});
    svg(drawing,"ellipse",{cx:41,cy:y,rx:r,ry:rise,fill:"#e3f6f0"});
    svg(drawing,"path",{d:`M${41-r} ${y+h}a${r} ${rise} 0 0 1 ${w} 0`,fill:"none","stroke-dasharray":"2 2"});
  } else {
    svg(drawing,"path",{d:`M${41-r} ${y+rise}l${w} ${-2*rise}v${h}l${-w} ${2*rise}Z`});
  }
  const title = e.volume ? `Cylinder · ${fmt(e.volume)} m³` : `Sheet · ${fmt(e.area!)} m²`;
  parent.append(`${title}\n${p.kind === "circle" ? "Ø" : "L"}${fmt(width)} × H${fmt(e.height)} m`);
}
