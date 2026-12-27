import { Vector3, Quaternion } from "three";
import type { Cad } from "./modelDrawing";

export type Mesh = { vertices: [number, number, number][]; faces: [number, number, number][] };

// The part inset shows the kernel tessellation. Never use its facets for take-off.
export function partMesh(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d")!;
  let points: Vector3[] = [], faces: Mesh["faces"] = [];
  let yaw = 0, pitch = 0, current = "";
  function draw() {
    const w = canvas.width, h = canvas.height;
    context.clearRect(0, 0, w, h);
    if (!points.length) return;
    const verts = points.map(v => v.clone().applyAxisAngle(new Vector3(0,1,0),yaw)
      .applyAxisAngle(new Vector3(1,0,0),pitch));
    const scale = .43 * Math.min(w / Math.max(...verts.map(v => Math.abs(v.x))),
      h / Math.max(...verts.map(v => Math.abs(v.y))));
    const depth = (face: number[]) => face.reduce((z,i) => z + verts[i]!.z, 0);
    for (const face of [...faces].sort((a,b) => depth(a) - depth(b))) {
      const [a,b,c] = face.map(i => verts[i]!) as [Vector3,Vector3,Vector3];
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const light = normal.dot(new Vector3(-.32,.7,.6));
      context.fillStyle = context.strokeStyle = `hsl(184 37% ${40 + light * 29}%)`;
      context.beginPath();
      for (const v of [a,b,c]) context.lineTo(w/2 + scale*v.x, h/2 - scale*v.y);
      context.closePath();
      context.fill();
      context.stroke();
    }
  }
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw += e.movementX * .012;
    pitch += e.movementY * .012;
    draw();
  };
  return (mesh: Mesh | undefined, cad: Cad, id: string) => {
    if (!mesh) { points = []; draw(); return; }
    const m = cad.members.find(t => t.id === id);
    const rotation = new Quaternion();
    if (m) rotation.setFromUnitVectors(new Vector3(m.b.x-m.a.x, m.a.z-m.b.z, m.b.y-m.a.y).normalize(),new Vector3(0,0,1));
    if (id !== current) {
      current = id;
      yaw = m ? .2 : .38;
      pitch = m ? -.045 : .99;
    }
    points = mesh.vertices.map(p => new Vector3(...p));
    const center = points.reduce((a,v) => a.add(v), new Vector3()).divideScalar(points.length);
    for (const v of points) v.sub(center).applyQuaternion(rotation);
    faces = mesh.faces;
    draw();
  };
}
