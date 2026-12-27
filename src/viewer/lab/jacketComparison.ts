import type { CompileResult } from "../../core";
import type { Design } from "./design";
import { playLifts } from "./liftPlayback";
import { solveLift } from "./lift";
import { draw, type Camera } from "./modelDrawing";
import "./jacketComparison.css";

export function compareJackets(edited: Design, preview: (d: Design) => CompileResult) {
  const {recipe, edits} = edited.cad;
  if (!edits) return;
  const original = solveLift(recipe,{},edited.sim.settings);
  const designs = [original,edited];
  const dialog = document.createElement("dialog");
  dialog.id = "jacket-comparison";
  dialog.setAttribute("aria-labelledby","compare-title");
  const rows: [string,string,(d:Design)=>number,number?][] = [
    ["Dry mass","t",d=>d.cad.mass,3],["Factored steel","t",d=>d.sim.hookLoad],
    ["Static tilt","°",d=>d.sim.tiltDeg ?? 0,3],
    ...[0,1,2,3].map(i => ["Sling "+(i+1),"t",(d:Design)=>d.sim.tensions[i]!] as [string,string,(d:Design)=>number]),
    ["Peak stress","MPa",d=>Math.max(...d.sim.stressMPa)],
    ["Steady drag","kN",d=>d.sim.dragKN],["Peak bearing","kPa",d=>d.sim.bearingKPa],
    ["CoG east","m",d=>d.cad.cog.x,3],["CoG height","m",d=>d.cad.cog.y,3],["CoG south","m",d=>d.cad.cog.z,3],
  ];
  const changed = Object.entries(edits).map(([id,e]) => {
    if ("edges" in e) return "Custom frame · "+e.edges.length+" tubes compared with standard bracing";
    const dims = (a:number,b:number) => +(a*1000).toFixed(3)+" × "+ +(b*1000).toFixed(3);
    return "wall" in e ? id+" · OD × wall  "+dims(recipe.braceDiameter,recipe.braceWall)+" → "+dims(e.diameter,e.wall)+" mm" :
      "Mudmat "+id.slice(6)+" · Side × thickness  "+dims(recipe.mudmat,recipe.matThickness)+" → "+dims(e.side,e.thickness)+" mm";
  });
  const findings = designs.map(d => preview(d).findings.filter(f=>f.code.startsWith("sim-")));
  dialog.innerHTML = `
    <header><div><small>SIMULATION &nbsp; / &nbsp; STATIC SCREENING</small>
    <h2 id="compare-title">Jacket comparison</h2></div>
    <div><button id="lp-watch">Play lifts</button> <button id="compare-iso">Iso</button><button id="compare-plan">Plan</button>
    <button id="compare-close">Close</button></div></header>
    <div class="compare-views">${designs.map((d,i)=>`<section>
    <div><strong>${i ? "Edited" : "Original"}</strong><span>${d.cad.mass.toFixed(3)} t</span></div>
    <div class="compare-frame"><div class="ml-model"><svg role="img" aria-label="${i ? "Edited" : "Original"} jacket"></svg></div></div>
    <footer data-over="${Math.max(...d.sim.tensions)>d.sim.settings.slingLimit}">Peak sling <b>${Math.max(...d.sim.tensions).toFixed(2)} t</b> · ${findings[i]!.length} Procedure advisories</footer>
    </section>`).join("")}</div>
    <div class="compare-details"><div><h3>Changed parts</h3>
    ${changed.map(line=>"<p>"+line+"</p>").join("")}
    <h3>Shared conditions</h3><p>DAF ${edited.sim.settings.daf} · Current ${edited.sim.settings.current} m/s · Sling limit ${edited.sim.settings.slingLimit} t</p>
    <p>Drag either jacket to orbit both. Matching scale, highlighted parts and stress range.</p>
    <p>Rigid jacket, four taut slings of equal compliance. Factored steel excludes rigging. Static estimate only. Play lifts to follow the changing tilt and line loads.</p></div>
    <table><thead><tr><th>Quantity</th><th>Original</th><th>Edited</th><th>Change</th></tr></thead>
    <tbody>${rows.map(([label,unit,read,n=2])=>{
      const a=read(original), b=read(edited), diff=+(b-a).toFixed(n);
      return `<tr><th>${label} <small>${unit}</small></th><td>${a.toFixed(n)}</td><td>${b.toFixed(n)}</td><td>${diff>0?"+":""}${diff.toFixed(n)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  document.body.append(dialog);
  const views = [...dialog.querySelectorAll("svg")];
  const camera:Camera = {yaw:.61,pitch:.42,zoom:1,dx:0,dy:0,exploded:false,
    fitSides:edited.cad.plates!.map(p=>Math.max(p.side,recipe.mudmat)),
    peak:Math.max(...designs.flatMap(d=>d.sim.stressMPa))};
  function paint() {
    const {clientWidth:w,clientHeight:h}=views[0]!;
    if (!w || !h) return;
    views.forEach((svg,i)=>{
      const {cad,sim}=designs[i]!;
      const width=Math.max(340,w), height=h*width/w;
      svg.setAttribute("viewBox","0 0 "+width+" "+height);
      svg.innerHTML=draw(cad,sim,camera,width,height,"pair-"+i+"-");
      for (const g of svg.querySelectorAll<SVGGElement>("[data-part]")) {
        const j=Number(g.dataset.part);
        const id=cad.members[j]?.id ?? "plate-"+(j-cad.members.length+1);
        if (edits && Object.hasOwn(edits,id)) g.classList.add("ml-pin");
      }
    });
  }
  for (const svg of views) {
    svg.onpointerdown = e=>svg.setPointerCapture(e.pointerId);
    svg.onpointermove = e=>{
      if (!svg.hasPointerCapture(e.pointerId)) return;
      camera.yaw-=e.movementX*.009;
      camera.pitch=Math.max(0,Math.min(Math.PI/2,camera.pitch+e.movementY*.009));
      paint();
    };
  }
  const button = (name:string) => dialog.querySelector<HTMLButtonElement>("#compare-"+name)!;
  dialog.querySelector<HTMLButtonElement>("#lp-watch")!.onclick=()=>playLifts(edited,preview);
  button("iso").onclick=()=>{camera.yaw=.61;camera.pitch=.42;paint();};
  button("plan").onclick=()=>{camera.yaw=0;camera.pitch=Math.PI/2;paint();};
  button("close").onclick=()=>dialog.close();
  const observer=new ResizeObserver(paint);
  dialog.onclose=()=>{observer.disconnect();dialog.remove();};
  dialog.showModal();
  observer.observe(views[0]!);
  paint();
}
