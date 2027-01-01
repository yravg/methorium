/**
 * Methorium Wave 3G — Blueprint-CAD Studio Canvas Tokens & Manifest Tests
 * Pure, deterministic tests compatible with tsconfig noUncheckedIndexedAccess.
 */

import { describe, expect, it } from "vitest";
import {
  BLUEPRINT_DARK_TOKENS,
  CAD_LAYER_COLORS,
  DARK_TOKENS,
  DEFAULT_THEME,
  DRAFTING_LIGHT_TOKENS,
  LAYOUT,
  LIGHT_TOKENS,
  SPACING,
  TYPOGRAPHY,
  emitCssVariables,
  getPalette,
} from "../docs/design/studio-canvas/tokens.js";
import { BOARDS } from "../docs/design/studio-canvas/boards.js";
import { buildManifest, validateManifest } from "../docs/design/studio-canvas/manifest.js";

describe("Blueprint-CAD Studio Canvas Tokens (Wave 3G)", () => {
  it("defaults to Blueprint Dark and preserves backward-compatible aliases", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(DARK_TOKENS).toBe(BLUEPRINT_DARK_TOKENS);
    expect(LIGHT_TOKENS).toBe(DRAFTING_LIGHT_TOKENS);
    expect(getPalette("dark")).toBe(BLUEPRINT_DARK_TOKENS);
    expect(getPalette("light")).toBe(DRAFTING_LIGHT_TOKENS);
  });

  it("defines distinct high-contrast palettes for Blueprint Dark and Drafting Light", () => {
    expect(BLUEPRINT_DARK_TOKENS.bgCanvas).not.toBe(DRAFTING_LIGHT_TOKENS.bgCanvas);
    expect(BLUEPRINT_DARK_TOKENS.inkPrimary).not.toBe(DRAFTING_LIGHT_TOKENS.inkPrimary);
    expect(BLUEPRINT_DARK_TOKENS.gridMajor).not.toBe(DRAFTING_LIGHT_TOKENS.gridMajor);
    expect(BLUEPRINT_DARK_TOKENS.lineCyan).toBe("#38bdf8");
    expect(DRAFTING_LIGHT_TOKENS.brandTeal).toBe("#007565");
  });

  it("emits dual-theme CSS variables and all 12 AutoCAD ACI layer tokens", () => {
    const css = emitCssVariables();
    expect(css).toContain(':root, [data-theme="dark"]');
    expect(css).toContain('[data-theme="light"]');
    expect(css).toContain("--grid-minor-px: 24px;");
    expect(css).toContain("--grid-major-px: 120px;");
    expect(css).toContain(`--font-mono: ${TYPOGRAPHY.fontMono};`);
    expect(SPACING.gridMajorPx).toBe(SPACING.gridMinorPx * 5);
    expect(LAYOUT.maxModuleLoc).toBe(800);

    const layerKeys = Object.keys(CAD_LAYER_COLORS);
    expect(layerKeys.length).toBe(12);
    for (const key of layerKeys) {
      const cssName = `--cad-${key.toLowerCase().replaceAll("_", "-")}`;
      expect(css).toContain(cssName);
    }
  });
});

describe("Wave 3G Canvas Manifest Integrity", () => {
  it("builds a valid 18-board, 50-feature manifest with 10 shipped boards and unique hashes", () => {
    const manifest = buildManifest(BOARDS);
    expect(validateManifest(manifest)).toEqual([]);
    expect(manifest.totalBoards).toBe(18);
    expect(manifest.totalFeatures).toBe(50);
    expect(manifest.shippedBoards).toBe(10);
    expect(manifest.defaultTheme).toBe("dark");
    expect(manifest.canvasRevision).toBe("wave-3g-blueprint-cad");

    const firstBoard = manifest.boards[0];
    expect(firstBoard?.screen).toBe("W-S01");
    expect(firstBoard?.shippedWave ?? "").toMatch(/^Wave 3[A-F](\s?\+\s?3[A-F])?$/);
    expect(firstBoard?.hash).toMatch(/^[0-9a-f]{16}$/);

    const uniqueHashes = new Set(manifest.boards.map((b) => b.hash));
    expect(uniqueHashes.size).toBe(18);
  });
});
