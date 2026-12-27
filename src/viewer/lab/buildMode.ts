import { loadLift } from "./lift";
import { kernel } from "./partEditor";
import { solveDesign, type Design } from "./design";
import type { CompileResult } from "../../core";
import { addTubes, nameOf, nodes, pattern, startDraft, toEdits, tubeId, validateDraft, type Draft } from "./buildModel";
import { buildView, type Tool } from "./buildView";
import { BuildHistory, historyFormat, readHistory, stepLabel } from "./buildHistory";
import "./buildMode.css";

function input(key:string,title:string,value:number,unit:string){
  return '<label>'+title+'<span><input id="bm-'+key+'" type="number" step="any" min="0" value="'+value+'"><i>'+unit+'</i></span></label>';
}
function button(id:string,text:string,primary=false){
  return '<button id="bm-'+id+'" class="'+(primary?"bm-primary":"")+'">'+text+'</button>';
}
const tabs={frame:"Frame",brace:"Brace",mat:"Mudmat",parts:"Parts",history:"History"};
const fileOf=(d:Draft)=>({format:"methorium-build-1",...d});

export function openBuild(original:Design,preview:(d:Design)=>CompileResult,publish:(d:Design)=>void) {
  if(document.getElementById("build-mode"))return;
  const panel=document.createElement("dialog");
  panel.id="build-mode";panel.setAttribute("aria-label","Build jacket");
  panel.innerHTML=`
    <header><div><small>METHORIUM　 /　 CAD</small><h2>Build jacket</h2></div>
      <div>${button("new","New")}${button("open","Open draft")}${button("save","Save draft")}
      <input id="bm-file" type="file" accept=".json" hidden>${button("close","Close")}</div></header>
    <div class="bm-work">
      <div class="bm-stage">
        <div id="bm-view"></div>
        <div class="bm-camera">${button("iso","Iso")}${button("front","Front")}${button("top","Plan")}${button("fit","Fit")}</div>
        <button id="bm-drag" hidden title="Drag vertically or use arrow keys"></button>
        <div id="bm-guide"></div>
      </div>
      <aside><nav>${Object.entries(tabs).map(([k,v])=>button(k,v)).join("")}</nav>
        <div id="bm-tools"></div>
        <div id="bm-status" role="status"></div>
      </aside>
    </div>
    <footer><div>${button("undo","Undo")}${button("redo","Redo")}</div>
      <strong id="bm-count"></strong>${button("apply","Apply to CAD",true)}</footer>`;
  document.body.append(panel);
  const el=<T extends HTMLElement=HTMLElement>(id:string)=>panel.querySelector<T>("#bm-"+id)!;
  const control=(id:string)=>el<HTMLButtonElement>(id);
  const read=(id:string)=>el<HTMLInputElement>(id).valueAsNumber;
  const tools=el("tools");
  let d=startDraft(original), log=new BuildHistory(d);
  let tool:Tool=d.legs?"brace":"frame", from=0,to=0,leg=0,selected="";
  let od=d.recipe.braceDiameter,wall=d.recipe.braceWall,side=d.recipe.mudmat,thick=d.recipe.matThickness;
  let pending=false,busy=false,dirty=false,worker:Worker|undefined;
  const format=(n:number)=>+(n*1000).toFixed(6);
  const report=(s="",error=false)=>{
    el("status").textContent=s;el("status").dataset.error=String(error);
  };
  const fail=(e:unknown)=>report((e instanceof Error?e.message:String(e)).slice(0,250),true);
  function task(fn:()=>void){try{fn();}catch(e){fail(e);}}
  function check(next:Draft){return validateDraft(fileOf(next),original.cad.id);}
  function status(){
    control("undo").disabled=log.cursor===0;
    control("redo").disabled=log.cursor+1===log.entries.length;
    for(const k of Object.keys(tabs)) {
      control(k).disabled=k!=="frame"&&k!=="history"&&!d.legs;
      control(k).setAttribute("aria-pressed",String(k===tool));
    }
    el("count").textContent=(d.legs?4:0)+" legs · "+d.tubes.length+(d.tubes.length===1?" tube · ":" tubes · ")+d.mats.length+"/4 mats";
    control("apply").disabled=!d.legs||d.mats.length!==4||d.tubes.length<3||pending;
    control("apply").title=pending?"Finish the preview or switch tools to discard it.":"Verify all parts with Pali Ijo and compile the lift in Rust.";
  }
  function pick(n:number){
    if(tool==="mat"){leg=n;el<HTMLSelectElement>("leg").value=String(leg);}
    else if(tool==="brace"){
      if(!from||to){from=n;to=0;}else to=n;
      el<HTMLSelectElement>("from").value=String(from);el<HTMLSelectElement>("to").value=String(to);
    }
    pending=true;status();report();draw();
  }
  panel.showModal();
  let view:ReturnType<typeof buildView>;
  try {view=buildView(el("view"),pick,id=>{
    if(tool!=="parts"||busy)return;
    const row=tools.querySelector<HTMLButtonElement>('[data-id="'+id+'"]');
    row?.click();row?.scrollIntoView({block:"center"});
  });} catch(e){panel.remove();throw e;}
  function frame(){
    const r=d.recipe;
    return check({...d,legs:true,recipe:{...r,
      height:read("height"),levels:read("levels"),
      baseBay:[read("baseX"),read("baseZ")],topBay:[read("topX"),read("topZ")],
      legDiameter:read("diameter")/1000,legWall:read("wall")/1000,slingLength:read("sling"),
    }});
  }
  const handle=control("drag");
  let startY=0,startSize=0;
  const activeField=()=>el<HTMLInputElement>(tool==="mat"?"thick":"od");
  function resize(mm:number){
    const field=activeField();
    field.value=String(Math.max(1,Math.round(mm)));
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  handle.onpointerdown=e=>{
    startY=e.clientY;startSize=activeField().valueAsNumber||0;
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove=e=>{
    if(handle.hasPointerCapture(e.pointerId))resize(startSize+(startY-e.clientY)*(tool==="mat"?1:5));
  };
  handle.onkeydown=e=>{
    if(!["ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();
    resize((activeField().valueAsNumber||0)+(e.key==="ArrowUp"?1:-1)*(e.shiftKey?10:1));
  };
  function draw(reset=false){
    let model=d;
    let guide="Drag to orbit · Scroll to zoom";
    if(tool==="frame"){
      try {model={...frame(),legs:d.legs};} catch { /* Keep the last valid frame visible. */ }
      guide=(d.legs?"Frame":"Guide only")+" · "+model.recipe.height+" m high · "+model.recipe.levels+" levels";
    } else if(tool==="brace"){
      if(from&&to){
        const ps=nodes(d.recipe),a=ps[from-1]!,b=ps[to-1]!;
        guide=nameOf(from)+" → "+nameOf(to)+"　 "+Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z).toFixed(3)+" m";
      } else guide=from?"From "+nameOf(from)+" · Pick the end point":"Pick the start point on a leg";
    } else if(tool==="mat")guide=(leg?"Foot "+nameOf(leg):"All four feet")+" · Extrude upward from 0 m";
    handle.hidden=tool!=="mat" && !(tool==="brace"&&from&&to);
    if(!handle.hidden){
      const value=activeField().value;
      handle.textContent="↕  "+(tool==="mat"?"Extrude ":"OD ")+(value||"…")+" mm";
      if(tool==="brace" && !(wall>0 && od>2*wall))guide="OD must exceed twice the positive wall thickness";
    }
    el("guide").textContent=guide;
    view.draw(model,tool,{from,to,leg,selected,od,wall,side,thick},reset);
  }
  function refresh(next:Draft,tab:Tool,reset=false){
    d=next;from=to=leg=0;selected="";
    if(!d.legs&&tab!=="history")tab="frame";
    if(reset){od=d.recipe.braceDiameter;wall=d.recipe.braceWall;side=d.recipe.mudmat;thick=d.recipe.matThickness;}
    show(tab,reset);
  }
  function jump(index:number) {
    const next=log.seek(index);
    dirty=true;
    refresh(next,tool,tool!=="history" || JSON.stringify(d.recipe)!==JSON.stringify(next.recipe));
  }
  function commit(next:Draft,tab:Tool=tool,reset=false,start=false){
    const verified=check(next);
    log.push(verified,start);dirty=true;
    refresh(verified,tab,reset);
  }
  function show(tab:Tool,reset=false){
    tool=tab;pending=false;report();status();tools.scrollTop=0;
    if(tab!=="brace")from=to=0;
    if(tab!=="mat")leg=0;
    const r=d.recipe;
    const head=(title:string,detail:string)=>"<h3>"+title+"</h3><p>"+detail+"</p>";
    const field=(key:string,title:string,v:number)=>input(key,title,format(v),"mm");
    const choice=(id:string,title:string,count:number,empty:string)=>
      '<label>'+title+'<select id="bm-'+id+'"><option value="0">'+empty+'</option>'+
      Array.from({length:count},(_,i)=>'<option value="'+(i+1)+'">'+nameOf(i+1)+'</option>').join("")+'</select></label>';
    if(tab==="frame"){
      tools.innerHTML=head("Four-leg frame",d.legs?"Dimensions move the snap points. Remove tubes before changing level count.":"Set the base and top spans. The translucent guide shows where the legs will go.")+
        '<div class="bm-fields">'+input("height","Height",r.height,"m")+input("levels","Levels",r.levels,"2–10")+
        input("baseX","Base X",r.baseBay[0],"m")+input("baseZ","Base Z",r.baseBay[1],"m")+
        input("topX","Top X",r.topBay[0],"m")+input("topZ","Top Z",r.topBay[1],"m")+
        field("diameter","Leg OD",r.legDiameter)+field("wall","Leg wall",r.legWall)+
        input("sling","Sling length",r.slingLength,"m")+'</div>'+
        button("make",d.legs?"Update frame":"Create four legs",true)+(d.legs?button("discard","Discard preview"):"");
      if(d.legs)control("discard").onclick=()=>show("frame",true);
      el<HTMLInputElement>("levels").disabled=!!d.tubes.length;
      control("make").onclick=()=>task(()=>commit(frame(),"brace",true));
    }else if(tab==="brace"){
      tools.innerHTML=head("Tubular brace","Pick two labelled points on different legs. Drag the model to reveal hidden points.")+
        '<div class="bm-fields">'+choice("from","Start",r.levels*4,"Pick…")+choice("to","End",r.levels*4,"Pick…")+
        field("od","Outside diameter",od)+field("tubeWall","Wall",wall)+'</div>'+
        button("add","Add brace",true)+button("clear","Clear points")+
        '<h4>Repeat around frame</h4><p>Fill missing connections with this section. Existing tubes stay in place.</p>'+
        button("rings","Add level rings")+button("cross","Add X braces");
      el<HTMLSelectElement>("from").value=String(from);
      el<HTMLSelectElement>("to").value=String(to);
      control("clear").onclick=()=>{from=to=0;show("brace");};
      for(const k of ["add","rings","cross"])control(k).onclick=()=>task(()=>{
        if(k==="add"&&(!from||!to))throw Error("Pick a start and end point.");
        const pairs=k==="add"?[[from,to]]:pattern(r.levels,k==="cross");
        const next=addTubes(d,pairs,od,wall),count=next.tubes.length-d.tubes.length;
        commit(next);report(count===1?"Brace added.":count+" tubes added.");
      });
    }else if(tab==="mat"){
      tools.innerHTML=head("Extrude mudmat","Select a foot or all four. The square is centred on the leg. Extruding again replaces that plate.")+
        choice("leg","Location",4,"All four feet")+'<div class="bm-fields">'+
        field("side","Square side",side)+field("thick","Extrusion",thick)+'</div>'+
        button("extrude","Extrude mudmat",true)+'<p>Orange shows the proposed footprint. Plates extend upward from the bearing plane.</p>';
      el<HTMLSelectElement>("leg").value=String(leg);
      control("extrude").onclick=()=>task(()=>{
        const mats=d.mats.filter(m=>leg&&m.leg!==leg);
        for(let i=1;i<=4;i++)if(!leg||i===leg)mats.push({leg:i,side,thickness:thick});
        commit({...d,mats},"parts");report("Mudmat extrusion applied to draft.");
      });
    }else if(tab==="history"){
      tools.innerHTML=head("Edit history","Select a revision to return to it. Making a new edit replaces later revisions.")+
        button("save-history","Save history",true)+
        '<p>Includes undo and redo for this draft only. Use Open draft to restore it. Save before Apply to CAD to keep the history.</p>'+
        '<div class="bm-list" id="bm-revisions"></div>';
      const list=el("revisions");
      log.entries.forEach(({draft,start},i)=>{
        const row=document.createElement("button");
        row.dataset.revision=String(i+1);
        row.setAttribute("aria-pressed",String(i===log.cursor));
        const label=stepLabel(start?undefined:log.entries[i-1]?.draft,draft);
        row.textContent=(i+1)+" · "+label;
        const detail=document.createElement("span");
        detail.textContent=draft.tubes.length+(draft.tubes.length===1?" tube · ":" tubes · ")+
          draft.mats.length+(draft.mats.length===1?" mat":" mats");
        row.append(detail);
        row.onclick=()=>{
          if(i!==log.cursor)jump(i);
          tools.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
        };
        list.append(row);
      });
      const current=list.children[log.cursor] as HTMLElement;
      if (current.offsetTop+current.offsetHeight>tools.clientHeight)
        current.scrollIntoView({block:"nearest"});
      control("save-history").onclick=()=>{
        download("jacket.history.json",log.file());
        dirty=false;
        report("Saved the current draft and its edit history.");
      };
    }else{
      const rows=[
        ...d.mats.map(m=>["plate-"+m.leg,"Mat "+nameOf(m.leg),format(m.side)+" × "+format(m.thickness)]),
        ...d.tubes.map(t=>[tubeId(t),nameOf(t.a)+" → "+nameOf(t.b),"Ø"+format(t.diameter)+" × "+format(t.wall)])
      ];
      tools.innerHTML=head("Placed parts","Pick a tube or plate here or in the model. Dimensions in mm. Apply to CAD checks each solid and updates the lift.")+
        '<div class="bm-list">'+rows.map(([id,title,dim])=>'<button data-id="'+id+'">'+title+'<span>'+dim+'</span></button>').join("")+'</div>'+
        (rows.length?button("remove","Remove selected"):"<p>No tubes or mudmats yet.</p>");
      for(const row of tools.querySelectorAll<HTMLButtonElement>("[data-id]"))row.onclick=()=>{
        selected=row.dataset.id!;
        for(const item of tools.querySelectorAll("[data-id]"))item.setAttribute("aria-pressed",String(row===item));
        control("remove").disabled=false;draw();
      };
      if(rows.length){
        control("remove").disabled=true;
        control("remove").onclick=()=>task(()=>commit({...d,tubes:d.tubes.filter(t=>tubeId(t)!==selected),
          mats:d.mats.filter(m=>"plate-"+m.leg!==selected)}));
      }
    }
    tools.oninput=()=>{
      pending=true;status();report();
      if(tool==="brace"){
        from=Number(el<HTMLSelectElement>("from").value);to=Number(el<HTMLSelectElement>("to").value);
        od=read("od")/1000;wall=read("tubeWall")/1000;
      }else if(tool==="mat"){
        leg=Number(el<HTMLSelectElement>("leg").value);side=read("side")/1000;thick=read("thick")/1000;
      }
      draw(tool==="frame");
    };
    draw(reset);
  }
  for(const key of Object.keys(tabs) as Tool[])control(key).onclick=()=>{
    if(key===tool)return;
    if(tool==="frame" && pending && d.legs){
      report("Update the frame or discard the preview first.",true);return;
    }
    selected="";show(key);
  };
  for(const key of ["iso","front","top","fit"])control(key).onclick=()=>view.view(key);
  control("undo").onclick=()=>jump(log.cursor-1);
  control("redo").onclick=()=>jump(log.cursor+1);
  control("new").onclick=()=>commit({recipe:original.cad.recipe,legs:false,tubes:[],mats:[]},"frame",true,true);
  function download(name:string,value:unknown,indent?:number){
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,indent)],{type:"application/json"}));
    link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  control("save").onclick=()=>{
    download("jacket.build.json",fileOf(d),2);
    dirty=false;report("Saved placed parts. Preview dimensions are excluded.");
  };
  const file=el<HTMLInputElement>("file");
  control("open").onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files?.[0],before=d;file.value="";
    if(!f)return;
    try{
      if(f.size>4*1024*1024)throw Error("History exceeds 4 MiB.");
      const raw=JSON.parse(await f.text());
      if(before!==d||busy||!panel.open)return;
      if(raw?.format===historyFormat){
        const restored=readHistory(raw,original.cad.id);
        if((dirty||pending)&&!confirm("Replace the current draft and its undo history with this file?"))return;
        log=restored;
        dirty=false;
        refresh(log.current,"history",true);
        report("Restored revision "+(log.cursor+1)+" of "+log.entries.length+".");
      }else{
        if(f.size>65536)throw Error("Draft exceeds 64 KiB.");
        commit(validateDraft(raw,original.cad.id),"parts",true,true);
      }
    }catch(e){fail(e);}
  };
  function close(){
    if(!busy&&((!dirty&&!pending)||confirm("Discard this build draft and return to the current jacket?")))panel.close();
  }
  control("close").onclick=close;
  panel.oncancel=e=>{e.preventDefault();close();};
  panel.onkeydown=e=>{
    e.stopPropagation();
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="z"&&!(e.target instanceof HTMLInputElement)){
      e.preventDefault();control(e.shiftKey?"redo":"undo").click();
    }
  };
  panel.onclose=()=>{worker?.terminate();view.dispose();panel.remove();};
  control("apply").onclick=async()=>{
    if(busy||pending)return;
    busy=true;
    const locked=panel.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>("button:enabled,input:enabled,select:enabled");
    locked.forEach(e=>e.disabled=true);
    let timer=0;
    try{
      const edits=toEdits(d);
      report("Calculating lift and Procedure in Rust…");
      await loadLift();
      const next=solveDesign(d.recipe,original.sim.settings,edits);
      const result=preview(next);
      if(!result.timeline.steps.length||!result.timeline.suspension)
        throw Error(result.findings[0]?.message??"Unable to compile this jacket.");
      const count=d.tubes.length+8;
      report("Checking "+count+" solids with Pali Ijo…");
      await new Promise<void>((resolve,reject)=>{
        worker=kernel();
        worker.onerror=()=>reject(Error("Pali Ijo unavailable. Prepare CAD tools and rebuild."));
        worker.onmessage=({data})=>data.count===count?resolve():reject(Error(data.error||"Incomplete solid check."));
        timer=window.setTimeout(()=>reject(Error("Solid checks timed out. Draft retained.")),60000);
        worker.postMessage({revision:1,variant:{format:"methorium-parts-1",recipe:d.recipe,edits},verify:true});
      });
      publish(next);panel.close();
    }catch(e){fail(e);}
    finally{
      clearTimeout(timer);worker?.terminate();worker=undefined;
      busy=false;locked.forEach(e=>e.disabled=false);
    }
  };
  refresh(d,tool,true);
}
