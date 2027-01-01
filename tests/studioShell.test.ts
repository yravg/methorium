import { describe, expect, it } from "vitest";
import {
  BUNDLED_PROJECTS,
  filterProjects,
  formatEngineeringLength,
  formatEngineeringMass,
  mergeSidecarProjects,
  provenanceBadgeLabel,
} from "../src/viewer/shell/projectBrowser";
import { filterCommands, type PaletteCommand } from "../src/viewer/shell/commandPalette";
import { resolveShellDefaults } from "../src/viewer/shell/stageRibbon";

describe("Wave 3A Studio Shell (W-S01 / W-S02)", () => {
  it("keeps every bundled project marked fictional", () => {
    expect(BUNDLED_PROJECTS.length).toBeGreaterThanOrEqual(2);
    for (const p of BUNDLED_PROJECTS) {
      expect(p.fictional).toBe(true);
    }
  });

  it("merges sidecar projects cleanly without duplicates", () => {
    const merged = mergeSidecarProjects(BUNDLED_PROJECTS, [
      {
        id: "studio-demo",
        title: "Studio Demo Updated",
        source: "generated",
        fictional: true,
        has_step: true,
        has_glb: true,
        step_name: "studio-demo.step",
      },
      {
        id: "spreader-beam",
        title: "Spreader Beam Sample",
        source: "generated",
        fictional: true,
        has_step: true,
        step_name: "spreader-beam.step",
      },
    ]);
    expect(merged.map((p) => p.id)).toEqual(["jacket-lift", "spreader-beam", "studio-demo"]);
    const demo = merged.find((p) => p.id === "studio-demo")!;
    expect(demo.hasGlb).toBe(true);
    expect(provenanceBadgeLabel(demo)).toBe("GENERATED · FICTIONAL");
  });

  it("filters projects by query and source", () => {
    const onlyGenerated = filterProjects(BUNDLED_PROJECTS, "", "generated");
    expect(onlyGenerated.every((p) => p.source === "generated")).toBe(true);
    expect(filterProjects(BUNDLED_PROJECTS, "studio-demo.step").length).toBe(1);
  });

  it("formats SI and metric-ton/mm display units accurately", () => {
    expect(formatEngineeringLength(12.5, "si")).toBe("12.50 m");
    expect(formatEngineeringLength(12.5, "mm_t")).toBe("12,500 mm");
    expect(formatEngineeringMass(713.3, "mm_t")).toBe("713.3 t");
    expect(formatEngineeringMass(713.3, "si")).toBe("713,300 kg");
  });

  it("matches command palette queries across multi-word tokens", () => {
    const cmds: PaletteCommand[] = [
      { id: "1", label: "Open 3D Studio", category: "Stage", run: () => {} },
      { id: "2", label: "Open CAD & Drafting", category: "Stage", run: () => {} },
      { id: "3", label: "Switch viewport preset to 2-Up Split", category: "View", run: () => {} },
    ];
    expect(filterCommands(cmds, "stage studio").map((c) => c.id)).toEqual(["1"]);
    expect(filterCommands(cmds, "2-up").map((c) => c.id)).toEqual(["3"]);
  });

  it("starts Project Browser open on desktop (>=1280px) and collapsed on tablet/mobile", () => {
    expect(resolveShellDefaults(1440).browserOpen).toBe(true);
    expect(resolveShellDefaults(1024).browserOpen).toBe(false);
    expect(resolveShellDefaults(390).browserOpen).toBe(false);
  });
});
