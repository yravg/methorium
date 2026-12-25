import { describe, expect, it } from "vitest";
import { compile, evaluate, parseProcedure, type CompileResult } from "../src/core";
import { compileLinked } from "../src/core/linked";
import { parsed, rawSample } from "./helpers";

const id = "sample-jacket-lift";
const cadManifest = `cad/${id}/manifest.json`;
const simManifest = `sim/${id}/manifest.json`;
const linked = () => ({ ...rawSample(), cadManifest, simManifest });

// Independent, fictional two-plane fixture. No dependency on either manifest writer.
function manifests() {
  const recipe = {
    fictional: true, id, height: 40, topBay: [10, 12], baseBay: [20, 24], levels: 2,
    legDiameter: 1.5, legWall: 0.05, braceDiameter: 0.6, braceWall: 0.02,
    mudmat: 5, matThickness: 0.05, density: 7.85, slingLength: 22,
  };
  const corners = (x: number, y: number, z: number) => [
    { x: -x, y, z: -z }, { x, y, z: -z }, { x, y, z }, { x: -x, y, z },
  ];
  const base = corners(10, 0, 12);
  const liftPoints = corners(5, 40, 6);
  const members = base.flatMap((a, i) => {
    const j = (i + 1) % 4;
    const b = liftPoints[i]!;
    const brace = { diameter: 0.6, wall: 0.02 };
    return [
      { id: `leg-${i + 1}`, a, b, diameter: 1.5, wall: 0.05 },
      { id: `ring-1-${i + 1}`, a, b: base[j]!, ...brace },
      { id: `ring-2-${i + 1}`, a: b, b: liftPoints[j]!, ...brace },
      { id: `brace-1-${i + 1}-a`, a, b: liftPoints[j]!, ...brace },
      { id: `brace-1-${i + 1}-b`, a: base[j]!, b, ...brace },
    ];
  });
  const cad = {
    fictional: true, id, recipe, mass: 785, volume: 100, cog: { x: 0, y: 16, z: 0 }, liftPoints, members,
    bounds: { min: { x: -12.5, y: 0, z: -14.5 }, max: { x: 12.5, y: 40, z: 14.5 } },
  };
  const sim = {
    fictional: true, id, recipe: structuredClone(recipe), method: "analytical",
    settings: { daf: 1.15, current: 1.2, hookLimit: 850, slingLimit: 240, yieldMPa: 355, speedLimit: 0.01 },
    hookLoad: 785 * 1.15, tensions: [238, 238, 238, 245], stressMPa: [350, 350, 360, 350],
    utilization: 360 / 355, dragKN: 120, bearingKPa: 77,
  };
  return { cad, sim };
}

function steps(result: CompileResult, code: string) {
  return result.findings.filter((f) => f.code === code).map((f) => f.stepId);
}

function blocked(result: CompileResult, code: string) {
  expect(result.findings).toContainEqual(expect.objectContaining({ code, severity: "error" }));
  expect(result.timeline).toMatchObject({ actors: {}, steps: [], duration: 0 });
  expect(Object.keys(result.timeline.actors)).toHaveLength(0);
}

describe("manifest links", () => {
  it.each(["/cad/a/manifest.json", "cad/../manifest.json", "cad/a%2fb/manifest.json", "cad/a/manifest.json?x",
    "cad/a/manifest.json\n", "cad/a/b/manifest.json", "cad\\a\\manifest.json", "sim/a/manifest.json"])("rejects %s", (path) => {
    expect(parseProcedure({ ...rawSample(), cadManifest: path }).ok).toBe(false);
  });

  it("leaves unlinked compilation unchanged; unresolved declared links never use authored values", () => {
    const { cad, sim } = manifests();
    expect(compileLinked(parsed(), cad, sim)).toEqual(compile(parsed()));
    const p = parsed(linked());
    blocked(compile(p), "manifest-unresolved");
    blocked(compileLinked(p, undefined, sim), "cad-missing");
    blocked(compileLinked(p, cad, null), "sim-missing");
    blocked(compileLinked({ ...p, cadManifest: undefined }, cad, sim), "cad-missing");
    blocked(compileLinked({ ...p, simManifest: "sim/other/manifest.json" }, cad, sim), "sim-mismatch");
    blocked(compileLinked(p, { ...cad, id: "other" }, sim), "cad-mismatch");
    blocked(compileLinked(p, cad, { ...sim, recipe: { ...sim.recipe, id: "other" } }), "sim-mismatch");
    blocked(compileLinked(p, cad, { ...sim, recipe: { ...sim.recipe, legWall: 0.04 } }), "sim-stale");
    blocked(compileLinked({ ...p, actors: { ...p.actors, other: p.actors.jacket! } }, cad, sim), "cad-target");
  });

  it("matches exact recipe values independently of field order and rejects stale results", () => {
    const p = parsed(linked());
    const { cad, sim } = manifests();
    const reordered = Object.fromEntries(Object.entries(sim.recipe).reverse());
    expect(compileLinked(p, cad, { ...sim, recipe: reordered })).toEqual(compileLinked(p, cad, sim));
    blocked(compileLinked(p, cad, { ...sim, hookLoad: sim.hookLoad + 1 }), "sim-stale");
    blocked(compileLinked(p, cad, { ...sim, utilization: 1 }), "sim-invalid");
    blocked(compileLinked(p, { ...cad, recipe: { ...cad.recipe, legWall: 0.01 } }, sim), "cad-invalid");
  });

  it("rejects oversized results without passing arbitrary array lengths to calculations", () => {
    const { cad, sim } = manifests();
    blocked(compileLinked(parsed(linked()), cad, { ...sim, stressMPa: Array(150_000).fill(1) }), "sim-invalid");
  });

  it("rejects malformed or physically invalid values, including nested fields", () => {
    const p = parsed(linked());
    const { cad, sim } = manifests();
    for (const override of [
      { fictional: false }, { volume: 0 }, { mass: Infinity }, { mass: 2 }, { extra: true },
      { members: [] }, { liftPoints: [...cad.liftPoints].reverse() }, { cog: { x: NaN, y: 1, z: 0 } },
      ...[{ legWall: 0.75 }, { braceWall: -1 }, { mudmat: 21 }, { slingLength: 7 }, { levels: 1 }]
        .map((change) => ({ recipe: { ...cad.recipe, ...change } })),
    ]) blocked(compileLinked(p, { ...cad, ...override }, sim), "cad-invalid");
    for (const override of [
      { method: "other" }, { stressMPa: [5] }, { tensions: [1, 2, 3, NaN] }, { hookLoad: -1 }, { utilization: Infinity },
      ...[{ daf: 0.5 }, { speedLimit: 0 }, { current: -1 }, { hookLimit: NaN }, { extra: true }]
        .map((change) => ({ settings: { ...sim.settings, ...change } })),
    ]) blocked(compileLinked(p, cad, { ...sim, ...override }), "sim-invalid");
  });
});

