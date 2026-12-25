// Local frame: x east, y above bearing surface, z south. Units: metres and tonnes.
type P = { x: number; y: number; z: number };
type Bay = [number, number];
export type Recipe = {
  fictional: true;
  id: string;
  height: number;
  topBay: Bay;
  baseBay: Bay;
  levels: number;
  legDiameter: number;
  legWall: number;
  braceDiameter: number;
  braceWall: number;
  mudmat: number;
  matThickness: number;
  density: number;
  slingLength: number;
};
export type Cad = {
  fictional: true;
  id: string;
  recipe: Recipe;
  mass: number;
  volume: number;
  cog: P;
  liftPoints: P[];
  bounds: { min: P; max: P };
  members: { id: string; a: P; b: P; diameter: number; wall: number }[];
};

function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new Error(`CAD: ${message}`);
}

function positive(value: unknown, key: string): number {
  check(typeof value === "number" && Number.isFinite(value) && value > 0, `${key} must be finite and positive`);
  return value;
}

function bay(value: unknown, key: string): Bay {
  check(Array.isArray(value) && value.length === 2, `${key} must be [x, z]`);
  return [positive(value[0], `${key}[0]`), positive(value[1], `${key}[1]`)];
}

function parseRecipe(input: unknown): Recipe {
  check(input && typeof input === "object" && !Array.isArray(input), "expected a recipe object");
  const raw = input as Record<string, unknown>;
  check(raw.fictional === true, "fictional must be true");
  check(typeof raw.id === "string" && /^[a-z][a-z0-9-]*$/.test(raw.id), "expected a lower-case project id");
  const n = (key: keyof Recipe) => positive(raw[key], key);
  const r: Recipe = {
    fictional: true, id: raw.id, height: n("height"),
    topBay: bay(raw.topBay, "topBay"), baseBay: bay(raw.baseBay, "baseBay"), levels: n("levels"),
    legDiameter: n("legDiameter"), legWall: n("legWall"),
    braceDiameter: n("braceDiameter"), braceWall: n("braceWall"),
    mudmat: n("mudmat"), matThickness: n("matThickness"), density: n("density"), slingLength: n("slingLength"),
  };
  for (const key of Object.keys(raw)) check(Object.hasOwn(r, key), `unexpected field ${key}`);
  check(Number.isInteger(r.levels) && r.levels >= 2 && r.levels <= 10, "levels must be an integer from 2 to 10");
  check(2 * r.legWall < r.legDiameter, "legWall must be less than half the legDiameter");
  check(2 * r.braceWall < r.braceDiameter, "braceWall must be less than half the braceDiameter");
  const spacing = r.height / (r.levels - 1);
  check(r.braceDiameter < spacing, "braceDiameter must clear adjacent rings");
  check(r.matThickness < Math.min(r.mudmat, spacing), "matThickness must fit below the next ring and be less than mudmat width");
  for (const axis of [0, 1] as const) {
    const top = r.topBay[axis], base = r.baseBay[axis];
    check(top <= base, "topBay cannot exceed baseBay");
    // The horizontal cut through a battered leg is an ellipse, not the nominal OD circle.
    const footprint = r.legDiameter * Math.hypot(1, (base - top) / (2 * r.height));
    check(top > Math.max(footprint, r.braceDiameter), "topBay cannot clear the tubes");
    check(r.mudmat >= footprint && r.mudmat <= base, "mudmat must cover the leg footprint without overlapping its neighbour");
  }
  check(r.slingLength > Math.hypot(...r.topBay) / 2, "slingLength must exceed the top half-diagonal");
  return r;
}

const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

