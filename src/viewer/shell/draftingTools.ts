/**
 * Wave 3E (W-S06 · FM-15, FM-16, FM-17) — Pure 2D Drafting OSNAP Engine,
 * Associative Dimension Chains (DXF export), and 12-Layer AutoCAD ACI Manager.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

import type { Cad } from "../../../packages/cad-core";

export type OsnapMode = "END" | "MID" | "CEN" | "INT";

export interface Point2D {
  readonly x: number;
  readonly z: number;
}

export interface SnapTarget {
  readonly x: number;
  readonly z: number;
  readonly mode: OsnapMode;
  readonly sourceId: string;
}

export interface SnapResult {
  readonly snapped: boolean;
  readonly point: Point2D;
  readonly mode: OsnapMode | null;
  readonly sourceId: string | null;
  readonly distanceM: number;
}

export interface LinearDimension {
  readonly id: string;
  readonly label: string;
  readonly a: Point2D;
  readonly b: Point2D;
  readonly distanceM: number;
  readonly layer: string;
}

export interface AciLayer {
  readonly name: string;
  readonly aci: number;
  readonly colorHex: string;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly entities: number;
}

const ACI_DEFINITIONS: readonly Omit<AciLayer, "entities">[] = [
  { name: "STRUCT_MAIN", aci: 7, colorHex: "#162730", visible: true, locked: false },
  { name: "STRUCT_BRACE", aci: 8, colorHex: "#475569", visible: true, locked: false },
  { name: "MUDMAT_FOOT", aci: 30, colorHex: "#d97706", visible: true, locked: false },
  { name: "CRANE_BOOM", aci: 1, colorHex: "#dc2626", visible: true, locked: false },
  { name: "RIGGING_SLING", aci: 5, colorHex: "#2563eb", visible: true, locked: false },
  { name: "BARGE_DECK", aci: 3, colorHex: "#059669", visible: true, locked: false },
  { name: "WATERLINE", aci: 4, colorHex: "#0284c7", visible: true, locked: false },
  { name: "SEABED_TARGET", aci: 6, colorHex: "#9333ea", visible: true, locked: false },
  { name: "COG_ENVELOPE", aci: 2, colorHex: "#ca8a04", visible: true, locked: false },
  { name: "DIM_ANNOT", aci: 3, colorHex: "#007565", visible: true, locked: false },
  { name: "HIDDEN_EDGE", aci: 9, colorHex: "#94a3b8", visible: true, locked: false },
  { name: "TITLE_BLOCK", aci: 7, colorHex: "#0f172a", visible: true, locked: true },
];

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Extract geometric plan-view OSNAP targets (END, MID, CEN, INT) from a Cad model. */
export function extractSnapTargets(cad: Cad): SnapTarget[] {
  const targets: SnapTarget[] = [];
  for (const m of cad.members) {
    targets.push({ x: m.a.x, z: m.a.z, mode: "END", sourceId: `${m.id}:a` });
    targets.push({ x: m.b.x, z: m.b.z, mode: "END", sourceId: `${m.id}:b` });
    targets.push({
      x: (m.a.x + m.b.x) / 2,
      z: (m.a.z + m.b.z) / 2,
      mode: "MID",
      sourceId: `${m.id}:mid`,
    });
  }
  const hx = cad.recipe.baseBay[0] / 2;
  const hz = cad.recipe.baseBay[1] / 2;
  const mudmatCorners: readonly [string, number, number][] = [
    ["mudmat-1", -hx, -hz],
    ["mudmat-2", hx, -hz],
    ["mudmat-3", hx, hz],
    ["mudmat-4", -hx, hz],
  ];
  for (const [id, x, z] of mudmatCorners) {
    targets.push({ x, z, mode: "CEN", sourceId: id });
  }
  targets.push({ x: 0, z: 0, mode: "INT", sourceId: "centerline-origin" });
  return targets;
}

