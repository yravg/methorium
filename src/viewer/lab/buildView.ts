import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { nodes, nameOf, type Draft } from "./buildModel";

export type Tool="frame"|"brace"|"mat"|"parts"|"history";
export type Ghost={from:number;to:number;od:number;wall:number;side:number;thick:number;leg:number;selected:string};

// The editor draws previews only. Pali Ijo checks full solids on commit.
export function buildView(host:HTMLElement, pick:(node:number)=>void,select:(id:string)=>void) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const canvas=renderer.domElement;
  host.append(canvas);
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-30,30,30,-30,.05,4000);
  const orbit=new OrbitControls(camera,canvas);
  orbit.maxPolarAngle=Math.PI*.92;
  orbit.minZoom=.32;orbit.maxZoom=12;
  const sun=new T.DirectionalLight(0xffffff,2.5);
  sun.position.set(30,80,50);
  const group=new T.Group();
  const grid=new T.GridHelper(500,100,0x89a9ab,0xc9d8db);
  grid.material.transparent=true;grid.material.opacity=.55;
  scene.add(group,grid,sun,new T.HemisphereLight(0xffffff,0xd2e0e7,1.6));
  const plate=new T.BoxGeometry();
  const sections=new Map<number,T.LatheGeometry>();
  function section(bore:number){
    if (!sections.has(bore)){
      const path=[[1,-.5],[1,.5],[bore,.5],[bore,-.5],[1,-.5]];
      sections.set(bore,new T.LatheGeometry(path.map(([r,y])=>new T.Vector2(r,y)),32));
    }
    return sections.get(bore)!;
  }
  const materials=new Map<string,T.MeshStandardMaterial>();
  const labels:{el:HTMLButtonElement;p:T.Vector3}[]=[];
  const unit=new T.Vector3(0,1,0);
  const ray=new T.Raycaster();
  let downX=0,downY=0;
  canvas.onpointerdown=e=>{downX=e.clientX;downY=e.clientY;};
  canvas.onpointerup=e=>{
    if(Math.hypot(e.clientX-downX,e.clientY-downY)>4)return;
    const b=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),camera);
    const hit=ray.intersectObjects(group.children,false)[0];
    if(hit?.object.name)select(hit.object.name);
  };
  let size=60,height=44;
  function mesh(shape:T.BufferGeometry,color:string,ghost=false) {
    const key=color+ghost;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({
      color,roughness:.53,transparent:ghost,opacity:ghost?.46:1,depthWrite:!ghost
    }));
    const m=new T.Mesh(shape,materials.get(key));
    group.add(m);return m;
  }
  function render(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.render(scene,camera);
    for(const {el,p} of labels){
      const v=p.clone().project(camera);
      el.style.left=(v.x+1)*w/2+"px";el.style.top=(1-v.y)*h/2+"px";
      el.style.zIndex=String(Math.round(100-90*v.z));
    }
  }
  function fit(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    const half=Math.max(size*.63,size*.46*h/w);
    camera.top=half;camera.bottom=-half;
    camera.right=half*w/h;camera.left=-camera.right;camera.updateProjectionMatrix();
    render();
  }
  function view(mode:string){
    camera.zoom=1;
    orbit.target.set(0,height*.48,0);
    const offset=mode==="front"?[0,0,1]:mode==="top"?[0,1,.0001]:[.59,.38,1];
    camera.position.fromArray(offset).normalize().multiplyScalar(2*size).add(orbit.target);
    camera.updateProjectionMatrix();orbit.update();render();
  }
  orbit.addEventListener("change",render);
  const observer=new ResizeObserver(fit);observer.observe(host);
  function draw(d:Draft,tool:Tool,g:Ghost,reset=false){
    group.clear();
    sections.forEach(s=>s.dispose());sections.clear();
    labels.splice(0).forEach(({el})=>el.remove());
    const r=d.recipe;
    height=r.height;
    size=Math.max(Math.hypot(...r.baseBay)+Math.max(r.mudmat,...d.mats.map(m=>m.side)),height+.45*Math.hypot(...r.baseBay));
    const pts=nodes(r).map(p=>new T.Vector3(p.x,p.y,p.z));
    function pipe(a:number,b:number,od:number,wall:number,color:string,ghost=false){
      const start=pts[a-1]!,end=pts[b-1]!,dir=end.clone().sub(start);
      const m=mesh(section(1-2*wall/od),color,ghost);
      m.position.lerpVectors(start,end,.5);
      m.scale.set(od/2,dir.length(),od/2);
      m.quaternion.setFromUnitVectors(unit,dir.normalize());
      return m;
    }
    for(let i=1;i<=4;i++)pipe(i,pts.length-4+i,r.legDiameter,r.legWall,d.legs?"#226666":"#77939e",!d.legs);
    for(const t of d.tubes)pipe(t.a,t.b,t.diameter,t.wall,g.selected==="brace-"+t.a+"-"+t.b?"#f38725":"#368a93").name="brace-"+t.a+"-"+t.b;
    if(tool==="brace"&&g.from&&g.to&&g.od>2*g.wall&&g.wall>0)pipe(g.from,g.to,g.od,g.wall,"#f38725");
    function mat(leg:number,side:number,thick:number,color:string,ghost=false) {
      const p=pts[leg-1]!;
      const m=mesh(plate,color,ghost);m.name="plate-"+leg;m.position.set(p.x,thick/2,p.z);m.scale.set(side,thick,side);
    }
    for(const m of d.mats)if(tool!=="mat" || (g.leg && g.leg!==m.leg))mat(m.leg,m.side,m.thickness,g.selected==="plate-"+m.leg?"#f38725":"#3d5266");
    if(tool==="mat"&&g.side>0&&g.thick>0)for(let i=1;i<=4;i++)
      if(!g.leg||g.leg===i)mat(i,g.side,g.thick,"#f38725",true);
    if(tool==="brace"||tool==="mat")pts.forEach((p,i)=>{
      if(tool==="mat" && i>=4)return;
      const el=document.createElement("button"),n=i+1;
      el.type="button";el.className="bm-point";el.textContent=nameOf(n);
      el.dataset.point=String(n);
      el.title=[p.x,p.y,p.z].map(v=>v.toFixed(2)).join(", ")+" m";
      el.setAttribute("aria-pressed",String(tool==="mat"?g.leg===n:n===g.from||n===g.to));
      el.onclick=()=>pick(n);
      labels.push({el,p});host.append(el);
    });
    if(reset)view("iso");
    fit();
  }
  return {draw,view,dispose(){
    observer.disconnect();orbit.dispose();sections.forEach(s=>s.dispose());plate.dispose();grid.dispose();
    materials.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();
  }};
}
