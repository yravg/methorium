import { describe, expect, it } from "vitest";
import { buildCad } from "../packages/cad-core";
import { defaultSettings, simulate } from "../services/solvers";
import recipe from "../samples/jacket-lift.cad.json";
import {
  classifyUtilization,
  computeRiggingCheck,
  evaluateScreeningChecks,
  interpolateCraneSwl,
  renderCraneChartPanelHtml,
  renderCraneChartSvg,
} from "../src/viewer/shell/craneChart";

describe("W-S08 Screening Lift Physics, Crane Chart & DNV Skew-Load", () => {
  const cad = buildCad(recipe);
  const sim = simulate(cad, defaultSettings);

  it("interpolates HLV-9000 SWL curve accurately from 40 m (2500 t) to 48 m (1920 t) (FM-21)", () => {
    expect(interpolateCraneSwl(40)).toBeCloseTo(2500, 4);
    expect(interpolateCraneSwl(48)).toBeCloseTo(1920, 4);
    expect(interpolateCraneSwl(44)).toBeCloseTo(2210, 4);
    expect(interpolateCraneSwl(10)).toBeCloseTo(3200, 4);
    expect(interpolateCraneSwl(80)).toBeCloseTo(950, 4);
  });

  it("applies 1.25x DNV skew-load factor deterministically on 4-leg rigging (FM-22)", () => {
    const sym = computeRiggingCheck(1200, cad.recipe.slingLength, cad.recipe.topBay, 1.0, 500);
    const skew = computeRiggingCheck(1200, cad.recipe.slingLength, cad.recipe.topBay, 1.25, 500);

    expect(skew.peakLegT).toBeCloseTo(sym.peakLegT * 1.25, 4);
    expect(skew.shackleUtilPct).toBeCloseTo(sym.shackleUtilPct * 1.25, 4);
    expect(skew.slingAngleDeg).toBeGreaterThan(60);
    expect(skew.anglePass).toBe(true);
  });

  it("classifies PASS/WARN/FAIL screening checks and flips Hook to FAIL when SWL is exceeded (FM-23)", () => {
    expect(classifyUtilization(55)).toBe("PASS");
    expect(classifyUtilization(88)).toBe("WARN");
    expect(classifyUtilization(104)).toBe("FAIL");

    const rigging = computeRiggingCheck(sim.hookLoad, cad.recipe.slingLength, cad.recipe.topBay, 1.25, 500);
    const passChecks = evaluateScreeningChecks(sim, 2500, rigging);
    expect(passChecks.length).toBe(5);
    const hookPass = passChecks.find((c) => c.id === "hook");
    expect(hookPass?.level).toBe("PASS");

    const failChecks = evaluateScreeningChecks(sim, 500, rigging);
    const hookFail = failChecks.find((c) => c.id === "hook");
    expect(hookFail?.level).toBe("FAIL");
    expect(hookFail?.stepId).toBe("s3");
  });

  it("renders pure Crane Chart SVG and panel HTML", () => {
    const svg = renderCraneChartSvg(44, sim.hookLoad);
    expect(svg).toContain("<svg");
    expect(svg).toContain("SWL @ 44m");

    const html = renderCraneChartPanelHtml({
      cad,
      sim,
      radiusM: 40,
      skewFactor: 1.25,
      shackleWllT: 500,
    });
    expect(html).toContain('data-screen="W-S08"');
    expect(html).toContain("DNV 75/25 Skew (1.25×)");
    expect(html).toContain("Code Screening Traffic-Light Summary");
  });
});
