import { describe, expect, it } from "vitest";
import {
  addCellProbe,
  buildMeshConvergence,
  DEFAULT_CELL_PROBES,
  evaluateCellProbes,
  formatProbesCsv,
  MAX_CELL_PROBES,
  PRESET_EXTRA_PROBES,
  removeCellProbe,
  renderCfdCompareHtml,
  renderForceHistorySvg,
} from "../src/viewer/shell/cfdCompare";

describe("W-S09 Transient CFD Compare & Cell Probes (FM-24..FM-26)", () => {
  it("computes deterministic coarse/medium/fine mesh convergence with <3% delta", () => {
    const slam = buildMeshConvergence("wave_slam");
    expect(slam.series).toHaveLength(3);
    const fine = slam.series[2];
    const coarse = slam.series[0];
    expect(fine).toBeDefined();
    expect(coarse).toBeDefined();
    expect(fine!.peakForceKN).toBeGreaterThan(coarse!.peakForceKN);
    expect(slam.fineVsMediumDeltaPct).toBeLessThan(3.0);
    expect(slam.converged).toBe(true);
    expect(slam.peakTimeS).toBeGreaterThan(slam.firstContactS);
  });

  it("pins up to MAX_CELL_PROBES without duplicates and exports valid CSV", () => {
    let probes = [...DEFAULT_CELL_PROBES];
    for (const extra of PRESET_EXTRA_PROBES) {
      probes = addCellProbe(probes, extra);
    }
    expect(probes).toHaveLength(MAX_CELL_PROBES);
    const overflowAttempt = addCellProbe(probes, { id: "P7", label: "Extra", xM: 0, yM: 0 });
    expect(overflowAttempt).toHaveLength(MAX_CELL_PROBES);

    const summary = buildMeshConvergence("mudmat_entry");
    const readings = evaluateCellProbes(probes, summary, summary.peakTimeS);
    expect(readings).toHaveLength(MAX_CELL_PROBES);
    const first = readings[0];
    expect(first).toBeDefined();
    expect(first!.pressurePa).toBeGreaterThan(0);

    const csv = formatProbesCsv(readings);
    expect(csv).toContain("probe_id,label,x_m,y_m,time_s,alpha_water,pressure_pa");
    expect(csv).toContain("P1,\"Mudmat Center\"");

    const trimmed = removeCellProbe(probes, "P2");
    expect(trimmed).toHaveLength(MAX_CELL_PROBES - 1);
  });

  it("renders force-time SVG and full W-S09 HTML panel", () => {
    const summary = buildMeshConvergence("wave_slam");
    const svg = renderForceHistorySvg(summary, summary.peakTimeS, true);
    expect(svg).toContain("<svg");
    expect(svg).toContain("kN");

    const html = renderCfdCompareHtml({
      summary,
      timeS: summary.peakTimeS,
      overlayMeshes: true,
      probes: DEFAULT_CELL_PROBES,
    });
    expect(html).toContain('data-screen="W-S09"');
    expect(html).toContain('data-feature="FM-24"');
    expect(html).toContain('data-feature="FM-25"');
    expect(html).toContain('data-feature="FM-26"');
  });
});
