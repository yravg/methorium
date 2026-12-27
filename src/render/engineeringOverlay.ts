import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { degToRad, type SceneState, type Vec3 } from "../core";
import type { SceneView } from "./scene";

export type EngineeringMode = "off" | "stress" | "forces" | "plan" | "fea";
type Cad = {
  plates?: {side:number}[];
  recipe: { baseBay: readonly number[]; legDiameter: number; mudmat: number };
  liftPoints: readonly Vec3[];
};
type Sim = {
  method: "analytical";
  settings: { yieldMPa: number; slingLimit: number };
  stressMPa: readonly number[];
  tensions: readonly number[];
};

const teal = 0x007565, blue = 0x1967d2, amber = 0xd97706, red = 0xc62828;
const ink = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
const up = new THREE.Vector3(0, 1, 0);

function stressColor(ratio: number) {
  return ratio >= 1 ? red : ratio >= 0.8 ? amber : ratio >= 0.5 ? blue : teal;
}

function rectangle(w: number, d: number, x = 0, z = 0) {
  const l = x - w / 2, r = x + w / 2, a = z - d / 2, b = z + d / 2;
  return [l, 0, a, r, 0, a, r, 0, a, r, 0, b, r, 0, b, l, 0, b, l, 0, b, l, 0, a];
}

function outline(name: string, color: number, segments: number[]) {
  const material = new LineMaterial({ ...ink, color });
  material.linewidth = 2.5;
  const lines = new LineSegments2(new LineSegmentsGeometry().setPositions(segments), material);
  lines.name = name;
  return lines;
}

// SceneState carries the barge pose but not its dimensions or the Site. Read the
// single-hull barge and the closed target line built by assets.ts once, read-only.
function siteLayout(scene: THREE.Scene, plan: THREE.Group) {
  let deck: LineSegments2 | undefined;
  for (const group of scene.children) {
    if (!(group instanceof THREE.Group)) continue;
    const hull = group.children[0];
    if (group.children.length === 1 && hull instanceof THREE.Mesh && hull.geometry instanceof THREE.BoxGeometry) {
      const { width, depth, height } = hull.geometry.parameters;
      deck = outline("Deck", blue, [
        ...rectangle(width, depth), -width / 2, 0, 0, width / 2, 0, 0, 0, 0, -depth / 2, 0, 0, depth / 2,
      ]);
      deck.position.y = hull.position.y + height / 2;
      plan.add(deck);
    }
    for (const line of group.children) {
      if (!(line instanceof THREE.Line) || line instanceof THREE.LineSegments) continue;
      const points = line.geometry.getAttribute("position");
      if (points.count !== 5) continue;
      const corners = Array.from({ length: 5 }, (_, i) => new THREE.Vector3().fromBufferAttribute(points, i));
      if (!corners[0]!.equals(corners[4]!)) continue;
      const segments = corners.slice(0, 4).flatMap((p, i) => [...p.toArray(), ...corners[i + 1]!.toArray()]);
      const { x, y, z } = corners[0]!.clone().lerp(corners[2]!, 0.5);
      plan.add(outline("Target", teal, [...segments, x - 3, y, z, x + 3, y, z, x, y, z - 3, x, y, z + 3]));
    }
  }
  return deck;
}

