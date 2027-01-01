/**
 * Pure offline Python (`build123d`) editor helpers for `src/viewer/studioTab.ts`.
 * Zero external CDN or runtime dependencies — runs 100% offline from the local Vite bundle.
 */

export interface StudioParams {
  height: number;
  baseWidth: number;
  legDiameter: number;
  mudmat: number;
}

export const DEFAULT_STUDIO_PARAMS: StudioParams = {
  height: 32,
  baseWidth: 18,
  legDiameter: 1.5,
  mudmat: 6,
};

export interface PythonTemplate {
  readonly id: string;
  readonly label: string;
  readonly modelName: string;
  readonly code: string;
}

export function buildScriptFromParams(p: StudioParams): string {
  const legR = Math.max(p.legDiameter / 2, 0.1).toFixed(2);
  return `from build123d import *

# Fictional 4-Leg Jacket (Design it -> Try it -> Build it)
HEIGHT = ${p.height.toFixed(1)}
BASE_W = ${p.baseWidth.toFixed(1)}
LEG_R = ${legR}
MUDMAT = ${p.mudmat.toFixed(1)}

with BuildPart() as part:
    for sx in (-BASE_W / 2, BASE_W / 2):
        for sy in (-BASE_W / 2, BASE_W / 2):
            with Locations((sx, sy, HEIGHT / 2)):
                Cylinder(radius=LEG_R, height=HEIGHT)
            with Locations((sx, sy, 0.25)):
                Box(MUDMAT, MUDMAT, 0.5)
    with Locations((0, 0, HEIGHT)):
        Box(BASE_W + LEG_R * 2, BASE_W + LEG_R * 2, 0.6)

export_step(part.part, OUT_STEP)
export_gltf(part.part, OUT_GLB)
`;
}

export const PYTHON_TEMPLATES: readonly PythonTemplate[] = [
  {
    id: "jacket-4leg",
    label: "4-Leg Jacket (Parametric)",
    modelName: "studio-jacket",
    code: buildScriptFromParams(DEFAULT_STUDIO_PARAMS),
  },
  {
    id: "spreader-bar",
    label: "Offshore Spreader Bar",
    modelName: "spreader-bar",
    code: `from build123d import *

# Fictional Offshore Spreader Bar (L = 16 m, OD = 0.8 m)
SPAN = 16.0
OD = 0.80
WALL = 0.035

with BuildPart() as part:
    with Locations((0, 0, 0)):
        Cylinder(radius=OD / 2, height=SPAN, rotation=(0, 90, 0))
    for sx in (-SPAN / 2 + 0.6, SPAN / 2 - 0.6):
        with Locations((sx, 0, OD * 0.55)):
            Box(0.45, 0.08, 0.65)

export_step(part.part, OUT_STEP)
export_gltf(part.part, OUT_GLB)
`,
  },
  {
    id: "padeye-lug",
    label: "Heavy Lift Padeye Lug",
    modelName: "padeye-lug",
    code: `from build123d import *

# Fictional 250 t Padeye with Cheek Plates
MAIN_T = 0.08
CHEEK_T = 0.04
PIN_R = 0.095

with BuildPart() as part:
    Box(1.2, MAIN_T, 0.9)
    with Locations((0, 0, 0.25)):
        Cylinder(radius=0.28, height=MAIN_T + 2 * CHEEK_T, rotation=(90, 0, 0))
        Cylinder(radius=PIN_R, height=MAIN_T + 2 * CHEEK_T + 0.02, rotation=(90, 0, 0), mode=Mode.SUBTRACT)

export_step(part.part, OUT_STEP)
export_gltf(part.part, OUT_GLB)
`,
  },
  {
    id: "mudmat-frame",
    label: "Subsea Mudmat Frame",
    modelName: "mudmat-frame",
    code: `from build123d import *

# Fictional 6 m x 6 m Subsea Mudmat with Skirts
SIDE = 6.0
PLATE_T = 0.04
SKIRT_H = 0.45

with BuildPart() as part:
    Box(SIDE, SIDE, PLATE_T)
    for sx in (-SIDE / 2 + 0.05, SIDE / 2 - 0.05):
        with Locations((sx, 0, -SKIRT_H / 2)):
            Box(0.05, SIDE, SKIRT_H)
    for sy in (-SIDE / 2 + 0.05, SIDE / 2 - 0.05):
        with Locations((0, sy, -SKIRT_H / 2)):
            Box(SIDE, 0.05, SKIRT_H)

export_step(part.part, OUT_STEP)
export_gltf(part.part, OUT_GLB)
`,
  },
];

const PY_KEYWORDS = new Set([
  "from", "import", "as", "with", "for", "in", "def", "return", "if", "elif", "else",
  "True", "False", "None", "and", "or", "not", "pass", "class", "try", "except",
]);

const BUILD123D_SYMBOLS = new Set([
  "BuildPart", "BuildSketch", "BuildLine", "Locations", "GridLocations",
  "Box", "Cylinder", "Cone", "Sphere", "Fillet", "Chamfer", "Mode",
  "export_step", "export_gltf", "OUT_STEP", "OUT_GLB",
]);

function escapeHtml(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * Lightweight, deterministic offline Python syntax highlighter for the editor overlay.
 */
export function highlightPython(source: string): string {
  const tokenRe = /#[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b/g;
  let out = "";
  let last = 0;
  for (const match of source.matchAll(tokenRe)) {
    const idx = match.index ?? 0;
    const raw = match[0];
    if (idx > last) out += escapeHtml(source.slice(last, idx));
    if (raw.startsWith("#")) {
      out += `<span class="py-cm">${escapeHtml(raw)}</span>`;
    } else if (raw.startsWith("'") || raw.startsWith('"')) {
      out += `<span class="py-str">${escapeHtml(raw)}</span>`;
    } else if (/^\d/.test(raw)) {
      out += `<span class="py-num">${escapeHtml(raw)}</span>`;
    } else if (PY_KEYWORDS.has(raw)) {
      out += `<span class="py-kw">${escapeHtml(raw)}</span>`;
    } else if (BUILD123D_SYMBOLS.has(raw)) {
      out += `<span class="py-api">${escapeHtml(raw)}</span>`;
    } else {
      out += escapeHtml(raw);
    }
    last = idx + raw.length;
  }
  if (last < source.length) out += escapeHtml(source.slice(last));
  return out + (source.endsWith("\n") ? " " : "");
}

export function lineNumbersFor(source: string): string {
  const count = Math.max(1, source.split("\n").length);
  return Array.from({ length: count }, (_, i) => String(i + 1)).join("\n");
}
