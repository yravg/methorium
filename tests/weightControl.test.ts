import { describe, expect, it } from "vitest";
import { buildCad } from "../packages/cad-core";
import recipe from "../samples/jacket-lift.cad.json";
import { takeoff } from "../src/viewer/lab/design";
import {
  buildMtoRows,
  computeCogEnvelope,
  computeWeightControl,
  filterMtoRows,
  renderCogEnvelopeSvg,
  renderWeightControlHtml,
  sortMtoRows,
  DEFAULT_WEIGHT_OPTIONS,
} from "../src/viewer/shell/weightControl";

describe("W-S05 Interactive Weight Control, MTO & CoG Envelope", () => {
  const cad = buildCad(recipe);

  it("matches design.ts takeoff() CSV total mass to within 0.01 t", () => {
    const rows = buildMtoRows(cad);
    const mtoSum = rows.reduce((s, r) => s + r.massT, 0);

    const csvLines = takeoff(cad).trim().split(/\r?\n/).slice(1);
    const csvSum = csvLines.reduce((s, line) => s + Number(line.split(",").at(-1)), 0);

    expect(rows.length).toBe(cad.members.length + 1);
    expect(Math.abs(mtoSum - csvSum)).toBeLessThan(0.01);
  });

  it("filters and sorts MTO rows deterministically", () => {
    const rows = buildMtoRows(cad);
    const mudmats = filterMtoRows(rows, "", "mudmat");
    expect(mudmats.length).toBe(1);
    expect(mudmats[0]?.quantity).toBe(4);

    const byMassDesc = sortMtoRows(rows, "massT", "desc");
    expect(byMassDesc[0]?.massT ?? 0).toBeGreaterThanOrEqual(byMassDesc[1]?.massT ?? 0);
  });

  it("recalculates hook load and SWL utilization when 5% growth contingency toggles", () => {
    const withGrowth = computeWeightControl(cad, { includeGrowth: true, growthPct: 5, riggingTonnes: 25, daf: 1.1, hookLimitTonnes: 2500 });
    const withoutGrowth = computeWeightControl(cad, { includeGrowth: false, growthPct: 5, riggingTonnes: 25, daf: 1.1, hookLimitTonnes: 2500 });

    expect(withGrowth.growthContingencyT).toBeCloseTo(withGrowth.drySteelT * 0.05, 4);
    expect(withoutGrowth.growthContingencyT).toBe(0);
    expect(withGrowth.totalRiggedT).toBeGreaterThan(withoutGrowth.totalRiggedT);
    expect(withGrowth.dynamicHookLoadT).toBeCloseTo(withGrowth.totalRiggedT * 1.1, 4);
    expect(withGrowth.submergedWeightT).toBeLessThan(withGrowth.drySteelT);
    expect(withGrowth.swlPass).toBe(true);
  });

  it("updates 4-leg sling load distribution and tolerance check on CoG shift", () => {
    const centered = computeCogEnvelope(cad, 0, 0, 1200);
    expect(centered.withinTolerance).toBe(true);
    expect(centered.skewFactor).toBeCloseTo(1.0, 6);
    expect(centered.padeyes.every((p) => Math.abs(p.loadT - 300) < 0.01)).toBe(true);

    const shifted = computeCogEnvelope(cad, 0.6, 0.2, 1200, 0.5);
    expect(shifted.withinTolerance).toBe(false);
    expect(shifted.skewFactor).toBeGreaterThan(1.05);
    const totalSplit = shifted.padeyes.reduce((s, p) => s + p.loadT, 0);
    expect(totalSplit).toBeCloseTo(1200, 4);
    // +X padeyes (P2, P3) carry more than -X padeyes (P1, P4)
    expect(shifted.padeyes[1]?.loadT ?? 0).toBeGreaterThan(shifted.padeyes[0]?.loadT ?? 0);
  });

  it("renders pure CoG SVG and Weight Control panel HTML", () => {
    const rows = buildMtoRows(cad);
    const summary = computeWeightControl(cad, DEFAULT_WEIGHT_OPTIONS);
    const envelope = computeCogEnvelope(cad, 0.3, -0.1, summary.totalRiggedT);
    const svg = renderCogEnvelopeSvg(envelope);
    expect(svg).toContain("<svg");
    expect(svg).toContain("P1");
    expect(svg).toContain("P4");

    const html = renderWeightControlHtml({
      rows,
      selectedId: rows[0]?.id ?? "",
      summary,
      envelope,
      options: DEFAULT_WEIGHT_OPTIONS,
      query: "",
      kind: "all",
      sortKey: "massT",
      sortDir: "desc",
    });
    expect(html).toContain('data-screen="W-S05"');
    expect(html).toContain("Weight Control Summary");
    expect(html).toContain("Plan-View CoG Envelope");
  });
});