/** Analytical, per-leg lift case only. No stress interpolation or load history. */
export type FieldData={deckLines?:number[];members?:{a:Vec3;b:Vec3;stressMPa:number}[]};
export function createEngineeringOverlay(view: SceneView, cad: Cad, sim: Sim, data:FieldData={}) {
  const root = new THREE.Group(), stress = new THREE.Group(), forces = new THREE.Group(), plan = new THREE.Group();
  root.name = "Engineering diagnostics";
  root.visible = false;
  root.add(stress, forces, plan);
  const deck = siteLayout(view.scene, plan);
  if(deck && data.deckLines?.length)deck.add(outline('Deck sketch',0x9436b6,data.deckLines));
  const solved=new THREE.Group();
  root.add(solved);
  const members=data.members??[];
  const peak=Math.max(0,...members.map(m=>Math.abs(m.stressMPa)));
  for(const {a,b,stressMPa} of members){
    const ratio=peak?Math.abs(stressMPa)/peak:0;
    const color=new THREE.Color().setHSL(0.62*(1-ratio),0.83,0.48);
    const member=outline('Static axial field',color.getHex(),[a.x,a.y,a.z,b.x,b.y,b.z]);
    member.material.linewidth=4;solved.add(member);
  }
  const { baseBay, mudmat, legDiameter } = cad.recipe;
  const feet = cad.liftPoints.map(p => new THREE.Vector3(Math.sign(p.x) * baseBay[0]! / 2, 0, Math.sign(p.z) * baseBay[1]! / 2));
  const footprint = outline("Mudmats", amber, feet.flatMap((p,i) => { const side = cad.plates?.[i]?.side ?? mudmat; return rectangle(side, side, p.x, p.z); }));
  plan.add(footprint);

  const tube = new THREE.CylinderGeometry(legDiameter / 2, legDiameter / 2, 1, 16);
  const arrowShape = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.46, 0), new THREE.Vector2(0.46, 0.75),
    new THREE.Vector2(1.7, 0.75), new THREE.Vector2(0, 1),
  ], 16);
  const arrows = cad.liftPoints.map((p, i) => {
    const ratio = Math.abs(sim.stressMPa[i]!) / sim.settings.yieldMPa;
    const leg = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ ...ink, color: stressColor(ratio) }));
    leg.visible = Number.isFinite(ratio) && sim.settings.yieldMPa > 0;
    leg.name = `Leg ${i + 1}`;
    const axis = new THREE.Vector3().copy(p).sub(feet[i]!);
    leg.position.copy(feet[i]!).addScaledVector(axis, 0.5);
    leg.scale.y = axis.length();
    leg.quaternion.setFromUnitVectors(up, axis.normalize());
    stress.add(leg);
    const color = sim.tensions[i]! > sim.settings.slingLimit ? red : blue;
    const arrow = new THREE.Mesh(arrowShape, new THREE.MeshBasicMaterial({ ...ink, color }));
    arrow.name = `Sling ${i + 1}`;
    forces.add(arrow);
    return arrow;
  });
  // Draw over transparent water even when the hook-supported load is submerged.
  root.traverse(o => { o.renderOrder = 20; });
  view.scene.add(root);

  const orientation=new THREE.Quaternion();
  const maxTension = Math.max(...sim.tensions);
  const direction = new THREE.Vector3(), point = new THREE.Vector3();
  function apply(state: SceneState, mode: EngineeringMode) {
    const load = Object.values(state.loads)[0];
    const hoisted = load?.support === "hook" && sim.method === "analytical";
    stress.visible = mode === "stress" && hoisted;
    forces.visible = mode === "forces" && hoisted;
    plan.visible = mode === "plan";
    solved.visible = mode==='fea' && hoisted && members.length>0;
    root.visible = stress.visible || forces.visible || plan.visible || solved.visible;
    if (!root.visible) return;
    if (plan.visible && deck) {
      const barge = Object.values(state.barges)[0];
      deck.visible = !!barge;
      if (barge) {
        deck.position.set(barge.x, deck.position.y, barge.z);
        deck.rotation.y = degToRad(barge.heading);
      }
    }
    footprint.visible = !!load;
    if (!load) return;
    const yaw = degToRad(load.yaw);
    const pose = plan.visible ? footprint : solved.visible ? solved : stress;
    pose.position.copy(load.base);
    if (load.pose) pose.quaternion.fromArray(load.pose.rotation);
    else pose.rotation.y = yaw;
    if (!forces.visible) return;
    const rig = Object.values(state.rigging).find(r => r.mode === "load");
    forces.visible = !!rig && maxTension > 0 && Number.isFinite(maxTension);
    if (!rig || !forces.visible) return;
    arrows.forEach((arrow, i) => {
      // SceneState and CAD use different corner orders. Match in world space.
      point.copy(cad.liftPoints[i]!);
      if (load.pose) point.applyQuaternion(orientation.fromArray(load.pose.rotation));
      else point.applyAxisAngle(up,yaw);
      point.add(load.base);
      const end = rig.ends.find(e => point.distanceToSquared(e) < 1e-8);
      const tension = load.pose?.tensions[i] ?? sim.tensions[i]!;
      arrow.material.color.setHex(tension > sim.settings.slingLimit ? red : blue);
      arrow.visible = !!end && tension > 0;
      if (!end || !arrow.visible) return;
      direction.copy(rig.hook).sub(end);
      arrow.position.copy(end);
      arrow.scale.y = direction.length() * 0.82 * tension / maxTension;
      arrow.quaternion.setFromUnitVectors(up, direction.normalize());
    });
  }

  function dispose() {
    if (!root.children.length) return;
    root.removeFromParent();
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material.dispose();
      if (o instanceof LineSegments2) o.geometry.dispose();
    });
    root.clear();
    tube.dispose();
    arrowShape.dispose();
  }
  return { apply, dispose };
}
