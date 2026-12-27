import { solveLift, type Edits } from "./lift";
import { buildCad, type Cad, type Recipe } from "../../../packages/cad-core";
import { defaultSettings, simulate, type Settings, type Sim } from "../../../services/solvers";
import { parseProcedure } from "../../core/schema";
import recipe from "../../../samples/jacket-lift.cad.json";

export type Design = {
  cad: Cad & { edits?: Edits; plates?: {id:string; side:number; thickness:number; center:Cad["cog"]}[] };
  sim: Sim & { edits?: Edits; tiltDeg?: number };
};
export type Stage = "cad" | "sim" | "procedure";
export function solveDesign(input: unknown, settings: Settings, edits?: Edits): Design {
  const cad = buildCad(input);
  if (cad.id !== recipe.id) throw new Error("This viewer expects the four-leg jacket sample.");
  if (edits && Object.keys(edits).length) return solveLift(cad.recipe, edits, settings);
  const sim = simulate(cad, settings);
  return { cad, sim };
}

// Only validated numeric design inputs travel in a link, never a file or the user's sketch.
export function readDesign(params: URLSearchParams): Design {
  const read = (name: string, fallback: unknown) => {
    const value = params.get(name);
    if (value === null) return fallback;
    if (value.length > (name === "parts" ? 16384 : 2048)) throw new Error("Design link exceeds the input limit.");
    return JSON.parse(value);
  };
  const edits = read("parts", undefined);
  if (params.has("parts") && (!edits || Array.isArray(edits) || typeof edits !== "object" || !Object.keys(edits).length))
    throw Error("Invalid part edits");
  return solveDesign(read("geometry", recipe), read("loads", defaultSettings),edits);
}
export function updateQuery(url: URL, stage: Stage, design: Design) {
  const q = url.searchParams;
  q.set("mode", stage);
  q.set("geometry", JSON.stringify(design.cad.recipe));
  if (design.cad.edits) q.set("parts",JSON.stringify(design.cad.edits));
  else q.delete("parts");
  q.set("loads", JSON.stringify(design.sim.settings));
}

export function linkProcedure(source: unknown, { cad }: Design) {
  const raw = parseProcedure(source);
  if (!raw.ok) throw new Error("Invalid Procedure.");
  const { id } = cad;
  if (raw.procedure.id !== id) throw new Error("The design belongs to another Procedure.");
  return { ...raw.procedure, cadManifest: `cad/${id}/manifest.json`, simManifest: `sim/${id}/manifest.json` };
}

// Strict recomputation: an edited force, incomplete member list or stale result is not a review.
export function parseReview(file: unknown): Design {
  const d = file as Design;
  const checked = solveDesign(d?.cad?.recipe, d?.sim?.settings, d?.cad?.edits);
  if (
    JSON.stringify(checked.cad) !== JSON.stringify(d.cad) ||
    JSON.stringify(checked.sim) !== JSON.stringify(d.sim)
  ) {
    throw new Error("Review does not match the recalculated design. Import the CAD recipe instead.");
  }
  return checked;
}
export function takeoff(cad: Design["cad"]) {
  const { density, mudmat, matThickness } = cad.recipe;
  const lines = ["part,quantity,length_m,diameter_or_width_m,wall_or_thickness_m,gross_mass_t"];
  for (const { id, a, b, diameter, wall } of cad.members) {
    const length = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const mass = Math.PI * wall * (diameter - wall) * length * density;
    lines.push([id, 1, length.toFixed(5), diameter, wall, mass.toFixed(5)].join(","));
  }
  if (cad.plates) for (const {id,side,thickness} of cad.plates)
    lines.push([id,1,side,side,thickness,(side*side*thickness*density).toFixed(5)].join(","));
  else lines.push(
    ["mudmat", 4, mudmat, mudmat, matThickness, (4 * mudmat ** 2 * matThickness * density).toFixed(5)].join(
      ",",
    ),
  );
  return lines.join("\r\n") + "\r\n";
}
export type { Recipe, Settings };
