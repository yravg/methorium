import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { compile, evaluate, type Vec3 } from "../src/core";
import { createEngineeringOverlay } from "../src/render/engineeringOverlay";
import { createSceneView } from "../src/render/scene";
import { engineeringIsometric } from "../src/render/styles";
import { parsed, rawSample } from "./helpers";

const cad = {
  recipe: { baseBay: [22, 22], legDiameter: 1.6, mudmat: 6 },
  liftPoints: [[-6, -6], [6, -6], [6, 6], [-6, 6]].map(([x, z]) => ({ x: x!, y: 44, z: z! })),
};
const sim = {
  method: "analytical" as const, settings: { yieldMPa: 200, slingLimit: 450 },
  stressMPa: [8, 100, -160, 200], tensions: [500, 450, 250, 375],
};

function fixture(raw = rawSample()) {
  const timeline = compile(parsed(raw)).timeline;
  const view = createSceneView(timeline, engineeringIsometric);
  const original = [...view.scene.children];
  const overlay = createEngineeringOverlay(view, cad, sim);
  const root = view.scene.children.find(child => !original.includes(child))!;
  const slew = timeline.steps.find(step => step.id === "s5")!;
  const mid = (slew.motionStart + slew.motionEnd) / 2;
  function show(time: number, mode: Parameters<typeof overlay.apply>[1]) {
    const state = evaluate(timeline, time);
    view.apply(state);
    overlay.apply(state, mode);
    root.updateMatrixWorld();
    const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
    root.traverseVisible(child => { if (child instanceof THREE.Mesh) meshes.push(child); });
    return { state, meshes };
  }
  const attached = timeline.steps.find(step => step.id === "s2")!.motionEnd;
  const landed = timeline.steps.find(step => step.id === "s8")!.motionEnd;
  return { view, overlay, original, root, mid, show, attached, landed, end: timeline.duration };
}

function close(actual: THREE.Vector3, expected: Vec3) {
  expect(actual.distanceTo(expected)).toBeLessThan(1e-5);
}

it("colors just the four battered legs by absolute axial stress / yield in CAD order, even during slew", () => {
  const { show, mid } = fixture();
  const { meshes, state } = show(mid, "stress");
  expect(meshes.map(m => m.material.color.getHexString())).toEqual(["007565", "1967d2", "d97706", "c62828"]);
  const load = state.loads.jacket!;
  meshes.forEach((leg, i) => {
    const box = new THREE.Box3().setFromBufferAttribute(leg.geometry.getAttribute("position") as THREE.BufferAttribute);
    const top = new THREE.Vector3(0, box.max.y, 0).applyMatrix4(leg.matrixWorld);
    close(top, load.liftPoints[[1, 0, 3, 2][i]!]!);
    const foot = new THREE.Vector3(0, box.min.y, 0).applyMatrix4(leg.matrixWorld);
    const p = cad.liftPoints[i]!;
    close(foot, new THREE.Vector3(Math.sign(p.x) * 11, 0, Math.sign(p.z) * 11)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), load.yaw * Math.PI / 180).add(load.base));
  });
});

it("points along actual sling ends toward the hook, scaling length and checking limit per corresponding CAD leg", () => {
  const { show, mid } = fixture();
  for (const time of [mid, mid + 1, mid]) {
    const { meshes, state } = show(time, "forces");
    const sling = state.rigging.slings!;
    expect(meshes).toHaveLength(4);
    meshes.forEach((arrow, i) => {
      const start = sling.ends[[1, 0, 3, 2][i]!]!;
      const vector = new THREE.Vector3().copy(sling.hook).sub(start);
      close(arrow.getWorldPosition(new THREE.Vector3()), start);
      close(new THREE.Vector3(0, 1, 0).transformDirection(arrow.matrixWorld), vector.normalize());
      expect(arrow.scale.y / meshes[0]!.scale.y).toBeCloseTo(sim.tensions[i]! / 500);
      expect(arrow.material.color.getHexString()).toBe(i === 0 ? "c62828" : "1967d2");
    });
  }
});

