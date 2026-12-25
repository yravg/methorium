import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCad, toDxf } from "../packages/cad-core";
import sample from "../samples/jacket-lift.cad.json";

describe("jacket take-off", () => {
  it("builds four continuous legs, four ring planes and X bracing on every face", () => {
    const cad = buildCad(sample);
    expect(cad.id).toBe("sample-jacket-lift");
    expect(cad.recipe).toEqual(sample);
    expect(cad.liftPoints).toEqual([
      { x: -6, y: 44, z: -6 }, { x: 6, y: 44, z: -6 },
      { x: 6, y: 44, z: 6 }, { x: -6, y: 44, z: 6 },
    ]);
    expect(cad.bounds).toEqual({ min: { x: -14, y: 0, z: -14 }, max: { x: 14, y: 44, z: 14 } });
    expect(cad.members).toHaveLength(4 + 16 + 24);
    expect(new Set(cad.members.map(m => m.id)).size).toBe(44);
    expect(cad.members.filter(m => m.diameter === 1.6).map(m => m.b)).toEqual(cad.liftPoints);
    expect(cad.cog.x).toBe(0);
    expect(cad.cog.z).toBe(0);
    expect(cad.cog.y).toBeLessThan(22);
  });

  it("matches an independent 3-4-5 bay calculation including hollow walls and four plates", () => {
    const cad = buildCad({ ...sample, height: 4, topBay: [3, 3], baseBay: [3, 3], levels: 2,
      legDiameter: 1, legWall: 0.1, braceDiameter: 0.5, braceWall: 0.05, mudmat: 2, matThickness: 0.1 });
    const legs = 4 * 4 * Math.PI * (0.5 ** 2 - 0.4 ** 2);
    const ringsAndX = (8 * 3 + 8 * 5) * Math.PI * (0.25 ** 2 - 0.2 ** 2);
    const mats = 4 * 2 * 2 * 0.1;
    const volume = legs + ringsAndX + mats;
    expect(cad.volume).toBeCloseTo(volume, 10);
    expect(cad.mass).toBeCloseTo(volume * 7.85, 10);
    expect(cad.cog.y).toBeCloseTo(((legs + ringsAndX) * 2 + mats * 0.05) / volume, 10);
  });

  it("scales with actual batter, steel density and rectangular bays", () => {
    const recipe = { ...sample, baseBay: [26, 20], topBay: [14, 10] };
    const cad = buildCad(recipe);
    expect(cad.bounds.max).toEqual({ x: 16, y: 44, z: 13 });
    expect(cad.liftPoints[2]).toEqual({ x: 7, y: 44, z: 5 });
    expect(cad.volume).toBeGreaterThan(buildCad({ ...recipe, baseBay: recipe.topBay }).volume);
    const heavy = buildCad({ ...recipe, density: 2 * recipe.density });
    expect(heavy.mass).toBeCloseTo(cad.mass * 2, 10);
    expect(heavy.cog).toEqual(cad.cog);
  });
});

describe("recipe boundary", () => {
  it.each([
    { fictional: false }, { id: "../escape" }, { revision: "v2" }, { levels: 1 }, { levels: 2.5 },
    { levels: 1e8 }, { height: 0 }, { height: NaN }, { density: Infinity }, { density: -1 },
    { topBay: [12] }, { topBay: [0, 12] }, { topBay: [23, 12] }, { topBay: [1, 10] },
    { baseBay: [22, "22"] }, { legWall: 0 }, { legWall: 0.8 }, { braceWall: 0.31 },
    { braceDiameter: undefined }, { matThickness: 0 }, { matThickness: 6 }, { mudmat: 1.5 },
    { mudmat: 23 }, { topBay: [6, 8], slingLength: 5 },
  ])("rejects invalid %j", (patch) => {
    expect(() => buildCad({ ...sample, ...patch })).toThrow();
  });

  it("does not retain caller arrays or depend on source field order", () => {
    const input = structuredClone(sample);
    const cad = buildCad(input);
    const rebuilt = buildCad(Object.fromEntries(Object.entries(sample).reverse()));
    expect(input).toEqual(sample);
    input.topBay[0] = 8;
    expect(JSON.stringify(cad)).toBe(JSON.stringify(rebuilt));
    expect(toDxf(cad)).toBe(toDxf(rebuilt));
  });
});

it("exchanges three GA views with declared layers, metre units, dimensions and lift labels", () => {
  const dxf = toDxf(buildCad(sample)).replaceAll("\r", "");
  expect(dxf).toContain("9\n$INSUNITS\n70\n6\n");
  expect(dxf).toMatch(/0\nENDSEC\n0\nEOF\n$/);
  expect(dxf).not.toMatch(/NaN|Infinity|undefined/);
  const [header, body] = dxf.split("0\nSECTION\n2\nENTITIES\n");
  const records = body!.split(/^0\n(?=LINE|TEXT|CIRCLE)/m).slice(1);
  for (const layer of ["PLAN", "ELEVATION", "ISOMETRIC", "MUDMATS", "DIMENSIONS", "LABELS"]) {
    expect(header).toContain(`2\n${layer}\n`);
    expect(records.some(r => r.includes(`8\n${layer}\n`))).toBe(true);
  }
  for (const label of ["PLAN", "ELEVATION", "ISOMETRIC", "LP1", "LP2", "LP3", "LP4", "44.000 m", "22.000 m"]) {
    expect(records.some(r => r.startsWith("TEXT\n") && r.includes(`1\n${label}\n`))).toBe(true);
  }
  expect(records.filter(r => r.startsWith("LINE\n") && r.includes("8\nISOMETRIC\n"))).toHaveLength(44);
  // Label anchors sit inside the ring rather than on its vertical chords (x = +/-6).
  const lp = records.filter(r => r.startsWith("TEXT\n") && /\nLP[1-4]\n/.test(r));
  for (const record of lp) expect(Math.abs(Number(record.match(/\n10\n([^\n]+)/)?.[1]))).toBeLessThan(6);
  expect(records.filter(r => r.startsWith("TEXT\n") && r.includes("12.000 m"))).toHaveLength(2);
  // Four mat outlines in plan and isometric, plus the two visible plate sections.
  expect(records.filter(r => r.includes("8\nMUDMATS\n"))).toHaveLength(4 * (4 + 4 + 2));
});

it("requires mat coverage of an inclined leg, and accepts exact coverage for a vertical one", () => {
  expect(() => buildCad({ ...sample, mudmat: sample.legDiameter })).toThrow(/footprint/);
  expect(() => buildCad({ ...sample, mudmat: sample.legDiameter, baseBay: sample.topBay })).not.toThrow();
});

it("writes the same exchange artifacts as the core with either --dxf position", () => {
  const root = join(import.meta.dirname, "..");
  const cwd = mkdtempSync(join(root, ".cad-test-"));
  const script = join(root, "scripts/cad/build.mjs");
  const input = join(root, "samples/jacket-lift.cad.json");
  const run = (...args: string[]) => execFileSync(process.execPath, ["--experimental-strip-types", script, ...args], { cwd });
  const read = (file: string) => readFileSync(join(cwd, "public/cad/sample-jacket-lift", file), "utf8");
  try {
    const cad = buildCad(sample);
    run(input);
    expect(JSON.parse(read("manifest.json"))).toEqual(cad);
    run(input, "--dxf");
    expect(read("layout.dxf")).toBe(toDxf(cad));
    run("--dxf", input);
    expect(read("layout.dxf")).toBe(toDxf(cad));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
