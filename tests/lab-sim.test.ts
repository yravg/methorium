import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { defaultSettings, simulate } from "../services/solvers";

// Straight-sided 6 x 8 x 6 m frame: corner radius 5, sling rise 12, length 13.
function frame(): Parameters<typeof simulate>[0] {
  const id = "sample-jacket-lift";
  const liftPoints = [[-3,-4], [3,-4], [3,4], [-3,4]].map(([x,z]) => ({x: x!, y: 6, z: z!}));
  const base = liftPoints.map(p => ({...p, y: 0}));
  const members = liftPoints.flatMap((p, i) => {
    const j = (i + 1) % 4;
    const tube = {diameter: 0.5, wall: 0.05};
    return [
      {id: `leg-${i+1}`, a: base[i]!, b: p, diameter: 1, wall: 0.1},
      {id: `ring-1-${i+1}`, a: base[i]!, b: base[j]!, ...tube},
      {id: `ring-2-${i+1}`, a: p, b: liftPoints[j]!, ...tube},
      {id: `brace-1-${i+1}-a`, a: base[i]!, b: liftPoints[j]!, ...tube},
      {id: `brace-1-${i+1}-b`, a: p, b: base[j]!, ...tube},
    ];
  });
  const volume = Math.PI * (24 * 0.09 + (56 + 4 * (10 + Math.sqrt(72))) * 0.0225) + 1.6;
  return {
    fictional: true, id, mass: volume * 7.85, volume, members, liftPoints,
    recipe: { fictional: true, id, topBay: [6,8], baseBay: [6,8], height: 6, levels: 2,
      legDiameter: 1, legWall: 0.1, braceDiameter: 0.5, braceWall: 0.05,
      slingLength: 13, mudmat: 2, matThickness: 0.1, density: 7.85 },
    bounds: {min: {x: -4, y: 0, z: -5}, max: {x: 4, y: 6, z: 5}},
    cog: {x: 0, y: 3 - 2.95 * 1.6 / volume, z: 0},
  };
}

it("balances the dry hook and resolves the sling resultant against leg steel, not gross OD", () => {
  const cad = frame();
  const before = structuredClone(cad);
  const sim = simulate(cad, defaultSettings);
  expect(sim).toEqual(simulate(cad, defaultSettings));
  expect(cad).toEqual(before);
  expect(sim).toMatchObject({fictional: true, method: "analytical", id: cad.id, recipe: cad.recipe});
  expect(sim.hookLoad).toBeCloseTo(cad.mass * 1.15, 10);
  expect(sim.tensions).toHaveLength(4);
  expect(sim.stressMPa).toHaveLength(4);
  for (const t of sim.tensions) expect(4 * t * 12 / 13).toBeCloseTo(sim.hookLoad, 10);
  const stress = sim.hookLoad * 13 / 48 * 9.80665 / (1000 * Math.PI * 0.09);
  for (const s of sim.stressMPa) expect(s).toBeCloseTo(stress, 10);
  expect(sim.utilization).toBeCloseTo(stress / 355, 10);
});

it("sums unshielded areas, scales drag as speed squared, and envelopes mat reactions", () => {
  const cad = frame();
  const run = (current: number) => simulate(cad, {...defaultSettings, current});
  const still = run(0), flow = run(1);
  const frameArea = 24 + 28 + 2 * (10 + Math.sqrt(72));
  const matArea = 0.8 * Math.SQRT2;
  const pressure = 0.5 * 1.025 * 1.2;
  expect(still.dragKN).toBe(0);
  expect(flow.dragKN).toBeCloseTo(pressure * (frameArea + matArea), 9);
  expect(run(2).dragKN).toBeCloseTo(4 * flow.dragKN, 9);
  const moment = pressure * (3 * frameArea + 0.05 * matArea);
  expect(still.bearingKPa).toBeCloseTo(still.hookLoad * 9.80665 / 16, 9);
  expect(flow.bearingKPa).toBeCloseTo(still.bearingKPa + moment * (5 / 24) / 8, 9);
  // First loss of contact uses the unfactored, flooded weight, even at high lift DAF.
  const wetWeight = (cad.mass - 1.025 * cad.volume) * 9.80665;
  const critical = Math.sqrt(wetWeight / 4 / (moment * (5 / 24) / 2));
  expect(() => run(critical * 0.999)).not.toThrow();
  expect(() => simulate(cad, {...defaultSettings, daf: 2, current: critical * 1.001})).toThrow(/uplift/i);
});

it("never clips loads to capacities or interprets a speed limit as actual speed", () => {
  const reference = simulate(frame(), defaultSettings);
  const settings = {...defaultSettings, hookLimit: 1, slingLimit: 1, speedLimit: 0.1, yieldMPa: 1};
  const result = simulate(frame(), settings);
  expect(result).toEqual({...reference, settings, utilization: Math.max(...reference.stressMPa)});
});

it("rejects invalid settings, including numerical overflow", () => {
  for (const patch of [{daf: 0.9}, {current: -1}, {hookLimit: NaN}, {slingLimit: Infinity},
    {yieldMPa: 0}, {speedLimit: 0}, {daf: Number.MAX_VALUE}]) {
    expect(() => simulate(frame(), {...defaultSettings, ...patch})).toThrow();
  }
});

it("rejects stale, asymmetric or degenerate geometry rather than inventing reactions", () => {
  const reject = (edit: (cad: ReturnType<typeof frame>) => void) => {
    const cad = frame();
    edit(cad);
    expect(() => simulate(cad, defaultSettings)).toThrow();
  };
  reject(c => c.recipe.id = "different");
  reject(c => c.mass = 0);
  reject(c => c.id = c.recipe.id = "Bad_ID");
  reject(c => c.members[0]!.diameter = 0.9);
  reject(c => c.recipe.legWall = 0.05);
  reject(c => { c.volume /= 2; c.mass /= 2; });
  reject(c => c.cog.x = 1);
  reject(c => c.liftPoints.reverse());
  reject(c => c.members.pop());
  reject(c => c.members[0]!.a = c.members[0]!.b);
  reject(c => c.recipe.slingLength = 5);
  reject(c => c.recipe.legWall = 0.5);
  reject(c => c.recipe.mudmat = 12);
});

it("runs native TS from a recipe, refuses traversal and stale CAD before writing", () => {
  const cwd = mkdtempSync(join(tmpdir(), "methorium-sim-"));
  try {
    const cad = frame();
    const input = join(cwd, "recipe.json");
    const output = join(cwd, "public/sim", cad.id, "manifest.json");
    const run = () => spawnSync(process.execPath, [resolve("scripts/sim-run.mjs"), input], {cwd, encoding: "utf8"});
    const dir = join(cwd, "public/cad", cad.id);
    mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(cad));
    writeFileSync(input, JSON.stringify(cad.recipe));
    const ok = run();
    expect(ok.status, ok.stderr).toBe(0);
    const text = readFileSync(output, "utf8");
    expect(JSON.parse(text)).toEqual(simulate(cad, defaultSettings));
    writeFileSync(input, JSON.stringify({...cad.recipe, slingLength: 12}));
    expect(run().status).not.toBe(0);
    expect(readFileSync(output, "utf8")).toBe(text);
    writeFileSync(input, JSON.stringify({...cad.recipe, id: "../sim"}));
    expect(run().stderr).toMatch(/invalid.*id/i);
  } finally {
    rmSync(cwd, {recursive: true, force: true});
  }
});
