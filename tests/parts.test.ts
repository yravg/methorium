import { expect, it } from "vitest";
import { readParts, partsFromCad } from "../src/viewer/lab/parts";
import { buildCad } from "../packages/cad-core";
import recipe from "../samples/jacket-lift.cad.json";
it("preserves the member inventory and four mats", () => {
  const cad = buildCad(recipe);
  expect(readParts(partsFromCad(cad))).toHaveLength(cad.members.length + 4);
});
it("rejects duplicate ids, degenerate shapes and nonfinite coordinates", () => {
  const p = { id: "T", shape: "tube", diameter: 1, a: [0, 0, 0], b: [0, 1, 0] };
  for (const v of [
    [p, p],
    [{ ...p, b: p.a }],
    [{ ...p, shape: "box" }],
    [{ ...p, diameter: Infinity }],
    [],
  ])
    expect(() => readParts(v)).toThrow();
});
import { poses } from "../src/viewer/lab/hinges";
import { Vector3 } from "three";
it("rotates about offset pivots, composes child transforms and limits travel", () => {
  const base = {
    id: "arm",
    shape: "tube",
    diameter: 0.1,
    a: [1, 0, 0],
    b: [2, 0, 0],
    hinge: { axis: "Z", pivot: [1, 0, 0], stop: 90 },
  };
  const child = {
    ...base,
    id: "tip",
    hinge: { ...base.hinge, parent: "arm", pivot: [2, 0, 0], stop: -90 },
  };
  const parts = readParts([base, child]);
  const [a, b] = poses(parts, 1);
  expect(
    new Vector3(1, 0, 0).applyMatrix4(a!).distanceTo(new Vector3(1, 0, 0)),
  ).toBeLessThan(1e-12);
  expect(
    new Vector3(3, 0, 0).applyMatrix4(b!).distanceTo(new Vector3(2, 1, 0)),
  ).toBeLessThan(1e-12);
  expect(() => readParts([child, base])).toThrow();
  expect(() => poses(parts, 1.01)).toThrow();
  expect(() =>
    readParts([{ ...base, hinge: { ...base.hinge, stop: 999 } }]),
  ).toThrow();
});
it("detects reversed rotations or reflections even with fixed centres", () => {
  const box = { shape: "box", a: [-1, -2, -3], b: [1, 2, 3] };
  const pivot = [0, 0, 0];
  const parts = readParts([
    { ...box, id: "base", hinge: { axis: "Y", pivot, stop: 90 } },
    {
      ...box,
      id: "tool",
      hinge: { axis: "X", pivot, stop: 90, parent: "base" },
    },
  ]);
  for (const f of [0, 0.125, 0.5, 0.875, 1]) {
    const m = poses(parts, f)[1]!;
    const s = Math.sin((f * Math.PI) / 2),
      c = Math.cos((f * Math.PI) / 2);
    const expected = new Vector3(
      c + s * (2 * s + 3 * c),
      2 * c - 3 * s,
      c * (2 * s + 3 * c) - s,
    );
    expect(
      new Vector3(1, 2, 3).applyMatrix4(m).distanceTo(expected),
    ).toBeLessThan(1e-12);
    expect(m.determinant()).toBeCloseTo(1, 12);
  }
});