it.each(["stress", "forces"] as const)("clears %s on reverse seek, landing and off", mode => {
  const { show, mid, end, attached, landed } = fixture();
  for (const time of [landed, attached]) {
    expect(show(mid, mode).meshes).toHaveLength(4);
    const held = show(time, mode);
    expect(held.state.rigging.slings!.mode).toBe("load");
    expect(held.meshes).toHaveLength(0);
  }
  expect(show(mid, mode).meshes).toHaveLength(4);
  expect(show(0, mode).meshes).toHaveLength(0);
  expect(show(mid, mode).meshes).toHaveLength(4);
  expect(show(end, mode).meshes).toHaveLength(0);
  expect(show(mid, mode).meshes).toHaveLength(4);
  expect(show(mid, "off").meshes).toHaveLength(0);
});

it("uses the real deck, load and rotated site target, not hard-coded sample extents", () => {
  const raw = rawSample();
  raw.actors.barge.params.loa = 104;
  raw.site.target = { x: -96, z: 4, heading: 30 };
  const { show, mid } = fixture(raw);
  for (const time of [mid, 0]) {
    const { state, meshes } = show(time, "plan");
    expect(meshes).toHaveLength(3);
    const bounds = (hex: string) => new THREE.Box3().setFromObject(meshes.find(m => m.material.color.getHexString() === hex)!);
    const deck = bounds("1967d2");
    expect(deck.max.x - deck.min.x).toBeCloseTo(104);
    close(deck.getCenter(new THREE.Vector3()), { ...state.barges.barge!, y: 5 });
    close(bounds("d97706").getCenter(new THREE.Vector3()), state.loads.jacket!.base);
    const target = bounds("007565");
    close(target.getCenter(new THREE.Vector3()), { x: -96, y: -37.85, z: 4 });
    expect(target.max.x - target.min.x).toBeCloseTo(28 * (Math.sqrt(3) + 1) / 2);
  }
});

it("keeps buffers across scrubs and disposes only owned geometry and materials once", () => {
  const { overlay, root, view, original, show, mid } = fixture();
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  root.traverse(o => { if (o instanceof THREE.Mesh) { resources.add(o.geometry); resources.add(o.material); } });
  const spies = [...resources].map(resource => vi.spyOn(resource, "dispose"));
  const previous = show(mid, "stress").meshes;
  for (const mode of ["plan", "forces", "off", "stress"] as const) show(mid, mode);
  show(mid, "stress").meshes.forEach((m, i) => expect(m).toBe(previous[i]));
  overlay.dispose();
  overlay.dispose();
  expect(view.scene.children).toEqual(original);
  for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
});

it('keeps a static truss field off the landed jacket and moves visible sketch edges with the deck',()=>{
  const timeline=compile(parsed(rawSample())).timeline;
  const view=createSceneView(timeline,engineeringIsometric);
  const overlay=createEngineeringOverlay(view,cad,sim,{deckLines:[0,0,0,2,0,2],members:[{a:{x:-11,y:0,z:-11},b:cad.liftPoints[0]!,stressMPa:5.9}]});
  const field=view.scene.getObjectByName('Static axial field')!;
  const drawing=view.scene.getObjectByName('Deck sketch')!;
  const step=timeline.steps.find(s=>s.id==='s5')!;
  const state=evaluate(timeline,step.motionStart);
  overlay.apply(state,'fea');expect(field.parent?.visible).toBe(true);
  overlay.apply(evaluate(timeline,timeline.duration),'fea');expect(field.parent?.visible).toBe(false);
  overlay.apply(state,'plan');expect(drawing.parent?.position.z).toBeCloseTo(state.barges.barge!.z);
  overlay.dispose();expect(view.scene.getObjectByName('Deck sketch')).toBeUndefined();
});
