import type { Metres } from "../../core/units";
export type Point = { x: Metres; z: Metres };
type Line = { kind: "line"; a: Point; b: Point; length: Metres };
type Circle = { kind: "circle"; a: Point; radius: Metres };
export type Shape = Line | Circle;
export type Extrusion = { kind: "extrude"; profile: Shape; height: Metres; area?: number; volume?: number };
export type Entry = Shape | Extrusion | { kind: "measure"; a: Point; b: Point; length: Metres } | { kind: "underlay"; shapes: Shape[] };
export const isShape = (e: Entry): e is Shape => e.kind === "line" || e.kind === "circle";
export const examples = { LINE: "0,0 3,4", CIRCLE: "0,0 2", OFFSET: "1", MEASURE: "0,0 3,4", EXTRUDE: "3" };
const aliases = new Map(Object.entries({ L: "LINE", C: "CIRCLE", O: "OFFSET", M: "MEASURE", DIST: "MEASURE", D: "MEASURE", E: "EXTRUDE", EXT: "EXTRUDE", U: "UNDO", F: "FIT" }));
export const verb = (s: string) => aliases.get(s.toUpperCase()) ?? s.toUpperCase();

function scalar(raw: string): number {
  if (raw.length > 64 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(Number(raw))) throw Error("Expected a finite number.");
  return Number(raw);
}
function point(x: number, z: number): Point {
  if (!(Math.max(Math.abs(x), Math.abs(z)) <= 1e6)) throw Error("Coordinate limit: ±1,000,000 m.");
  return { x: x || 0, z: z || 0 };
}
function size(n: number) {
  if (!(n >= 1e-6 && n <= 1e6)) throw Error("Size must be positive and within 0.000001 to 1,000,000 m.");
  return n;
}
function line(a: Point, b: Point): Line {
  return { kind: "line", a, b, length: size(Math.hypot(b.x - a.x, b.z - a.z)) };
}
function circle(a: Point, radius: Metres): Circle {
  return { kind: "circle", a, radius: size(radius) };
}

export function command(input: string, history: Entry[]): Exclude<Entry, {kind: "underlay"}> {
  const [token = "", ...parts] = input.trim().split(/\s*,\s*|\s+/);
  const op = verb(token);
  if (!Object.hasOwn(examples, op)) throw Error("Use L, C, O, M, EXT, U or FIT.");
  const example = examples[op as keyof typeof examples];
  if (parts.length !== example.split(/[ ,]/).length) throw Error(`Try ${op} ${example}`);
  const [x = 0, z = 0, u = 0, v = 0] = parts.map(scalar);
  if (op === "CIRCLE") return circle(point(x, z), u);
  if (op === "LINE" || op === "MEASURE") {
    const segment = line(point(x, z), point(u, v));
    return op === "LINE" ? segment : { ...segment, kind: "measure" };
  }
  const p = history.filter(isShape).at(-1);
  if (!p) throw Error("Sketch a line or circle first.");
  if (op === "EXTRUDE") {
    const height = size(x);
    return { kind: "extrude", profile: p, height, ...(p.kind === "line"
      ? { area: p.length * height } : { volume: Math.PI * p.radius ** 2 * height }) };
  }
  size(Math.abs(x));
  if (p.kind === "circle") return circle(p.a, p.radius + x);
  const dx = (p.a.z - p.b.z) / p.length, dz = (p.b.x - p.a.x) / p.length;
  const shift = (q: Point) => point(q.x + dx * x, q.z + dz * x);
  return line(shift(p.a), shift(p.b));
}

// ASCII group pairs only. A DXF Y coordinate points north, i.e. toward negative local Z.
export const maxBytes = 1_048_576;
export function readDxf(text: string): Shape[] {
  if (text.length > maxBytes || /[^\t\n\r -~]/.test(text)) throw Error("Use ASCII DXF up to 1 MiB.");
  const rows = text.trim().split(/\r\n?|\n/);
  if (rows.length % 2 || rows.length > 200_000) throw Error("Invalid or oversized DXF group list.");
  const shapes: Shape[] = [];
  let section = "", entity = "", units = 1, readUnits = false;
  const fields = new Map<number, string>();
  function flush() {
    if (section !== "ENTITIES" || (entity !== "LINE" && entity !== "CIRCLE")) return;
    if (shapes.length >= 2000) throw Error("Maximum 2,000 DXF shapes.");
    const n = (key: number) => scalar(fields.get(key) ?? "") * units;
    const a = point(n(10), -n(20));
    shapes.push(entity === "LINE" ? line(a, point(n(11), -n(21))) : circle(a, n(40)));
  }
  for (let i = 0; i < rows.length; i += 2) {
    const code = scalar(rows[i]!.trim()), value = rows[i + 1]!.trim().toUpperCase();
    if (code === 0) {
      flush();
      fields.clear();
      entity = value;
      if (value === "ENDSEC") section = "";
      if (value === "EOF") break;
    } else if (entity === "SECTION" && code === 2) {
      section = value;
      entity = "";
    } else if (section === "HEADER" && code === 9) readUnits = value === "$INSUNITS";
    else if (section === "HEADER" && readUnits && code === 70) {
      const factor = [1, 0.0254, 0.3048, 1609.344, 0.001, 0.01, 1, 1000][scalar(value)];
      if (!factor) throw Error("Unsupported DXF units. Export in metres.");
      units = factor;
      readUnits = false;
    } else fields.set(code, value);
  }
  if (entity !== "EOF" || section) throw Error("Incomplete DXF. Expected ENDSEC and EOF.");
  if (!shapes.length) throw Error("No LINE or CIRCLE in DXF ENTITIES.");
  return shapes;
}

export function writeDxf(history: Entry[]): string {
  const rows: (string | number)[] = [0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 6, 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES"];
  const heights = new Map<Shape, number>();
  for (const e of history) if (e.kind === "extrude") heights.set(e.profile, e.height);
  for (const e of history.filter(isShape)) {
    rows.push(0, e.kind.toUpperCase(), 8, "SKETCH", 10, e.a.x, 20, -e.a.z, 30, 0);
    if (e.kind === "circle") rows.push(40, e.radius);
    else rows.push(11, e.b.x, 21, -e.b.z, 31, 0);
    if (heights.has(e)) rows.push(39, heights.get(e)!);
  }
  return [...rows, 0, "ENDSEC", 0, "EOF", ""].join("\r\n");
}
