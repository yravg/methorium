import type { Metres, Tonnes } from "../../core/units";
import { basis, frame, legIndex, offset, slingDirection, stressColor, xyz, type P } from "./modelMath";

type Tube = { id: string; a: P; b: P; diameter: Metres; wall: Metres };
export type Cad = {
  recipe: { height: Metres; baseBay: [Metres, Metres]; mudmat: Metres; matThickness: Metres; density: number; slingLength: Metres };
  plates?: { id: string; side: number; thickness: number }[];
  members: Tube[]; liftPoints: P[]; cog: P;
};
export type Sim = { byMember?: boolean; stressMPa: number[]; tensions: Tonnes[] };
export type Camera = { yaw: number; pitch: number; zoom: number; dx: number; dy: number; exploded: boolean; fitSides?: number[]; peak?: number };

const n = (v: number) => +v.toFixed(2);
const xy = (p: P) => `${n(p.x)},${n(p.y)}`;
const line = (a: P, b: P, attrs = "") => `<path d="M${xy(a)}L${xy(b)}" ${attrs}/>`;
const circle = (p: P, r: number, fill: string) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${r}" fill="${fill}"/>`;
const label = (p: P, text: string, anchor = "middle") => `<text x="${n(p.x)}" y="${n(p.y)}" text-anchor="${anchor}">${text}</text>`;
const corners = (x: number, z: number, y = 0) => [xyz(-x,y,-z), xyz(x,y,-z), xyz(x,y,z), xyz(-x,y,z)];
const extent = (ps: P[], axis: "x" | "y") => ps.map(p => p[axis]);

