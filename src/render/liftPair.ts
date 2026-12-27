import * as THREE from "three";
import { buildJacket,createMaterials,type JacketGeometry } from "./assets";
import { engineeringIsometric as style } from "./styles";
import type { SceneState,Timeline } from "../core";
import type { JacketActor } from "../core/schema";

// A tracking view uses the identical world poses as Procedure. Both cameras
// follow the *original* base so offset and attitude remain visible at 1:1.
export function liftView(canvas:HTMLCanvasElement, tl:Timeline, geometry:JacketGeometry,
  changed:string[], limit:number, edited:boolean) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-50,50,50,-50,.1,1000);
  const light=new THREE.DirectionalLight(0xffffff,2.5);
  light.position.set(50,80,100);
  scene.add(new THREE.HemisphereLight(0xffffff,0xc9dae4,1.65),light);
  const theme={...style,lines:{...style.lines,edges:false},palette:{...style.palette,
    steel:edited?"#15877e":"#58768b",mudmat:edited?"#28746d":"#58768b",accent:"#e2932b"}};
  const m=createMaterials(theme);
  const actor=Object.values(tl.actors).find((a):a is JacketActor=>a.asset==="structure.jacket")!;
  const jacket=buildJacket(actor,theme,m,geometry);
  scene.add(jacket);
  for (const id of changed) {
    const mesh=jacket.getObjectByName(id);
    if (mesh instanceof THREE.Mesh) mesh.material=m.mat(edited?"#f28c28":"#ad794a");
  }
  const box=(x:number,y:number,z:number,color:string)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(x,y,z),m.mat(color));
    scene.add(mesh);
    return mesh;
  };
  const vessel=Object.values(tl.actors).find(a=>a.asset==="vessel.cargo-barge");
  const deck=vessel ? box(vessel.params.loa,3,vessel.params.beam,"#8396a5") : undefined;
  const hook=box(1.55,2.5,1.4,"#e8a121");
  const cable=box(.14,100,.14,"#304351");
  const ropes=Array.from({length:4},()=>{
    const rope=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,1,8),m.mat("#285684"));
    scene.add(rope);
    return rope;
  });
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(5000,5000),new THREE.MeshBasicMaterial({
    color:0x61b3ce,transparent:true,opacity:.24,side:THREE.DoubleSide,depthWrite:false,
  }));
  sea.rotation.x=-Math.PI/2;
  const bottom=box(5000,1,5000,"#cfcbbe");
  bottom.position.y=-tl.site.waterDepth-.5;
  const grid=new THREE.GridHelper(600,60,0x769baf,0x9ac5d1);
  grid.material.transparent=true;
  grid.material.opacity=.32;
  grid.material.depthWrite=false;
  scene.add(sea,grid);
  const up=new THREE.Vector3(0,1,0), delta=new THREE.Vector3();
  const target=new THREE.Vector3(), distance=geometry.height+geometry.slingLength;
  return {
    apply(state:SceneState,reference:SceneState,az:number,el:number) {
      const {clientWidth:w,clientHeight:h}=canvas;
      if (!w||!h) return;
      if (canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))
        renderer.setSize(w,h,false);
      const load=Object.values(state.loads)[0]!, base=Object.values(reference.loads)[0]!.base;
      const rig=Object.values(state.rigging)[0]!, barge=Object.values(state.barges)[0];
      jacket.position.copy(load.base);
      jacket.quaternion.fromArray(load.pose!.rotation);
      if (deck && barge && vessel) {
        deck.position.set(barge.x,vessel.params.freeboard-1.5,barge.z);
        deck.rotation.y=barge.heading*Math.PI/180;
      }
      hook.position.copy(rig.hook).y+=1.25;
      cable.position.copy(rig.hook).y+=52;
      ropes.forEach((rope,i)=>{
        const end=rig.ends[i]!;
        delta.copy(rig.hook).sub(end);
        rope.position.copy(end).addScaledVector(delta,.5);
        rope.scale.y=delta.length();
        rope.quaternion.setFromUnitVectors(up,delta.normalize());
        const t=load.pose!.tensions[i]!;
        rope.material=m.mat(t>limit?"#cf4d1b":t>0?"#245b96":"#8895a1");
      });
      const half=Math.max(.61*distance,.86*Math.hypot(...geometry.baseBay)*h/w);
      camera.top=half;camera.bottom=-half;
      camera.right=half*w/h;camera.left=-camera.right;
      target.set(base.x,base.y+distance*.45,base.z);
      camera.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
        .multiplyScalar(250).add(target);
      camera.lookAt(target);camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      const pixelsPerMetre = Math.cos(el)*h/(2*half);
      return {pixelsPerMetre, seaY:h/2+target.y*pixelsPerMetre};
    },
    dispose(){
      scene.traverse(o=>{
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          for(const mat of [o.material].flat()) mat.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
