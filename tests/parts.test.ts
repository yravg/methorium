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