describe("linked compilation", () => {
  it("inherits CAD before compiling, preserves assumed rigging mass and passes voice-over options through", () => {
    const { cad } = manifests();
    const p = parsed({ ...rawSample(), cadManifest });
    const before = structuredClone({ p, cad });
    const result = compileLinked(p, cad, undefined, { voiceOver: {
      standard: "1.1.0", profile: { encoding: { lead_in: 0.25 } },
      items: [{ id: "s1", text: p.steps[0]!.title, spoken: "Sail.", duration: 19 }],
    } });
    const { timeline } = result;
    expect(timeline.narration[0]?.clipSeconds).toBe(19);
    expect(timeline.actors.jacket?.params).toEqual({ legs: 4, height: 40, topBay: [10, 12], baseBay: [20, 24],
      levels: 2, legDiameter: 1.5, mudmat: 5, mass: 785 });
    expect(timeline.actors.slings?.params).toEqual({ slingLength: 22, mass: 25 });
    expect(timeline.assumed).not.toContain("jacket.mass");
    expect(timeline.assumed).toContain("slings.mass");
    const scene = evaluate(timeline, timeline.steps[2]!.motionEnd);
    expect(scene.cranes.hlv?.hookLoad).toBe(810);
    expect(scene.cranes.hlv?.hookElevation).toBeCloseTo(10 + 40 + Math.sqrt(22 ** 2 - 61));
    expect({ p, cad }).toEqual(before);
  });

  it("reports limit exceedances only during moving, supported Steps including set-down, never a free hook", () => {
    const { cad, sim } = manifests();
    const p = parsed(linked());
    const result = compileLinked(p, cad, sim);
    for (const code of ["sim-hook-limit", "sim-sling-limit", "sim-yield"]) {
      expect(steps(result, code)).toEqual(["s3", "s5", "s6", "s7", "s8"]);
    }
    expect(steps(result, "sim-splash-speed")).toEqual(["s6"]);
    expect(result.findings.find((f) => f.code === "sim-splash-speed")?.message).toContain("0.0111 m/s");
    expect(compileLinked(p, cad, sim)).toEqual(result);
  });

  it("uses actual seabed-clamped displacement and procedure time, not target, pace, or a previous Step", () => {
    const { cad, sim } = manifests();
    const raw = rawSample();
    raw.steps[5].pace = 4;
    raw.steps[5].toElevation = -100;
    raw.steps[5].duration = 80; // 48 m / 4800 s equals the limit
    raw.steps.splice(6, 1);
    const result = compileLinked(parsed({ ...raw, cadManifest, simManifest }), cad, sim);
    expect(steps(result, "below-seabed")).toEqual(["s6"]);
    expect(steps(result, "sim-hook-limit")).toEqual(["s3", "s5", "s6"]);
    expect(steps(result, "sim-splash-speed")).toEqual([]);
  });

  it("checks partial submersion and set-down, not dry, fully submerged or other-crane movement", () => {
    const { cad, sim } = manifests();
    const raw = rawSample();
    raw.site.waterDepth = 80;
    raw.actors.spare = raw.actors.hlv;
    raw.steps[4].actor = "spare";
    raw.steps.splice(5, 0, { ...raw.steps[5], id: "dry", toElevation: 1, duration: 1 });
    raw.steps[7].duration = 1;
    raw.steps[8].duration = 1;
    const run = () => compileLinked(parsed({ ...raw, cadManifest, simManifest }), cad, sim);
    expect(steps(run(), "sim-hook-limit")).not.toContain("s5");
    expect(steps(run(), "sim-splash-speed")).toEqual(["s7", "s8"]);
    raw.steps[7].toElevation = -60;
    expect(steps(run(), "sim-splash-speed")).toEqual(["s7"]);
  });
});
