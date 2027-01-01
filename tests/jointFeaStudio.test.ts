import { describe, expect, it } from "vitest";
import {
  computeHotSpotExtrapolation,
  evaluateMeshQuality,
  formatWeldPathCsv,
  interpolatePathStress,
  JOINT_LOAD_CASES,
  renderJointStudioHtml,
  renderWeldToeSvg,
} from "../src/viewer/shell/jointFeaStudio";

describe("W-S10 Joint FEA Nodal Contour & Weld-Toe Studio (FM-27..FM-29)", () => {
  it("computes DNV-RP-C203 0.4t / 1.4t hot-spot extrapolation and SCF", () => {
    const axial = JOINT_LOAD_CASES.axial_1mn;
    const hs = computeHotSpotExtrapolation(axial);
    expect(hs.x04Mm).toBeCloseTo(22.0, 2);
    expect(hs.x14Mm).toBeCloseTo(77.0, 2);
    // 1.4 * 162.8 - 0.4 * 96.4 = 227.92 - 38.56 = 189.36 MPa
    expect(hs.hotSpotMPa).toBeCloseTo(189.36, 1);
    expect(hs.scf).toBeCloseTo(189.36 / axial.nominalMPa, 2);

    const mid = interpolatePathStress(axial.path, 31);
    expect(mid).toBeGreaterThan(134.5);
    expect(mid).toBeLessThan(162.8);
  });

  it("evaluates mesh Jacobian and equilibrium residual gates cleanly", () => {
    const pass = evaluateMeshQuality(0.41, 2.4e-4, 3.1e-4);
    expect(pass.overall).toBe("PASS");
    expect(pass.jacobianPass).toBe(true);

    const warn = evaluateMeshQuality(0.35, 1.5e-3, 4e-4);
    expect(warn.overall).toBe("WARN");

    const fail = evaluateMeshQuality(0.22, 2e-4, 2e-4);
    expect(fail.overall).toBe("FAIL");
  });

  it("exports weld-toe path CSV and renders W-S10 SVG + HTML", () => {
    const bending = JOINT_LOAD_CASES.bending_08mnm;
    const csv = formatWeldPathCsv(bending);
    expect(csv).toContain("load_case,distance_mm,von_mises_mpa,ratio_to_nominal");
    expect(csv).toContain("bending_08mnm,22.0,216.50");

    const svg = renderWeldToeSvg(bending, 355);
    expect(svg).toContain("<svg");
    expect(svg).toContain("0.4t=22mm");

    const html = renderJointStudioHtml({
      loadCaseId: "bending_08mnm",
      yieldClampMPa: 355,
      dispScale: 15,
    });
    expect(html).toContain('data-screen="W-S10"');
    expect(html).toContain('data-feature="FM-27"');
    expect(html).toContain('data-feature="FM-28"');
    expect(html).toContain('data-feature="FM-29"');
  });
});
