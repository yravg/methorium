import { Matrix4, Vector3 } from "three";
import type { Part } from "./parts";

export type Hinge = {
  pivot: [number, number, number];
  axis: "X" | "Y" | "Z";
  stop: number;
  parent?: string;
};
export function readHinge(
  value: unknown,
  earlier: Set<string>,
): Hinge | undefined {
  if (value === undefined) return;
  const h = value as Hinge;
  if (
    !h ||
    Object.keys(h).some(
      (k) => !["pivot", "axis", "stop", "parent"].includes(k),
    ) ||
    !Array.isArray(h.pivot) ||
    h.pivot.length !== 3 ||
    !h.pivot.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000) ||
    !["X", "Y", "Z"].includes(h.axis) ||
    !Number.isFinite(h.stop) ||
    Math.abs(h.stop) > 180 ||
    !h.stop ||
    (h.parent !== undefined && !earlier.has(h.parent))
  )
    throw Error("Invalid hinge or missing earlier parent");
  return h;
}
// Bind-pose pivots and axes are in assembly space. Apply the parent transform last.
export function poses(parts: Part[], fraction: number) {
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1)
    throw Error("Joint control outside limits");
  const frames = new Map<string, Matrix4>();
  return parts.map((p) => {
    const m = new Matrix4(),
      h = p.hinge;
    if (h) {
      const [x, y, z] = h.pivot;
      const axis = new Vector3(
        +(h.axis === "X"),
        +(h.axis === "Y"),
        +(h.axis === "Z"),
      );
      m.makeTranslation(x, y, z)
        .multiply(
          new Matrix4().makeRotationAxis(
            axis,
            (fraction * h.stop * Math.PI) / 180,
          ),
        )
        .multiply(new Matrix4().makeTranslation(-x, -y, -z));
      if (h.parent !== undefined) m.premultiply(frames.get(h.parent)!);
    }
    frames.set(p.id, m);
    return m;
  });
}
