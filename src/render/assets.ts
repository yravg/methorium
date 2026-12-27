import type { Cad, Recipe } from '../../packages/cad-core';
import * as THREE from "three";
import type { CargoBargeActor, CraneVesselActor, JacketActor, Timeline } from "../core";
import { planDirection } from "../core";
import type { Style } from "./styles";

/** Parametric asset builders: three.js objects from typed actor params and a Style. No model files. */

export interface Materials {
  mat(color: string): THREE.Material;
  edges(obj: THREE.Mesh): void;
  line(color: string): THREE.LineBasicMaterial;
}

export function createMaterials(style: Style): Materials {
  const cache = new Map<string, THREE.Material>();
  const edgeMat = new THREE.LineBasicMaterial({
    color: style.palette.edges,
    transparent: true,
    opacity: style.lines.edgeOpacity,
  });
  return {
    mat(color) {
      let m = cache.get(color);
      if (!m) {
        m = new THREE.MeshLambertMaterial({ color, flatShading: style.light.flat });
        cache.set(color, m);
      }
      return m;
    },
    edges(mesh) {
      if (!style.lines.edges) return;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, style.lines.edgeThresholdDeg), edgeMat);
      mesh.add(e);
    },
    line(color) {
      return new THREE.LineBasicMaterial({ color });
    },
  };
}

function box(m: Materials, color: string, w: number, h: number, d: number, edges = true): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.mat(color));
  if (edges) m.edges(mesh);
  return mesh;
}

/** A cylinder between two points. */
export function strut(m: Materials, color: string, a: THREE.Vector3, b: THREE.Vector3, d: number): THREE.Mesh {
  const len = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, len, 8, 1), m.mat(color));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

export interface CraneVesselObject {
  root: THREE.Group;
  revolving: THREE.Group;
  /** Boom tip in revolving-group coordinates. */
  tipLocal: THREE.Vector3;
  wire: THREE.Line;
  hook: THREE.Mesh;
}

export function buildCraneVessel(a: CraneVesselActor, style: Style, m: Materials): CraneVesselObject {
  const p = a.params;
  const c = p.crane;
  const root = new THREE.Group();
  root.position.set(a.placement.x, 0, a.placement.z);
  root.rotation.y = (a.placement.heading * Math.PI) / 180;

  const hull = box(m, style.palette.hull, p.loa, p.depth, p.beam);
  hull.position.y = p.freeboard - p.depth / 2;
  root.add(hull);
  const deck = box(m, style.palette.deck, p.loa * 0.98, 0.4, p.beam * 0.96, false);
  deck.position.y = p.freeboard + 0.2;
  root.add(deck);
  const house = box(m, style.palette.deck, p.loa * 0.14, 16, p.beam * 0.8);
  house.position.set(p.loa * 0.38, p.freeboard + 8, 0);
  root.add(house);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, c.pedestalHeight, 16), m.mat(style.palette.crane));
  m.edges(pedestal);
  pedestal.position.set(c.pedestal.x, p.freeboard + c.pedestalHeight / 2, c.pedestal.z);
  root.add(pedestal);

  // Revolving part lives in world space at the slew centre so its rotation is the absolute slew angle.
  const revolving = new THREE.Group();
  const centre = new THREE.Vector3(c.pedestal.x, 0, c.pedestal.z).applyEuler(root.rotation).add(root.position);
  revolving.position.set(centre.x, 0, centre.z);
  const deckTop = p.freeboard + c.pedestalHeight;
  const cab = box(m, style.palette.crane, 16, 10, 14);
  cab.position.set(-3, deckTop + 5, 0);
  revolving.add(cab);
  const pivot = new THREE.Vector3(5, deckTop + 6, 0);
  const tipLocal = new THREE.Vector3(c.workingRadius, c.boomTipElevation, 0);
  const side = 3;
  for (const s of [-side, side]) {
    revolving.add(
      strut(m, style.palette.boom, pivot.clone().setZ(s), tipLocal.clone().setZ(s * 0.3), 1.4),
    );
  }
  const aFrameTop = new THREE.Vector3(-6, deckTop + 22, 0);
  revolving.add(strut(m, style.palette.crane, new THREE.Vector3(-8, deckTop + 10, 0), aFrameTop, 1.2));
  revolving.add(strut(m, style.palette.wire, aFrameTop, tipLocal, 0.3));

  const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([tipLocal, tipLocal]), m.line(style.palette.wire));
  wire.frustumCulled = false;
  revolving.add(wire);
  const hook = box(m, style.palette.wire, 2.4, 3.2, 2.4);
  revolving.add(hook);

  return { root, revolving, tipLocal, wire, hook };
}

export function buildBarge(a: CargoBargeActor, style: Style, m: Materials): THREE.Group {
  const g = new THREE.Group();
  const draft = 3;
  const hull = box(m, style.palette.barge, a.params.loa, a.params.freeboard + draft, a.params.beam);
  hull.position.y = (a.params.freeboard - draft) / 2;
  g.add(hull);
  g.rotation.y = (a.placement.heading * Math.PI) / 180;
  return g;
}

