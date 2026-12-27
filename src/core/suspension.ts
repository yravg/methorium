import type { Vec3 } from "./geometry";

// Rust supplies the depth samples. Only interpolate the verified table here.
export type Suspension = {
  radius:number;
  samples:{depth:number;rx:number;rz:number;tensions:number[]}[];
};
export type Pose = { tiltDeg:number; rotation:[number,number,number,number]; tensions:number[] };

export function poseAt({samples,radius}:Suspension,yaw:number,baseY:number,clearance:number,held:boolean):Pose {
  const depth=-baseY;
  let j=1;
  while (j<samples.length-1 && samples[j]!.depth<depth) j++;
  const a=samples[j-1]!, b=samples[j]!;
  const clamp=(v:number)=>Math.max(0,Math.min(1,v));
  const u=clamp((depth-a.depth)/(b.depth-a.depth));
  const mix=(v:number,w:number)=>v+(w-v)*u;
  const x=mix(a.rx,b.rx), z=mix(a.rz,b.rz);
  const full=Math.hypot(x,z);
  const f=held ? clamp(clearance/Math.max(1,1.5*radius*full)) : 0;
  const angle=full*f*f*(3-2*f);
  const s=Math.sin(yaw*Math.PI/360), c=Math.cos(yaw*Math.PI/360);
  const k=full ? Math.sin(angle/2)/full : 0, w=Math.cos(angle/2);
  return {
    tiltDeg:angle*180/Math.PI,
    rotation:[k*(c*x+s*z),s*w,k*(c*z-s*x),c*w],
    tensions:a.tensions.map((v,i)=>held ? mix(v,b.tensions[i]!) : 0),
  };
}

export function transform(origin:Vec3,pose:Pose,p:Vec3):Vec3 {
  const [x,y,z,w]=pose.rotation;
  const a=2*(y*p.z-z*p.y), b=2*(z*p.x-x*p.z), c=2*(x*p.y-y*p.x);
  return {
    x:origin.x+(p.x+w*a+y*c-z*b),
    y:origin.y+(p.y+w*b+z*a-x*c),
    z:origin.z+(p.z+w*c+x*b-y*a),
  };
}
