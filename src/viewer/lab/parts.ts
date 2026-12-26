import { readHinge, type Hinge } from "./hinges";
import type { Cad } from "./modelDrawing";
type Vec = [number, number, number];
export type Part = {
  id: string;
  shape: "tube" | "box";
  a: Vec;
  b: Vec;
  diameter?: number;
  hinge?: Hinge;
};
// Tube endpoints or opposing corners in metres. A review representation only.
export function partsFromCad(cad: Cad): Part[] {
  const parts: Part[] = cad.members.map(({ id, a, b, diameter }) => ({
    id,
    shape: "tube",
    a: [a.x, a.y, a.z],
    b: [b.x, b.y, b.z],
    diameter,
  }));
  const { baseBay, mudmat, matThickness } = cad.recipe;
  const m = mudmat / 2;
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const x = (i * baseBay[0]) / 2,
        z = (j * baseBay[1]) / 2;
      parts.push({
        id: "Mat " + (parts.length - cad.members.length + 1),
        shape: "box",
        a: [x - m, -matThickness, z - m],
        b: [x + m, 0, z + m],
      });
    }
  return parts;
}
export function readParts(input: unknown): Part[] {
  if (!Array.isArray(input) || !input.length || input.length > 2000)
    throw Error("Expected 1–2000 parts");
  const ids = new Set<string>();
  const vector = (p: unknown): p is Vec =>
    Array.isArray(p) &&
    p.length === 3 &&
    p.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000);
  return input.map((item: Part) => {
    if (
      !item ||
      Object.keys(item).some(
        (k) => !["id", "shape", "a", "b", "diameter", "hinge"].includes(k),
      )
    )
      throw Error("Invalid part");
    const { id, shape, a, b, diameter } = item;
    if (
      typeof id !== "string" ||
      !id.trim() ||
      id.length > 100 ||
      ids.has(id) ||
      !vector(a) ||
      !vector(b)
    )
      throw Error("Duplicate part or invalid coordinates");
    const hinge = readHinge(item.hinge, ids);
    ids.add(id);
    if (
      shape === "tube" &&
      typeof diameter === "number" &&
      diameter > 0 &&
      diameter <= 10000 &&
      a.some((x, i) => x !== b[i])
    )
      return { id, shape, a, b, diameter, hinge };
    if (
      shape === "box" &&
      !("diameter" in item) &&
      a.every((x, i) => x !== b[i])
    )
      return { id, shape, a, b, hinge };
    throw Error("Invalid part geometry");
  });
}
