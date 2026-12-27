import { transform } from "../../core/suspension";
import { evaluate,type CompileResult } from "../../core";
import { liftView } from "../../render/liftPair";
import { solveLift } from "./lift";
import type { Design } from "./design";
import "./liftPlayback.css";

export function playLifts(edited:Design,compile:(d:Design)=>CompileResult,start=20.5,autoplay=true) {
  const {recipe,edits}=edited.cad;
  if (!edits || document.getElementById("lift-player")) return;
  const original=solveLift(recipe,{},edited.sim.settings);
  const designs=[original,edited];
  const [base,current]=[compile(original).timeline,compile(edited).timeline];
  if (!base.suspension||!current.suspension||base.duration!==current.duration||!current.duration)
    throw Error("Cannot pair these lift timelines.");
  const dialog=document.createElement("dialog");
  dialog.id="lift-player";
  dialog.setAttribute("aria-label","Synchronized jacket lifts");
  const limit=edited.sim.settings.slingLimit;
  dialog.innerHTML=`
    <div class="lp-top"><div><small>METHORIUM &nbsp; / &nbsp; PROCEDURE</small><h2>Lift comparison</h2></div>
    <div><button data-view="iso">Iso</button><button data-view="front">Front</button>
    <button id="lp-close">Close</button></div></div>
    <div class="lp-panes">${designs.map((d,i)=>`<section>
      <div class="lp-title"><strong>${i?"Edited":"Original"}</strong><span>${d.cad.mass.toFixed(2)} t</span></div>
      <div class="lp-scene"><canvas aria-label="${i?"Edited":"Original"} jacket"></canvas>
      <div class="lp-ruler" aria-hidden="true"></div><div class="lp-angle"></div><div class="lp-delta"></div><div class="lp-height"></div></div>
      <div class="lp-forces">${[1,2,3,4].map(n=>`<div>LP${n}<b></b><i></i></div>`).join("")}</div>
      </section>`).join("")}</div>
    <div class="lp-note">Factored sling estimates (t) · Limit ${limit} t · Flooded steel, quasi-static · True tilt · Drag to orbit both</div>
    <div class="lp-transport"><button id="lp-play"></button>
      <select id="lp-rate" aria-label="Playback speed">${[.25,.5,1,2,4].map(v=>`<option value="${v}" ${v===1?"selected":""}>${v}×</option>`).join("")}</select>
      <input type="range" aria-label="Lift time" id="lp-time" min="0" max="${current.duration}" step="0.001">
      <output id="lp-clock"></output></div>
    <div class="lp-shots"><span id="lp-step"></span><div>${current.steps.filter(s=>["hoist","slew","lower","set-down"].includes(s.action)).slice(0,5).map((s,i)=>
      `<button data-time="${s.motionStart}">${["Lift-off","Slew","Splash","Lower","Land"][i]}</button>`).join("")}</div></div>`;
  document.body.append(dialog);
  const el=(id:string)=>dialog.querySelector<HTMLElement>("#lp-"+id)!;
  const slider=el("time") as HTMLInputElement, rate=el("rate") as HTMLSelectElement;
  const panes=[...dialog.querySelectorAll("section")];
  const views:ReturnType<typeof liftView>[]=[];
  let t=Math.min(start,current.duration), running=autoplay, last=performance.now(), frame=0;
  let az=.49, elevation=.15;
  const observer=new ResizeObserver(()=>paint());
  function paint(){
    const a=evaluate(base,t), b=evaluate(current,t);
    [a,b].forEach((state,i)=>{
      const scale=views[i]!.apply(state,a,az,elevation);
      const load=Object.values(state.loads)[0]!, pose=load.pose!, pane=panes[i]!;
      if (scale) {
        const ruler=pane.querySelector<HTMLElement>(".lp-ruler")!;
        for (const tick of ruler.querySelectorAll<HTMLElement>("span"))
          tick.style.top=(scale.seaY-Number(tick.dataset.level)*scale.pixelsPerMetre)+"px";
      }
      pane.querySelector(".lp-angle")!.textContent="Tilt "+pose.tiltDeg.toFixed(3)+"°";
      const levels=designs[i]!.cad.plates!.map(p=>transform(load.base,pose,{...p.center,y:0}).y);
      pane.querySelector(".lp-delta")!.textContent="Mat Δh "+Math.round(1000*(Math.max(...levels)-Math.min(...levels)))+" mm";
      pane.querySelector(".lp-height")!.textContent=(load.support==="hook"?"Suspended":load.support==="carrier"?"On deck":"Landed")+
        " · "+load.base.y.toFixed(2)+" m";
      pane.querySelectorAll<HTMLElement>(".lp-forces div").forEach((cell,j)=>{
        const value=pose.tensions[j]!;
        cell.dataset.over=String(value>limit);
        cell.querySelector("b")!.textContent=value.toFixed(2);
        cell.querySelector("i")!.style.width=Math.min(100,100*value/limit)+"%";
      });
    });
    slider.value=String(t);
    el("play").textContent=running?"Pause":t>=current.duration?"Replay":"Play";
    el("clock").textContent=t.toFixed(2)+" / "+current.duration.toFixed(1)+" s";
    el("step").textContent=b.step ? "Step "+(b.step.index+1)+" · "+b.step.title : "";
  }
  function tick(now:number) {
    if (running) {
      t=Math.min(current.duration,t+Math.max(0,now-last)/1000*Number(rate.value));
      if(t>=current.duration) running=false;
      paint();
    }
    last=now;
    frame=requestAnimationFrame(tick);
  }
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    views.forEach(v=>v.dispose());
    dialog.remove();
  };
  el("close").onclick=()=>dialog.close();
  el("play").onclick=()=>{
    if(t>=current.duration)t=0;
    running=!running;last=performance.now();paint();
  };
  slider.oninput=()=>{running=false;t=slider.valueAsNumber;paint();};
  for(const button of dialog.querySelectorAll<HTMLButtonElement>("[data-time]"))
    button.onclick=()=>{t=Number(button.dataset.time);last=performance.now();paint();};
  for(const button of dialog.querySelectorAll<HTMLButtonElement>("[data-view]"))
    button.onclick=()=>{const iso=button.dataset.view==="iso";az=iso ? .49 : 0;elevation=iso ? .15 : 0;paint();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.code==="Space" && !(e.target instanceof HTMLButtonElement)){
      e.preventDefault();el("play").click();
    }
  };
  dialog.showModal();
  try {
    designs.forEach((d,i)=>{
      const canvas=panes[i]!.querySelector("canvas")!;
      const ruler=panes[i]!.querySelector(".lp-ruler")!;
      for (let level=-Math.floor(current.site.waterDepth/10)*10; level<=recipe.height+recipe.slingLength+30;level+=10) {
        const tick=document.createElement("span");
        tick.dataset.level=String(level);
        tick.textContent=level===0?"Sea 0 m":level+" m";
        ruler.append(tick);
      }
      views.push(liftView(canvas,i?current:base,{...recipe,resolved:d.cad},Object.keys(edits),limit,i===1));
      canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
      canvas.onpointermove=e=>{
        if(!canvas.hasPointerCapture(e.pointerId))return;
        az-=e.movementX*.009;elevation=Math.max(0,Math.min(.8,elevation+e.movementY*.008));paint();
      };
    });
    paint();observer.observe(dialog);frame=requestAnimationFrame(tick);
  } catch (e) {dialog.close();throw e;}
}