export type JacketGeometry = Recipe & {resolved?: Cad & {plates?: {side:number; thickness:number; center:Cad["cog"]}[]}};

/** 4-leg battered jacket with X bracing and mudmats. Origin at the centre of the base. */
export function buildJacket(a: JacketActor, style: Style, m: Materials, geometry?: JacketGeometry): THREE.Group {
  const g = new THREE.Group();
  const { height: H, topBay, baseBay, levels, legDiameter: D, mudmat } = a.params;
  const resolved = geometry?.resolved;
  if (resolved?.plates) {
    const point = (p:Cad["cog"]) => new THREE.Vector3(p.x,p.y,p.z);
    for (const member of resolved.members) {
      const tube = strut(m, style.palette.steel,point(member.a),point(member.b),member.diameter);
      tube.name = member.id;
      g.add(tube);
    }
    resolved.plates.forEach(({side,thickness,center},i) => {
      const mat = box(m,style.palette.mudmat,side,thickness,side);
      mat.name = "plate-" + (i+1);
      mat.position.copy(point(center));
      g.add(mat);
      const lug = box(m,style.palette.accent,1.2,1.6,1.2);
      lug.position.copy(point(resolved.liftPoints[i]!)).setY(H+.8);
      g.add(lug);
    });
    return g;
  }
  const corner = (y: number, i: number) => {
    const u = y / H;
    const hx = (baseBay[0] * (1 - u) + topBay[0] * u) / 2;
    const hz = (baseBay[1] * (1 - u) + topBay[1] * u) / 2;
    const sx = i === 0 || i === 3 ? 1 : -1;
    const sz = i < 2 ? 1 : -1;
    return new THREE.Vector3(sx * hx, y, sz * hz);
  };
  for (let i = 0; i < 4; i++) g.add(strut(m, style.palette.steel, corner(0, i), corner(H, i), D));
  const ys = Array.from({ length: levels }, (_, k) => (H * k) / (levels - 1));
  for (const y of ys) {
    for (let i = 0; i < 4; i++) g.add(strut(m, style.palette.steel, corner(y, i), corner(y, (i + 1) % 4), geometry?.braceDiameter ?? D * 0.55));
  }
  for (let k = 0; k < ys.length - 1; k++) {
    const y0 = ys[k]!;
    const y1 = ys[k + 1]!;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      g.add(strut(m, style.palette.steel, corner(y0, i), corner(y1, j), geometry?.braceDiameter ?? D * 0.45));
      g.add(strut(m, style.palette.steel, corner(y0, j), corner(y1, i), geometry?.braceDiameter ?? D * 0.45));
    }
  }
  for (let i = 0; i < 4; i++) {
    const c = corner(0, i);
    const mm = box(m, style.palette.mudmat, mudmat, geometry?.matThickness ?? 0.8, mudmat);
    mm.position.set(c.x, (geometry?.matThickness ?? 0.8)/2, c.z);
    g.add(mm);
    const lp = box(m, style.palette.accent, 1.2, 1.6, 1.2);
    lp.position.copy(corner(H, i)).setY(H + 0.8);
    g.add(lp);
  }
  return g;
}

export function buildEnvironment(tl: Timeline, style: Style, m: Materials, extent: number): THREE.Group {
  const g = new THREE.Group();
  const depth = tl.site.waterDepth;
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(extent, extent), m.mat(style.palette.seabed));
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.y = -depth;
  g.add(seabed);
  const grid = new THREE.GridHelper(extent, extent / 10, style.palette.grid, style.palette.grid);
  grid.position.y = -depth + 0.05;
  g.add(grid);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent),
    new THREE.MeshBasicMaterial({
      color: style.palette.water,
      transparent: true,
      opacity: style.palette.waterOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 10;
  g.add(water);
  const shoreline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(extent, depth, extent)),
    new THREE.LineBasicMaterial({ color: style.palette.water, transparent: true, opacity: 0.6 }),
  );
  shoreline.position.y = -depth / 2;
  g.add(shoreline);

  const jacket = Object.values(tl.actors).find((a): a is JacketActor => a.asset === "structure.jacket");
  if (jacket) {
    const t = tl.site.target;
    const fwd = planDirection(t.heading);
    const side = planDirection(t.heading + 90);
    const [bx, bz] = jacket.params.baseBay;
    const half = (jacket.params.mudmat + bx) / 2;
    const halfZ = (jacket.params.mudmat + bz) / 2;
    const pts = [
      [half, halfZ],
      [-half, halfZ],
      [-half, -halfZ],
      [half, -halfZ],
      [half, halfZ],
    ].map(([u, v]) => new THREE.Vector3(t.x + fwd.x * u! + side.x * v!, -depth + 0.15, t.z + fwd.z * u! + side.z * v!));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m.line(style.palette.target)));
    const cross = [
      new THREE.Vector3(t.x - 3, -depth + 0.15, t.z),
      new THREE.Vector3(t.x + 3, -depth + 0.15, t.z),
      new THREE.Vector3(t.x, -depth + 0.15, t.z - 3),
      new THREE.Vector3(t.x, -depth + 0.15, t.z + 3),
    ];
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cross), m.line(style.palette.target)));
  }
  return g;
}