/** Snap a cursor coordinate to the closest enabled OSNAP target within toleranceM. */
export function findNearestSnap(
  cursor: Point2D,
  targets: readonly SnapTarget[],
  activeModes: readonly OsnapMode[],
  toleranceM = 1.5,
): SnapResult {
  const allowed = new Set(activeModes);
  let best: SnapTarget | null = null;
  let bestDist = toleranceM;

  for (const t of targets) {
    if (!allowed.has(t.mode)) continue;
    const dist = Math.hypot(t.x - cursor.x, t.z - cursor.z);
    if (dist <= bestDist) {
      bestDist = dist;
      best = t;
    }
  }
  if (!best) {
    return { snapped: false, point: cursor, mode: null, sourceId: null, distanceM: 0 };
  }
  return {
    snapped: true,
    point: { x: best.x, z: best.z },
    mode: best.mode,
    sourceId: best.sourceId,
    distanceM: bestDist,
  };
}

/** Apply F8 Ortho lock relative to an anchor point. */
export function applyOrthoLock(anchor: Point2D, target: Point2D, orthoEnabled: boolean): Point2D {
  if (!orthoEnabled) return target;
  const dx = Math.abs(target.x - anchor.x);
  const dz = Math.abs(target.z - anchor.z);
  return dx >= dz ? { x: target.x, z: anchor.z } : { x: anchor.x, z: target.z };
}

/** Create an associative linear dimension on DIM_ANNOT layer (FM-16). */
export function createLinearDimension(
  id: string,
  a: Point2D,
  b: Point2D,
  layer = "DIM_ANNOT",
): LinearDimension {
  const distanceM = Math.hypot(b.x - a.x, b.z - a.z);
  return {
    id,
    label: `${distanceM.toFixed(2)} m`,
    a,
    b,
    distanceM,
    layer,
  };
}

export function buildDefaultJacketDimensions(cad: Cad): LinearDimension[] {
  const [topX, topZ] = cad.recipe.topBay;
  const [baseX, baseZ] = cad.recipe.baseBay;
  return [
    createLinearDimension("DIM-TOP-X", { x: -topX / 2, z: -topZ / 2 }, { x: topX / 2, z: -topZ / 2 }),
    createLinearDimension("DIM-BASE-X", { x: -baseX / 2, z: baseZ / 2 }, { x: baseX / 2, z: baseZ / 2 }),
    createLinearDimension("DIM-BASE-Z", { x: baseX / 2, z: -baseZ / 2 }, { x: baseX / 2, z: baseZ / 2 }),
  ];
}

/** Format associative dimensions as ASCII DXF TEXT + LINE annotation entities on DIM_ANNOT. */
export function formatDimensionsDxf(dimensions: readonly LinearDimension[]): string {
  const lines: string[] = [];
  for (const d of dimensions) {
    const mx = (d.a.x + d.b.x) / 2;
    const mz = (d.a.z + d.b.z) / 2;
    lines.push(
      "0", "LINE", "8", d.layer,
      "10", d.a.x.toFixed(4), "20", d.a.z.toFixed(4),
      "11", d.b.x.toFixed(4), "21", d.b.z.toFixed(4),
      "0", "TEXT", "8", d.layer,
      "10", mx.toFixed(4), "20", mz.toFixed(4),
      "40", "0.60", "1", d.label,
    );
  }
  return lines.join("\n") + (lines.length ? "\n" : "");
}

/** Build the 12 standard AutoCAD ACI layers with entity counts from Cad (FM-17). */
export function buildAciLayers(cad: Cad, dimCount: number): AciLayer[] {
  const legCount = cad.members.filter((m) => m.id.toLowerCase().includes("leg")).length;
  const braceCount = cad.members.length - legCount;
  const countMap: Record<string, number> = {
    STRUCT_MAIN: legCount,
    STRUCT_BRACE: braceCount,
    MUDMAT_FOOT: 4,
    CRANE_BOOM: 2,
    RIGGING_SLING: 4,
    BARGE_DECK: 1,
    WATERLINE: 1,
    SEABED_TARGET: 2,
    COG_ENVELOPE: 2,
    DIM_ANNOT: dimCount,
    HIDDEN_EDGE: Math.max(2, Math.floor(braceCount / 4)),
    TITLE_BLOCK: 1,
  };
  return ACI_DEFINITIONS.map((def) => ({
    ...def,
    entities: countMap[def.name] ?? 0,
  }));
}

export function toggleLayerVisibility(layers: readonly AciLayer[], name: string): AciLayer[] {
  return layers.map((l) => (l.name === name ? { ...l, visible: !l.visible } : l));
}