export function buildCad(input: unknown): Cad {
  const r = parseRecipe(input);
  const planes = Array.from({ length: r.levels }, (_, k) => {
    const t = k / (r.levels - 1);
    const half = (i: 0 | 1) => ((1 - t) * r.baseBay[i] + t * r.topBay[i]) / 2;
    return corners.map(([sx, sz]) => ({ x: sx * half(0), y: t * r.height, z: sz * half(1) }));
  });
  const liftPoints = planes.at(-1)!;
  const members: Cad["members"] = [];
  const add = (id: string, a: P, b: P, diameter = r.braceDiameter, wall = r.braceWall) => {
    members.push({ id, a, b, diameter, wall });
  };
  planes[0]!.forEach((p, i) => add(`leg-${i + 1}`, p, liftPoints[i]!, r.legDiameter, r.legWall));
  planes.forEach((plane, k) => {
    const upper = planes[k + 1];
    plane.forEach((p, i) => {
      const j = (i + 1) % plane.length;
      const id = `${k + 1}-${i + 1}`;
      add(`ring-${id}`, p, plane[j]!);
      if (upper) {
        add(`brace-${id}-a`, p, upper[j]!);
        add(`brace-${id}-b`, plane[j]!, upper[i]!);
      }
    });
  });

  // Gross centreline take-off: net steel sections, no joint deductions. Plan symmetry fixes x and z.
  let volume = 4 * r.mudmat ** 2 * r.matThickness;
  let moment = volume * r.matThickness / 2;
  for (const { a, b, diameter, wall } of members) {
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const steel = Math.PI * wall * (diameter - wall) * length;
    volume += steel;
    moment += steel * (a.y + b.y) / 2;
  }
  const mass = positive(volume * r.density, "mass");
  const cog = { x: 0, y: positive(moment / volume, "centre of gravity"), z: 0 };
  const x = (r.baseBay[0] + r.mudmat) / 2, z = (r.baseBay[1] + r.mudmat) / 2;
  const bounds = { min: { x: -x, y: 0, z: -z }, max: { x, y: r.height, z } };
  return { fictional: true, id: r.id, recipe: r, mass, volume, cog, liftPoints, bounds, members };
}

type XY = [number, number];
type Projection = (p: P) => XY;
const layers = { "0": 7, PLAN: 7, ELEVATION: 7, ISOMETRIC: 7, MUDMATS: 8, DIMENSIONS: 142, LABELS: 132, BORDER: 8 };
type Layer = keyof typeof layers;

