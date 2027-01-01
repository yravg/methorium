import { describe, expect, it } from "vitest";
import { buildCad } from "../packages/cad-core";
import recipe from "../samples/jacket-lift.cad.json";
import {
  applyOrthoLock,
  buildAciLayers,
  buildDefaultJacketDimensions,
  createLinearDimension,
  extractSnapTargets,
  findNearestSnap,
  formatDimensionsDxf,
  renderDraftingToolsHtml,
  toggleLayerLock,
  toggleLayerVisibility,
} from "../src/viewer/shell/draftingTools";

describe("W-S06 2D Drafting OSNAP, Dimension Chains & 12-Layer ACI Manager", () => {
  const cad = buildCad(recipe);

  it("snaps cursor within 0.0001 m to END/CEN targets and respects F8 Ortho lock (FM-15)", () => {
    const targets = extractSnapTargets(cad);
    expect(targets.length).toBeGreaterThan(cad.members.length * 2);

    const hx = cad.recipe.baseBay[0] / 2;
    const hz = cad.recipe.baseBay[1] / 2;
    const snap = findNearestSnap({ x: hx + 0.25, z: hz - 0.1 }, targets, ["CEN"], 1.0);
    expect(snap.snapped).toBe(true);
    expect(snap.mode).toBe("CEN");
    expect(Math.abs(snap.point.x - hx)).toBeLessThan(0.0001);
    expect(Math.abs(snap.point.z - hz)).toBeLessThan(0.0001);

    const ortho = applyOrthoLock({ x: 0, z: 0 }, { x: 10, z: 2.3 }, true);
    expect(ortho).toEqual({ x: 10, z: 0 });
  });

  it("builds associative linear dimensions and exports DXF DIM_ANNOT entities (FM-16)", () => {
    const dims = buildDefaultJacketDimensions(cad);
    expect(dims.length).toBe(3);
    const dim = createLinearDimension("DIM-18", { x: -9, z: 0 }, { x: 9, z: 0 });
    expect(dim.distanceM).toBeCloseTo(18, 4);
    expect(dim.label).toBe("18.00 m");

    const dxf = formatDimensionsDxf([dim]);
    expect(dxf).toContain("DIM_ANNOT");
    expect(dxf).toContain("18.00 m");
  });

  it("manages all 12 AutoCAD ACI layers with visibility and lock toggles (FM-17)", () => {
    const layers = buildAciLayers(cad, 3);
    expect(layers.length).toBe(12);

    const hidden = toggleLayerVisibility(layers, "HIDDEN_EDGE");
    const hiddenLayer = hidden.find((l) => l.name === "HIDDEN_EDGE");
    expect(hiddenLayer?.visible).toBe(false);

    const locked = toggleLayerLock(hidden, "STRUCT_MAIN");
    const mainLayer = locked.find((l) => l.name === "STRUCT_MAIN");
    expect(mainLayer?.locked).toBe(true);

    const html = renderDraftingToolsHtml({
      activeModes: ["END", "MID"],
      orthoEnabled: true,
      snapProbe: { snapped: false, point: { x: 0, z: 0 }, mode: null, sourceId: null, distanceM: 0 },
      dimensions: buildDefaultJacketDimensions(cad),
      layers: locked,
      targetCount: 40,
    });
    expect(html).toContain('data-screen="W-S06"');
    expect(html).toContain("12-Layer AutoCAD ACI Manager");
  });
});