export function toggleLayerLock(layers: readonly AciLayer[], name: string): AciLayer[] {
  return layers.map((l) => (l.name === name ? { ...l, locked: !l.locked } : l));
}

export interface DraftingToolsRenderState {
  readonly activeModes: readonly OsnapMode[];
  readonly orthoEnabled: boolean;
  readonly snapProbe: SnapResult;
  readonly dimensions: readonly LinearDimension[];
  readonly layers: readonly AciLayer[];
  readonly targetCount: number;
}

export function renderDraftingToolsHtml(state: DraftingToolsRenderState): string {
  const { activeModes, orthoEnabled, snapProbe, dimensions, layers, targetCount } = state;
  const modeSet = new Set(activeModes);
  const allModes: readonly OsnapMode[] = ["END", "MID", "CEN", "INT"];
  const visibleLayers = layers.filter((l) => l.visible).length;

  return `<div class="dt-root" data-screen="W-S06">
    <section class="dt-card" data-feature="FM-15">
      <div class="dt-card-head">
        <h3>OSNAP &amp; Ortho Aids (F8)</h3>
        <span class="dt-pill ${snapProbe.snapped ? "ok" : "muted"}">${
          snapProbe.snapped && snapProbe.mode
            ? `${snapProbe.mode} · (${snapProbe.point.x.toFixed(2)}, ${snapProbe.point.z.toFixed(2)}) m`
            : `${targetCount} snap targets ready`
        }</span>
      </div>
      <div class="dt-snap-bar" role="group" aria-label="OSNAP and Ortho toggles">
        ${allModes
          .map(
            (m) =>
              `<button type="button" class="dt-toggle" data-osnap="${m}" aria-pressed="${modeSet.has(m)}">${m}</button>`,
          )
          .join("")}
        <button type="button" class="dt-toggle dt-ortho" id="dt-ortho-btn" aria-pressed="${orthoEnabled}">ORTHO (F8)</button>
      </div>
      <p class="dt-hint">Click any OSNAP mode to filter geometric snap targets (${targetCount} vertices, midpoints, and mudmat centers). Press F8 to toggle orthogonal axis lock.</p>
    </section>

    <div class="dt-grid">
      <section class="dt-card" data-feature="FM-16">
        <div class="dt-card-head">
          <h3>Dimension Chains (DIM_ANNOT)</h3>
          <div class="dt-actions">
            <button type="button" id="dt-add-diag" class="dt-btn-sm">+ Diagonal Dim</button>
            <button type="button" id="dt-export-dim-dxf" class="dt-btn-sm">Export DXF Dims</button>
          </div>
        </div>
        <ul class="dt-dim-list">
          ${dimensions
            .map(
              (d) => `<li>
                <code>${esc(d.id)}</code>
                <span>(${d.a.x.toFixed(1)}, ${d.a.z.toFixed(1)}) → (${d.b.x.toFixed(1)}, ${d.b.z.toFixed(1)})</span>
                <strong>${esc(d.label)}</strong>
              </li>`,
            )
            .join("")}
        </ul>
      </section>

      <section class="dt-card" data-feature="FM-17">
        <div class="dt-card-head">
          <h3>12-Layer AutoCAD ACI Manager</h3>
          <span class="dt-pill muted">${visibleLayers} / ${layers.length} visible</span>
        </div>
        <div class="dt-layer-wrap">
          <table class="dt-layer-table">
            <thead><tr><th>Layer</th><th>ACI</th><th class="num">Entities</th><th>State</th></tr></thead>
            <tbody>
              ${layers
                .map(
                  (l) => `<tr class="${l.visible ? "" : "dimmed"}">
                    <td><span class="dt-swatch" style="background:${l.colorHex}"></span><code>${esc(l.name)}</code></td>
                    <td class="mono">ACI ${l.aci}</td>
                    <td class="num">${l.entities}</td>
                    <td class="dt-layer-ops">
                      <button type="button" data-layer-vis="${esc(l.name)}" aria-pressed="${l.visible}" title="Toggle visibility">${l.visible ? "Show" : "Hide"}</button>
                      <button type="button" data-layer-lock="${esc(l.name)}" aria-pressed="${l.locked}" title="Toggle lock">${l.locked ? "Locked" : "Open"}</button>
                    </td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>`;
}
