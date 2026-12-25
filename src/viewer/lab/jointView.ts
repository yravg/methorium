/// <reference types="vite/client" />
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { checkSurface, contours, nearestVertex, positionAt, type JointSurface, type Case } from './jointViewData';
import { contourMaterial, drawing, ramp } from './jointViewRender';
import './jointView.css';

export type { JointSurface } from './jointViewData';
const pretty = (v: number, digits = 4) => Number(v.toPrecision(digits)).toString();
function step(value: number) {
  const p = 10 ** Math.floor(Math.log10(value));
  return p * (value >= p*5 ? 5 : value >= p*2 ? 2 : 1);
}
const button = (name: string, text: string, title: string) =>
  `<button type="button" data-jv="${name}" title="${title}">${text}</button>`;

function panel(scale: number) {
  return `<div class="jv-tools" role="group" aria-label="Contour and camera controls">
    <div>${button('stress','Stress','von Mises stress')}${button('displacement','Displacement','Displacement magnitude')}
    ${button('mesh','Mesh','Show surface triangles')}${button('deform',`Deform ×${pretty(scale)}`,'Amplify displacements for display only')}</div>
    <div>${button('weld','Weld detail','Frame weld region')}${button('pan','Pan','Drag to pan instead of orbit')}
    ${button('out','−','Zoom out')}${button('fit','Fit','Reset camera and fit surface')}${button('in','+','Zoom in')}</div></div>
    <div class="jv-stage" tabindex="0" role="group" aria-label="Joint surface. Click a face to probe its nearest vertex. Arrow keys orbit, Shift and arrows pan. Plus or minus zoom, F fits, Escape clears.">
      <svg class="jv-axes" viewBox="-36 -36 72 72" aria-hidden="true"></svg>
      <div class="jv-scale"></div><i class="jv-pin" hidden></i>
    </div>
    <div class="jv-key">
      <div class="jv-title"></div>${button('min','Min','Probe minimum vertex')}
      <div class="jv-range"><div><em hidden></em></div><span></span></div>${button('max','Max','Probe maximum vertex')}
    </div>
    <div class="jv-info" role="status"></div>`;
}