function tube(a: P, b: P, diameter: number, bore: number, id: string, color: string) {
  const d = Math.max(diameter, 1.6), r = d / 2;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  let normal = xyz(-Math.sin(angle), Math.cos(angle), 0);
  if (normal.x + normal.y < 0) normal = offset(xyz(0,0,0), normal, -1);
  const from = offset(a, normal, -r), to = offset(a, normal, r);
  const face = a.z > b.z ? a : b;
  const tilt = Math.abs(a.z - b.z) / Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const cap = d > 5 ? `<g transform="translate(${xy(face)}) rotate(${angle * 180 / Math.PI}) scale(${Math.max(.12, tilt)} 1)">
    <circle r="${r}" fill="${color}" stroke="#233f4a"/><circle r="${r * bore}" fill="#223944"/></g>` : "";
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}">
    <stop stop-color="#1b353f"/><stop offset=".1" stop-color="${color}"/><stop offset=".29" stop-color="#f1fbff"/>
    <stop offset=".52" stop-color="${color}"/><stop offset="1" stop-color="#203643"/></linearGradient>
    ${line(a,b,`class="ml-edge" stroke="#293f4c" stroke-width="${d + 1}"`)}
    ${line(a,b,`stroke="url(#${id})" stroke-width="${d}"`)}${cap}
    ${line(a,b,`stroke="transparent" stroke-width="${Math.max(12,d)}"`)}`;
}

function dimension(a: P, b: P, amount: number, distance: number) {
  if (a.x > b.x) [a,b] = [b,a];
  if (Math.hypot(b.x - a.x, b.y - a.y) < 55) return "";
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const normal = xyz(-Math.sin(angle), Math.cos(angle), 0);
  const left = offset(a, normal, distance), right = offset(b, normal, distance);
  const mid = xyz((left.x + right.x) / 2, (left.y + right.y) / 2, 0);
  return `<g class="ml-measure">${line(left,right)}${[a,b].map(p => line(p,offset(p,normal,distance + 5))).join("")}
    ${circle(left,2,"#57707d")}${circle(right,2,"#57707d")}
    <g transform="rotate(${angle * 180 / Math.PI} ${xy(mid)})">${label(mid,`${amount.toFixed(2)} m`)}</g></g>`;
}

function grid(project: (p: P) => P, span: number, scale: number, pitch: number) {
  const step = 5 * Math.max(1, Math.ceil(16 / (scale * 5)));
  const at = pitch < .09 ? (x: number, y: number) => project(xyz(x,y,0)) : (x: number, z: number) => project(xyz(x,0,z));
  let paths = "";
  for (let i = -Math.ceil(span / step); i <= span / step; i++) {
    const v = i * step, attr = `stroke-opacity="${i === 0 ? .48 : i % 5 === 0 ? .29 : .15}"`;
    paths += line(at(-span,v), at(span,v), attr) + line(at(v,-span), at(v,span), attr);
  }
  return `<g stroke="#7794a1" stroke-width=".85">${paths}</g>`;
}

function liftMarks(lifts: P[], camera: (p: P) => P, cad: Cad, sim: Sim | undefined, narrow: boolean, planWidth: number) {
  const peak = Math.max(...(sim?.tensions ?? [0]));
  const sorted = lifts.map((p,i) => ({ p,i })).sort((a,b) => a.p.x - b.p.x);
  return [-1,1].map((side,k) => {
    const pair = sorted.slice(k*2,k*2+2).sort((a,b) => a.p.y - b.p.y);
    const edge = side < 0 ? Math.min(...extent(lifts,"x")) : Math.max(...extent(lifts,"x"));
    const gap = Math.max(0, (sim && narrow ? 33 : 21) - (pair[1]!.p.y - pair[0]!.p.y)) / 2;
    return pair.map(({p,i},j) => {
      const elbow = planWidth
        ? xyz(edge + side * (planWidth + 6), p.y + (j ? 15 : -21), 0)
        : xyz(edge + side * 15, p.y + (j ? gap : -gap) - 9, 0);
      const anchor = side < 0 ? "end" : "start";
      const text = offset(elbow,xyz(side * 4,0,0));
      const t = sim?.tensions[i];
      let arrow = "";
      if (t && peak) {
        const dir = camera(slingDirection(cad.liftPoints[i]!, cad.recipe.slingLength));
        const length = (narrow ? 24 : 39) * t / peak;
        const angle = Math.atan2(dir.y,dir.x) * 180 / Math.PI;
        // A sling pointing directly at the observer has no screen direction.
        if (Math.hypot(dir.x,dir.y) < .03) arrow = circle(p,7,"#b24c0e");
        else arrow = `<g transform="translate(${xy(p)}) rotate(${angle})" stroke="#b24c0e" stroke-width="2.4">
          <path d="M0 0H${length}"/><path d="M${length} 0l-6 -3v6z" fill="#b24c0e"/></g>`;
      }
      const load = t == null ? "" : ` ${t.toFixed(1)} t`;
      return `${arrow}<g class="ml-lift">${line(p,elbow)}${circle(p,4,"#fcffff")}${circle(p,1.5,"#007565")}
        ${label(text,`LP${i+1}${narrow ? "" : load}`,anchor)}${narrow && load ? label(offset(text,xyz(0,12,0)),load,anchor) : ""}</g>`;
    }).join("");
  }).join("");
}

export function draw(cad: Cad, sim: Sim | undefined, view: Camera, w: number, h: number, prefix: string) {
  const { recipe: r, members, liftPoints, cog } = cad;
  const [bx,bz] = r.baseBay, m = r.mudmat / 2;
  const narrow = w < 530;
  const spread = view.exploded ? Math.min(bx,bz) * .19 : 0;
  const drift = (p: P, factor: number) => xyz(Math.sign(p.x) * spread * factor,0,Math.sign(p.z) * spread * factor);
  const feet = corners(bx/2,bz/2);
  const plates = feet.map((p,i) => {
    const half = (cad.plates?.[i]?.side ?? 2*m) / 2;
    return corners(half,half).map(c => offset(offset(offset(p,c),drift(p,1.5)),xyz(0,-spread,0)));
  });
  const tubes = members.map(({a,b,diameter},i) => {
    const leg = legIndex(a,b,liftPoints);
    const shift = drift(offset(a,b), leg >= 0 ? 1 : a.y === b.y ? 1.6 : 2.3);
    return { i, leg, diameter, a: offset(a,shift), b: offset(b,shift) };
  });
  const camera = basis(view.yaw,view.pitch);
  const fit = view.fitSides ? feet.flatMap((p,i) => {
    const half=view.fitSides![i]!/2;
    return corners(half,half).map(c=>offset(p,c));
  }) : plates.flat();
  const points = [...fit, ...tubes.flatMap(t => [t.a,t.b])].map(camera);
  const margin = narrow ? (sim ? 68 : 46) : (sim ? 104 : 60);
  const top = sim ? 54 : 34, bottom = 42;
  const bounds = frame(points,w - 2 * margin,h - top - bottom);
  const scale = bounds.scale * view.zoom;
  const screen = (p: P) => xyz(w/2 + (p.x - bounds.x) * scale + view.dx,
    (h + top - bottom)/2 + (p.y - bounds.y) * scale + view.dy, p.z * scale);
  const project = (p: P) => screen(camera(p));
  const peak = view.peak ?? Math.max(0, ...sim?.stressMPa.map(Math.abs) ?? []);
  const parts = plates.map((plate,i) => {
    const ps = plate.map(project);
    const face = ps.map(xy).join(" ");
    return { depth: -Infinity, svg: `<g data-part="${members.length+i}">
      <polygon points="${face}" transform="translate(0 ${Math.max(2,scale * (cad.plates?.[i]?.thickness ?? r.matThickness))})" fill="#375664"/>
      <polygon class="ml-edge" points="${face}" fill="#a5b9c1" stroke="#354f5d"/>
      ${line(ps[0]!,ps[2]!, 'stroke="#7595a0"')}${line(ps[1]!,ps[3]!, 'stroke="#7595a0"')}</g>` };
  });
  for (const t of tubes) {
    const a = project(t.a), b = project(t.b);
    const stress = sim?.stressMPa[sim.byMember ? t.i : t.leg];
    const color = stress != null ? stressColor(stress,peak) : t.leg >= 0 ? "#327782" : "#829ca9";
    parts.push({ depth: (a.z + b.z) / 2, svg: `<g data-part="${t.i}" stroke-linecap="round">${tube(a,b,t.diameter * scale,1 - 2 * members[t.i]!.wall / t.diameter,prefix + t.i,color)}</g>` });
  }
  const lifts = liftPoints.map(p => project(offset(p,drift(p,1))));
  const planWidth = view.pitch === Math.PI/2 && view.yaw === 0 && !spread
    ? ((bx / 2 + m) - Math.abs(liftPoints[0]!.x)) * scale : 0;
  const cg = project(cog), floor = project(xyz(cog.x,0,cog.z));
  let dims = "";
  if (!spread) {
    const base = feet.map(project);
    const front = base.indexOf([...base].sort((a,b) => b.z-a.z)[0]!);
    const l = base[front]!, next = base[(front+1)%4]!, prev = base[(front+3)%4]!;
    const along = Math.abs(next.x-l.x) >= Math.abs(prev.x-l.x);
    dims += dimension(l,along ? next : prev, (front%2 === 0) === along ? bx : bz, m * scale * Math.sin(view.pitch) + 17);
    const left = base.reduce((a,b) => a.x < b.x ? a : b);
    dims += dimension(left,offset(left,camera(xyz(0,r.height,0)),scale),r.height,-(m*scale + 19));
    if (view.pitch > 1.54 && view.yaw === 0) dims += dimension(base[0]!,base[3]!,bz,m*scale+17);
  }
  const axes = [xyz(1,0,0),xyz(0,1,0),xyz(0,0,1)].map(camera).map((d,i) => {
    const o = xyz(34,h-34,0);
    return Math.hypot(d.x,d.y) < .35 ? "" : `<g stroke="${["#ad5035","#007565","#3973a7"][i]}" stroke-width="1.6">${line(o,offset(o,d,20))}${label(offset(o,d,27),"XYZ"[i]!)}</g>`;
  }).join("");
  return `${grid(project,Math.max(r.height * 2,Math.hypot(w,h)/scale + bx + bz),scale,view.pitch)}
    ${line(cg,floor,'stroke="#a56b13" stroke-dasharray="4 4"')}
    ${parts.sort((a,b) => a.depth-b.depth).map(p => p.svg).join("")}${dims}
    ${liftMarks(lifts,camera,cad,sim,narrow,planWidth)}
    <g class="ml-cog" transform="translate(${xy(cg)})">${circle(xyz(0,0,0),7,"white")}
      <path d="M0 0V-7A7 7 0 0 1 7 0H-7A7 7 0 0 0 0 7Z" fill="#ecaa31"/>
      <path d="M-10 0H10M0 -10V10"/>${label(xyz(13,0,0),"CoG","start")}</g>${axes}`;
}
