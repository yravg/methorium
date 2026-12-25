import * as T from 'three';

// Linear interpolation in display space, shared by the legend and both renderers.
export const ramp = ['#22396e','#205ea1','#148bc0','#0db4b1','#87d58c','#f3df65','#ff9a39','#e9512e','#a71537'];
const rgb = ramp.map(hex => new T.Color().setStyle(hex, T.LinearSRGBColorSpace));

export function contourMaterial() {
  return new T.ShaderMaterial({
    uniforms: { ramp: { value: rgb } }, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: `attribute float level; varying float v; varying vec3 p;
      void main(){
        v = level;
        vec4 view = modelViewMatrix * vec4(position, 1.);
        p = view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `uniform vec3 ramp[${ramp.length}]; varying float v; varying vec3 p;
      void main(){
        float t = clamp(v,0.,1.) * ${ramp.length - 1}.;
        int i = min(int(t), ${ramp.length - 2});
        vec3 c = mix(ramp[i], ramp[i+1], t - float(i));
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        gl_FragColor = vec4(c * (.86 + .14 * abs(n.z)), 1.);
      }`,
  });
}

/** WebGL-disabled clients retain the same orthographic projection, picking and controls.
 * Depth test each pixel: sorting face centres is not reliable across the saddle. */
export function raster(ctx: CanvasRenderingContext2D, camera: T.Camera, g: T.BufferGeometry, mesh: boolean) {
  const { width: w, height: h } = ctx.canvas;
  const image = ctx.createImageData(w, h), depth = new Float32Array(w*h).fill(Infinity);
  const position = g.getAttribute('position'), level = g.getAttribute('level'), index = g.index!;
  const points = Array.from({ length: position.count }, (_, i) => {
    const p = new T.Vector3().fromBufferAttribute(position, i).project(camera);
    return p.set((p.x+1)*w/2, (1-p.y)*h/2, p.z);
  });
  for (let f = 0; f < index.count; f += 3) {
    const i = index.getX(f), j = index.getX(f+1), k = index.getX(f+2);
    const a = points[i]!, b = points[j]!, c = points[k]!;
    const bx = b.x-a.x, by = b.y-a.y, cx = c.x-a.x, cy = c.y-a.y;
    const det = bx*cy-by*cx;
    if (!det) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a.x,b.x,c.x))), x1 = Math.min(w, Math.ceil(Math.max(a.x,b.x,c.x)));
    const y0 = Math.max(0, Math.floor(Math.min(a.y,b.y,c.y))), y1 = Math.min(h, Math.ceil(Math.max(a.y,b.y,c.y)));
    const edge = mesh ? 0.48 / Math.abs(det) : 0;
    const uEdge = edge*Math.hypot(cx,cy), vEdge = edge*Math.hypot(bx,by), sEdge = edge*Math.hypot(cx-bx,cy-by);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const u = ((x+.5-a.x)*cy-(y+.5-a.y)*cx)/det, v = ((y+.5-a.y)*bx-(x+.5-a.x)*by)/det, s = 1-u-v;
      if (u < 0 || v < 0 || s < 0) continue;
      const z = s*a.z + u*b.z + v*c.z, p = y*w+x;
      if (z >= depth[p]! || Math.abs(z) > 1) continue;
      depth[p] = z;
      const t = (s*level.getX(i) + u*level.getX(j) + v*level.getX(k))*(rgb.length-1);
      const slot = Math.min(Math.floor(t), rgb.length-2), lo = rgb[slot]!, hi = rgb[slot+1]!;
      const shade = u < uEdge || v < vEdge || s < sEdge ? 155 : 255;
      image.data[p*4] = shade * (lo.r + (hi.r-lo.r)*(t-slot));
      image.data[p*4+1] = shade * (lo.g + (hi.g-lo.g)*(t-slot));
      image.data[p*4+2] = shade * (lo.b + (hi.b-lo.b)*(t-slot));
      image.data[p*4+3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function drawing(stage: HTMLElement, scene: T.Scene, camera: T.Camera, geometry: T.BufferGeometry,
  wire: T.Mesh, schedule: () => void) {
  const canvas = document.createElement('canvas');
  const backup = document.createElement('canvas');
  let gl: T.WebGLRenderer | undefined;
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (context) gl = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  } catch { /* WebGL capability checks alone cannot guarantee renderer creation. */ }
  function swap() {
    const available = gl && !gl.getContext().isContextLost();
    canvas.hidden = !available;
    backup.hidden = !!available;
    stage.classList.toggle('jv-software', !available);
    schedule();
  }
  stage.prepend(canvas, backup);
  canvas.addEventListener('webglcontextlost', swap);
  canvas.addEventListener('webglcontextrestored', swap);
  swap();
  return {
    paint(w: number, h: number) {
      if (gl && !canvas.hidden) {
        const dpr = Math.min(2, window.devicePixelRatio);
        if (canvas.width !== Math.floor(w*dpr) || canvas.height !== Math.floor(h*dpr)) {
          gl.setDrawingBufferSize(w,h,dpr);
        }
        gl.render(scene, camera);
      } else {
        backup.width = w;
        backup.height = h;
        const ctx = backup.getContext('2d');
        if (ctx) raster(ctx, camera, geometry, wire.visible);
        else stage.textContent = 'A canvas-capable browser is required to display this surface.';
      }
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', swap);
      canvas.removeEventListener('webglcontextrestored', swap);
      gl?.dispose();
      gl?.forceContextLoss();
    },
  };
}