export function mountJoint(host: HTMLElement, data: JointSurface, caseId: Case): () => void {
  const root = document.createElement('div');
  root.className = 'joint-view';
  host.append(root);
  if (!checkSurface(data, caseId)) {
    root.setAttribute('role','alert');
    root.textContent = 'Surface unavailable. Check mesh indices and nodal field lengths.';
    return () => root.remove();
  }
  const field = data.fields[caseId];
  const fields = { stress: contours(field,'stress'), displacement: contours(field,'displacement') };
  const maxU = fields.displacement.values[fields.displacement.max]!;
  const geometry = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(data.vertices.flat(), 3);
  const levels = new T.BufferAttribute(new Float32Array(positions.count), 1);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('level', levels);
  geometry.setIndex(data.triangles.flat());
  geometry.computeBoundingSphere();
  const size = geometry.boundingSphere!.radius * 2 || 1;
  // Aim for at most 6% of the original extent at the most displaced vertex.
  const amplification = maxU > 0 ? step(size * .06 * 1000 / maxU) : 1;
  const weld = new Set<number>();
  data.regions.forEach((r,i) => { if (r === 'weld') for (const id of data.triangles[i]!) weld.add(id); });
  root.innerHTML = panel(amplification);
  const get = (q: string) => root.querySelector<HTMLElement>(q)!;
  const control = (key: string) => root.querySelector<HTMLButtonElement>(`[data-jv="${key}"]`)!;
  const pressed = (key: string, active: boolean) => control(key).setAttribute('aria-pressed',String(active));
  const stage = get('.jv-stage'), pin = get('.jv-pin'), info = get('.jv-info');
  control('weld').disabled = !weld.size;
  control('deform').disabled = maxU === 0;
  control('out').setAttribute('aria-label','Zoom out');
  control('in').setAttribute('aria-label','Zoom in');

  const scene = new T.Scene();
  const surface = new T.Mesh(geometry, contourMaterial());
  const wire = new T.Mesh(geometry, new T.MeshBasicMaterial({ color: 0x061b30, wireframe: true, transparent: true, opacity: .36 }));
  wire.visible = false;
  scene.add(surface, wire);
  const camera = new T.OrthographicCamera(-1,1,1,-1, size*.01, size*10);
  camera.up.set(0,0,1);
  camera.position.set(1,-2,.7);
  const controls = new OrbitControls(camera, stage);
  controls.zoomToCursor = true;
  controls.minZoom = .1;
  controls.maxZoom = 200;
  controls.rotateSpeed = .65;
  const events = new AbortController();
  const { signal } = events;
  let mode: keyof typeof fields = 'stress', scale = 0, pan = false;
  let selected = -1, region = '', frame = 0, width = 0, height = 0;
  let metresPerPixel = 1;
  let preset: 'weld' | 'fit' | undefined = weld.size ? 'weld' : 'fit';
  // A user orbit, pan or zoom takes precedence over automatic re-framing on resize.
  function releasePreset() {
    preset = undefined;
    pressed('weld',false);
    pressed('fit',false);
  }
  const view = drawing(stage, scene, camera, geometry, wire, schedule);

  function schedule() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(paint);
  }
  function fit(detail = false) {
    if (!width || !height) return;
    preset = detail ? 'weld' : 'fit';
    pressed('weld',detail);
    pressed('fit',!detail);
    const axis = detail ? new T.Vector3(.85,-1,.46) : new T.Vector3(.56,-1,.38);
    camera.position.copy(axis.normalize()).multiplyScalar(size*3);
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    const bounds = new T.Box3(), v = new T.Vector3();
    const add = (i: number) => bounds.expandByPoint(v.fromBufferAttribute(positions,i).applyMatrix4(camera.matrixWorldInverse));
    if (detail) weld.forEach(add);
    else for (let i = 0; i < positions.count; i++) add(i);
    const span = bounds.getSize(v);
    controls.target.copy(bounds.getCenter(new T.Vector3()).applyMatrix4(camera.matrixWorld));
    camera.position.add(controls.target);
    camera.zoom = 1;
    metresPerPixel = Math.max(span.x / width, span.y / height, size * 1e-7) * (detail ? 1.65 : 1.12);
    project();
  }
  function project() {
    camera.right = width*metresPerPixel/2;
    camera.left = -camera.right;
    camera.top = height*metresPerPixel/2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    controls.update();
    schedule();
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    const old = Math.min(width,height);
    width = w; height = h;
    if (!old || preset) fit(preset === 'weld');
    else { metresPerPixel *= old / Math.min(w,h); project(); }
  }
  function paint() {
    frame = 0;
    if (!width || !height) return;
    camera.updateMatrixWorld();
    view.paint(width,height);
    const unit = metresPerPixel / camera.zoom, length = step(unit * Math.min(100,width*.23));
    const bar = get('.jv-scale');
    bar.style.width = `${length/unit}px`;
    bar.textContent = length < 1 ? `${pretty(length*1000)} mm` : `${pretty(length)} m`;
    get('.jv-axes').innerHTML = ['X','Y','Z'].map((name,i) => {
      const row = camera.matrixWorldInverse.elements;
      const x = row[i*4]!, y = -row[i*4+1]!;
      return `<g fill="${['#b84034','#007565','#255da6'][i]}"><path stroke="currentColor" d="M0 0L${19*x} ${19*y}"/><text x="${26*x}" y="${26*y}">${name}</text></g>`;
    }).join('');
    pin.hidden = selected < 0;
    if (selected >= 0) {
      const point = new T.Vector3().fromBufferAttribute(positions,selected);
      const v = point.clone().project(camera);
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(v.x,v.y),camera);
      const hit = ray.intersectObject(surface,false)[0];
      const behind = !!hit && hit.distance + size*1e-5 < ray.ray.origin.distanceTo(point);
      pin.classList.toggle('jv-behind',behind);
      pin.textContent = behind ? 'Hidden' : '';
      pin.style.left = `${(1+v.x)*50}%`;
      pin.style.top = `${(1-v.y)*50}%`;
    }
  }

  function probe(id: number, label = '') {
    selected = id;
    region = label;
    if (id < 0) {
      info.removeAttribute('title');
      info.innerHTML = '<b>Tap to probe</b><span>Drag to orbit · Pinch or scroll to zoom</span>';
    } else {
      const xyz = data.vertices[id]!.map(x => pretty(x,5)).join(', ');
      const stress = `${pretty(fields.stress.values[id]!,5)} MPa`;
      const disp = `${pretty(fields.displacement.values[id]!,5)} mm`;
      info.innerHTML = `<b>${label} · V${id}</b><span>σᵥ ${stress} · |u| ${disp}</span><span>XYZ₀ (${xyz}) m</span>`;
      info.title = `Surface vertex ${id} (zero-based), undeformed XYZ in metres. Displacement components: ${field.displacementMm[id]!.join(', ')} mm`;
    }
    markScale();
    schedule();
  }
  function inspect(event: PointerEvent) {
    const rect = stage.getBoundingClientRect();
    const pointer = new T.Vector2((event.clientX-rect.left)*2/rect.width-1, 1-(event.clientY-rect.top)*2/rect.height);
    const ray = new T.Raycaster();
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer,camera);
    const hit = ray.intersectObject(surface,false)[0];
    if (hit?.faceIndex == null) return probe(-1);
    probe(nearestVertex(data,caseId,hit.faceIndex,scale,hit.point.toArray()),data.regions[hit.faceIndex]!);
  }
  function markScale() {
    const marker = get('.jv-range em');
    const { values, min, max } = fields[mode];
    marker.hidden = selected < 0 || min === max;
    if (!marker.hidden) {
      marker.style.left = ((values[selected]!-values[min]!)/(values[max]!-values[min]!)*100) + '%';
    }
  }
  function updateField() {
    const { values, min, max } = fields[mode];
    const lo = values[min]!, hi = values[max]!, range = hi-lo;
    values.forEach((v,i) => levels.setX(i,range ? (v-lo)/range : 0));
    levels.needsUpdate = true;
    get('.jv-title').textContent = mode === 'stress' ? 'Nodal von Mises · MPa' : 'Nodal |u| · mm';
    control('min').innerHTML = `Min <b>${pretty(lo,5)}</b>`;
    control('max').innerHTML = `Max <b>${pretty(hi,5)}</b>`;
    get('.jv-range div').style.background = range ? `linear-gradient(to right,${ramp.join(',')})` : ramp[0]!;
    get('.jv-range span').innerHTML = range ? [.25,.5,.75].map(t => `<i>${pretty(lo+t*range)}</i>`).join('') : 'Uniform';
    pressed('stress',mode === 'stress');
    pressed('displacement',mode === 'displacement');
    if (region === 'Min' || region === 'Max') probe(-1);
    else markScale();
    schedule();
  }
  function zoom(factor: number) {
    releasePreset();
    camera.zoom = T.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);
    project();
  }
  // Prefer a clear line of sight to the selected extremum. Enclosed surfaces
  // may have none, in which case the dashed marker explicitly says Hidden.
  function reveal(id: number) {
    const point = new T.Vector3().fromBufferAttribute(positions,id);
    const outward = camera.position.clone().sub(controls.target).normalize();
    const ray = new T.Raycaster(point, outward, size*1e-5);
    const obscured = () => ray.intersectObject(surface,false).length > 0;
    const clipped = point.clone().project(camera).toArray().some(n => Math.abs(n) > .93);
    if (obscured()) {
      const candidates = Array.from({ length: 24 }, (_,i) =>
        new T.Vector3().setFromSphericalCoords(1, Math.acos((i+.5)/12-1), i*2.4));
      candidates.sort((a,b) => b.dot(outward)-a.dot(outward));
      for (const direction of candidates) {
        ray.ray.direction.copy(direction);
        if (!obscured()) {
          releasePreset();
          controls.target.copy(point);
          camera.position.copy(point).addScaledVector(direction,3*size);
          controls.update();
          return;
        }
      }
    }
    if (clipped) {
      releasePreset();
      camera.position.sub(controls.target).add(point);
      controls.target.copy(point);
      controls.update();
    }
  }
  function action(name: string) {
    switch (name) {
      case 'stress': case 'displacement': mode = name; updateField(); break;
      case 'weld': case 'fit': fit(name === 'weld'); break;
      case 'in': case 'out': zoom(name === 'in' ? 1.3 : 1/1.3); break;
      case 'min': case 'max': {
        const id = fields[mode][name];
        reveal(id);
        probe(id,name === 'min' ? 'Min' : 'Max');
        break;
      }
      case 'mesh': wire.visible = !wire.visible; pressed(name,wire.visible); break;
      case 'pan':
        pan = !pan;
        pressed(name,pan);
        controls.mouseButtons.LEFT = pan ? T.MOUSE.PAN : T.MOUSE.ROTATE;
        controls.touches.ONE = pan ? T.TOUCH.PAN : T.TOUCH.ROTATE;
        stage.style.cursor = pan ? 'move' : 'grab';
        break;
      case 'deform':
        scale = scale ? 0 : amplification;
        pressed(name,scale > 0);
        data.vertices.forEach((_,i) => positions.setXYZ(i,...positionAt(data,caseId,i,scale)));
        positions.needsUpdate = true;
        geometry.computeBoundingSphere();
        if (preset) fit(preset === 'weld');
        break;
    }
    schedule();
  }
  let start: PointerEvent | undefined;
  stage.addEventListener('pointerdown', e => { start = e.isPrimary && !e.button ? e : undefined; }, {signal});
  stage.addEventListener('pointermove', e => {
    if (start && Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY) > 4) start = undefined;
  }, {signal});
  stage.addEventListener('pointerup', e => {
    if (start?.pointerId === e.pointerId) inspect(e);
    start = undefined;
  }, {signal});
  stage.addEventListener('pointercancel', () => { start = undefined; }, {signal});
  stage.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (dx || dy) {
      releasePreset();
      if (pan || e.shiftKey) controls.pan(dx*25,dy*25);
      else { controls.rotateLeft(dx*.14); controls.rotateUp(dy*.14); }
    } else if (e.key === 'Escape') probe(-1);
    else if (e.key === 'f') fit();
    else if (['=','+','-'].includes(e.key)) zoom(e.key === '-' ? 1/1.3 : 1.3);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, {signal});
  for (const b of root.querySelectorAll('button')) b.addEventListener('click', () => action(b.dataset.jv!), {signal});
  for (const name of ['pan','mesh','deform']) pressed(name,false);
  let navigating = false;
  function begin() { navigating = true; }
  function end() { navigating = false; }
  function changed() {
    if (navigating) releasePreset();
    schedule();
  }
  controls.addEventListener('start',begin);
  controls.addEventListener('end',end);
  controls.addEventListener('change',changed);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  probe(-1);
  updateField();
  resize();
  return () => {
    if (signal.aborted) return;
    events.abort();
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.removeEventListener('start',begin);
    controls.removeEventListener('end',end);
    controls.removeEventListener('change',changed);
    controls.dispose();
    scene.clear();
    geometry.dispose();
    surface.material.dispose();
    wire.material.dispose();
    view.dispose();
    root.remove();
  };
}
