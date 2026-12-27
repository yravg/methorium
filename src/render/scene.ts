import type { JacketGeometry } from "./assets";
import * as THREE from "three";
import type { SceneState, Timeline } from "../core";
import { evaluate } from "../core";
import { buildBarge, buildCraneVessel, buildEnvironment, buildJacket, createMaterials, type CraneVesselObject } from "./assets";
import type { Style } from "./styles";

/** Builds the three.js scene for a Timeline once; `apply` moves objects to a SceneState. No procedure logic here. */
export interface SceneView {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  apply(state: SceneState): void;
  resize(width: number, height: number): void;
  anchors(): Record<string, THREE.Vector3>;
}

const ENV_EXTENT = 400;

export function createSceneView(tl: Timeline, style: Style, geometry?: JacketGeometry): SceneView {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(style.palette.background);
  const m = createMaterials(style);

  scene.add(new THREE.AmbientLight(style.light.color, style.light.ambient));
  if (style.light.key > 0) {
    const key = new THREE.DirectionalLight(style.light.color, style.light.key);
    key.position.set(-120, 200, 80);
    scene.add(key);
  }

  scene.add(buildEnvironment(tl, style, m, ENV_EXTENT));

  const cranes: Record<string, CraneVesselObject> = {};
  const barges: Record<string, THREE.Group> = {};
  const loads: Record<string, THREE.Group> = {};
  const slings: Record<string, THREE.LineSegments> = {};

  for (const [id, a] of Object.entries(tl.actors)) {
    if (a.asset === "vessel.crane-vessel") {
      const c = buildCraneVessel(a, style, m);
      scene.add(c.root, c.revolving);
      cranes[id] = c;
    } else if (a.asset === "vessel.cargo-barge") {
      barges[id] = buildBarge(a, style, m);
      scene.add(barges[id]);
    } else if (a.asset === "structure.jacket") {
      loads[id] = buildJacket(a, style, m, geometry);
      scene.add(loads[id]);
    } else if (a.asset === "rigging.sling-4") {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
      const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: style.palette.rigging }));
      ls.frustumCulled = false;
      slings[id] = ls;
      scene.add(ls);
    }
  }

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const az = (style.camera.azimuth * Math.PI) / 180;
  const el = (style.camera.elevation * Math.PI) / 180;
  const centre = sceneCentre(tl);
  const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az));
  camera.position.copy(centre).addScaledVector(dir, 1500);
  camera.up.set(0, 1, 0);
  camera.lookAt(centre);
  camera.updateMatrixWorld();
  const extent = framingExtent(tl, camera);

  const anchorPts: Record<string, THREE.Vector3> = {};

  function apply(s: SceneState): void {
    for (const [id, c] of Object.entries(cranes)) {
      const cs = s.cranes[id];
      if (!cs) continue;
      c.revolving.rotation.y = (cs.slew * Math.PI) / 180;
      const hookLocal = new THREE.Vector3(c.tipLocal.x, cs.hookElevation, 0);
      c.hook.position.copy(hookLocal).setY(cs.hookElevation + 1.6);
      const pos = c.wire.geometry.getAttribute("position") as THREE.BufferAttribute;
      pos.setXYZ(0, c.tipLocal.x, c.tipLocal.y, 0);
      pos.setXYZ(1, hookLocal.x, cs.hookElevation + 3.2, 0);
      pos.needsUpdate = true;
      anchorPts[id] = new THREE.Vector3(c.root.position.x + 40, 18, c.root.position.z);
    }
    for (const [id, g] of Object.entries(barges)) {
      const b = s.barges[id];
      if (!b) continue;
      g.position.set(b.x, 0, b.z);
      anchorPts[id] = new THREE.Vector3(b.x + 30, 8, b.z);
    }
    for (const [id, g] of Object.entries(loads)) {
      const l = s.loads[id];
      if (!l) continue;
      g.position.set(l.base.x, l.base.y, l.base.z);
      if (l.pose) g.quaternion.fromArray(l.pose.rotation);
      else g.rotation.y = (l.yaw * Math.PI) / 180;
      anchorPts[id] = new THREE.Vector3(l.base.x, l.base.y + 30, l.base.z);
    }
    for (const [id, ls] of Object.entries(slings)) {
      const r = s.rigging[id];
      if (!r) continue;
      const pos = ls.geometry.getAttribute("position") as THREE.BufferAttribute;
      r.ends.forEach((e, i) => {
        pos.setXYZ(i * 2, r.hook.x, r.hook.y, r.hook.z);
        pos.setXYZ(i * 2 + 1, e.x, e.y, e.z);
      });
      pos.needsUpdate = true;
    }
  }

  function resize(width: number, height: number): void {
    const aspect = width / height;
    const halfH = Math.max(extent.halfH, extent.halfW / aspect) * style.camera.margin;
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.top = halfH + extent.offsetY;
    camera.bottom = -halfH + extent.offsetY;
    camera.left += extent.offsetX;
    camera.right += extent.offsetX;
    camera.updateProjectionMatrix();
  }

  apply(evaluate(tl, 0));
  return { scene, camera, apply, resize, anchors: () => anchorPts };
}

function sceneCentre(tl: Timeline): THREE.Vector3 {
  return new THREE.Vector3(tl.site.target.x / 2, 0, tl.site.target.z / 2 - 40);
}

/** Camera-space extents of every place the timeline goes, so framing is fixed for the whole film. */
function framingExtent(tl: Timeline, camera: THREE.OrthographicCamera) {
  const pts: THREE.Vector3[] = [];
  const n = 120;
  for (let i = 0; i <= n; i++) {
    const s = evaluate(tl, (tl.duration * i) / n);
    for (const [id, b] of Object.entries(s.barges)) {
      const a = tl.actors[id];
      const h = a?.asset === "vessel.cargo-barge" ? a.params.loa / 2 : 0;
      const w = a?.asset === "vessel.cargo-barge" ? a.params.beam / 2 : 0;
      for (const [dx, dz] of [[h, w], [-h, w], [h, -w], [-h, -w]] as const) pts.push(new THREE.Vector3(b.x + dx, 0, b.z + dz));
    }
    for (const l of Object.values(s.loads)) pts.push(new THREE.Vector3(l.base.x, l.base.y, l.base.z));
    for (const c of Object.values(s.cranes)) pts.push(new THREE.Vector3(c.hook.x, c.hook.y, c.hook.z));
  }
  for (const a of Object.values(tl.actors)) {
    if (a.asset === "vessel.crane-vessel") {
      const { x, z } = a.placement;
      const h = a.params.loa / 2;
      const w = a.params.beam / 2;
      for (const [dx, dz] of [[h, w], [-h, w], [h, -w], [-h, -w]] as const) pts.push(new THREE.Vector3(x + dx, 0, z + dz));
      pts.push(new THREE.Vector3(x + a.params.crane.pedestal.x, a.params.crane.boomTipElevation, z));
    }
    if (a.asset === "structure.jacket") {
      for (const p of pts.slice()) pts.push(p.clone().setY(p.y + a.params.height));
    }
  }
  pts.push(new THREE.Vector3(tl.site.target.x, -tl.site.waterDepth, tl.site.target.z));
  const inv = camera.matrixWorldInverse;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    const v = p.clone().applyMatrix4(inv);
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  return { halfW: (maxX - minX) / 2, halfH: (maxY - minY) / 2, offsetX: (maxX + minX) / 2, offsetY: (maxY + minY) / 2 };
}