/** ASCII DXF, full-size model space. Exploded dimensions also work in primitive-only readers. */
export function toDxf(cad: Cad): string {
  const { recipe: r, bounds: { max: { x, y, z } } } = cad;
  const h = Math.max(y, 2 * x, 2 * z) / 50; // annotation height
  const cos30 = Math.sqrt(3) / 2;
  const elevationX = 2 * x + 15 * h;
  const isoX = elevationX + x + 15 * h + (x + z) * cos30;
  const plan: Projection = p => [p.x, y / 2 - p.z];
  const elevation: Projection = p => [elevationX + p.x, p.y];
  const iso: Projection = p => [isoX + (p.x - p.z) * cos30, p.y - (p.x + p.z) / 2];
  const bottom = Math.min(y / 2 - z, -(x + z) / 2) - 8 * h;
  const top = Math.max(y / 2 + z, y + (x + z) / 2) + 4 * h;
  const left = -x - 9 * h, right = isoX + (x + z) * cos30 + 3 * h;

  const out: (string | number)[] = [];
  let next = 256;
  const handle = () => (next++).toString(16).toUpperCase();
  const section = (name: string) => out.push(0, "SECTION", 2, name);
  section("HEADER");
  out.push(9, "$ACADVER", 1, "AC1015", 9, "$INSUNITS", 70, 6, 9, "$MEASUREMENT", 70, 1,
    9, "$EXTMIN", 10, left, 20, bottom - 9 * h, 30, 0, 9, "$EXTMAX", 10, right, 20, top + 6 * h, 30, 0, 0, "ENDSEC");
  section("TABLES");
  const table = (name: string, count: number) => out.push(0, "TABLE", 2, name, 5, handle(), 100, "AcDbSymbolTable", 70, count);
  table("LTYPE", 1);
  out.push(0, "LTYPE", 5, handle(), 100, "AcDbSymbolTableRecord", 100, "AcDbLinetypeTableRecord",
    2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0, 0, "ENDTAB");
  table("LAYER", Object.keys(layers).length);
  for (const [name, colour] of Object.entries(layers)) {
    out.push(0, "LAYER", 5, handle(), 100, "AcDbSymbolTableRecord", 100, "AcDbLayerTableRecord",
      2, name, 70, 0, 62, colour, 6, "CONTINUOUS");
  }
  out.push(0, "ENDTAB", 0, "ENDSEC");
  section("ENTITIES");
  function entity(type: string, layer: Layer, subclass: string, [u, v]: XY) {
    out.push(0, type, 5, handle(), 100, "AcDbEntity", 8, layer, 100, subclass, 10, u, 20, v, 30, 0);
  }
  function line(layer: Layer, a: XY, b: XY) {
    if (a[0] === b[0] && a[1] === b[1]) return;
    entity("LINE", layer, "AcDbLine", a);
    out.push(11, b[0], 21, b[1], 31, 0);
  }
  function text(at: XY, label: string, size = h, angle = 0, layer: Layer = "LABELS") {
    entity("TEXT", layer, "AcDbText", at);
    out.push(40, size, 1, label, 50, angle, 72, 1, 11, at[0], 21, at[1], 31, 0, 100, "AcDbText");
  }
  function dimension(a: number, b: number, edge: number, offset: number, vertical = false) {
    const v = edge + offset;
    const pt = (s: number, t: number): XY => vertical ? [t, s] : [s, t];
    line("DIMENSIONS", pt(a - h, v), pt(b + h, v));
    for (const s of [a, b]) {
      line("DIMENSIONS", pt(s, edge), pt(s, v + Math.sign(offset) * h));
      line("DIMENSIONS", pt(s - h / 2, v - h / 2), pt(s + h / 2, v + h / 2));
    }
    text(pt((a + b) / 2, v + (vertical ? -0.6 : 0.6) * h), `${(b - a).toFixed(3)} m`, h, vertical ? 90 : 0, "DIMENSIONS");
  }

  const low = bottom - 8 * h, high = top + 4 * h;
  for (const v of [low, bottom + 3 * h, top - 2 * h, high]) line("BORDER", [left, v], [right, v]);
  for (const u of [left, right]) line("BORDER", [u, low], [u, high]);

  // The plan shows the top and base outlines. The south elevation shows only the near face.
  for (const { a, b, id } of cad.members) {
    line("ISOMETRIC", iso(a), iso(b));
    if (a.z > 0 && b.z > 0) line("ELEVATION", elevation(a), elevation(b));
    if (id.startsWith("leg-") || (a.y === b.y && (a.y === 0 || a.y === y))) line("PLAN", plan(a), plan(b));
    if (!id.startsWith("leg-")) continue;
    for (const p of [a, b]) {
      entity("CIRCLE", "PLAN", "AcDbCircle", plan(p));
      out.push(40, r.legDiameter / 2);
    }
    const sectionPoint = (corner: P) => elevation({ ...corner, y: corner.z > a.z ? r.matThickness : 0 });
    const mat = corners.map(([sx, sz]) => ({ x: a.x + sx * r.mudmat / 2, y: 0, z: a.z + sz * r.mudmat / 2 }));
    mat.forEach((p, i) => {
      const q = mat[(i + 1) % 4]!;
      line("MUDMATS", plan(p), plan(q));
      line("MUDMATS", iso(p), iso(q));
      if (a.z > 0) line("MUDMATS", sectionPoint(p), sectionPoint(q));
    });
  }
  cad.liftPoints.forEach((p, i) => {
    const [u, v] = plan(p);
    const size = Math.min(h, r.topBay[0] / 12, r.topBay[1] / 10);
    text([u - Math.sign(u) * 2.5 * size, v + Math.sign(p.z) * 2 * size - size / 2], `LP${i + 1}`, size);
  });
  const [bx, bz] = r.baseBay, [tx, tz] = r.topBay;
  dimension(-bx / 2, bx / 2, (y - bz) / 2, -r.mudmat / 2 - 4 * h);
  dimension((y - bz) / 2, (y + bz) / 2, -bx / 2, -r.mudmat / 2 - 4 * h, true);
  dimension((y - tz) / 2, (y + tz) / 2, tx / 2, x - tx / 2 + 4 * h, true);
  dimension(elevationX - tx / 2, elevationX + tx / 2, y, 4 * h);
  dimension(0, y, elevationX + x, 4 * h, true);
  line("DIMENSIONS", [elevationX + tx / 2, y], [elevationX + x, y]);
  for (const [u, name] of [[0, "PLAN"], [elevationX, "ELEVATION"], [isoX, "ISOMETRIC"]] as const) {
    text([u, top], name, 1.4 * h);
  }
  const mid = (left + right) / 2;
  text([mid, bottom], `${cad.id}  /  JACKET GA  /  FICTIONAL  /  1 UNIT = 1 m`, 1.25 * h);
  text([mid, bottom - 3 * h],
    `LEG OD x WALL ${r.legDiameter} x ${r.legWall} m    BRACES ${r.braceDiameter} x ${r.braceWall} m    4 MUDMATS ${r.mudmat} x ${r.mudmat} x ${r.matThickness} m`);
  text([mid, bottom - 6 * h],
    `GROSS STEEL ${cad.mass.toFixed(2)} t    COG +${cad.cog.y.toFixed(3)} m    CENTRELINES / NO JOINT DEDUCTIONS`);
  out.push(0, "ENDSEC", 0, "EOF");
  return out.map(tag => typeof tag === "number" ? +tag.toFixed(9) : tag).join("\n") + "\n";
}
