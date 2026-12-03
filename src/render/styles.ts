/**
 * Style presets. Every look value (colour, camera angle, line, light) lives here and nowhere else.
 * A Style never changes a Procedure value.
 */
export interface Style {
  id: StyleId;
  name: string;
  camera: { kind: "orthographic"; azimuth: number; elevation: number; margin: number };
  palette: {
    background: string;
    text: string;
    muted: string;
    water: string;
    waterOpacity: number;
    seabed: string;
    grid: string;
    hull: string;
    deck: string;
    crane: string;
    boom: string;
    steel: string;
    mudmat: string;
    barge: string;
    wire: string;
    rigging: string;
    edges: string;
    target: string;
    accent: string;
  };
  lines: { edges: boolean; edgeOpacity: number; edgeThresholdDeg: number };
  light: { color: string; ambient: number; key: number; flat: boolean };
}

export type StyleId = "engineering-isometric" | "blueprint";

const DEG = 180 / Math.PI;

export const engineeringIsometric: Style = {
  id: "engineering-isometric",
  name: "Engineering isometric",
  camera: { kind: "orthographic", azimuth: 135, elevation: Math.atan(1 / Math.SQRT2) * DEG, margin: 1.08 },
  palette: {
    background: "#f4f3ef",
    text: "#1d232b",
    muted: "#69707a",
    water: "#7fb4d6",
    waterOpacity: 0.28,
    seabed: "#d9cba8",
    grid: "#b9ab88",
    hull: "#8d96a3",
    deck: "#c3c8cf",
    crane: "#e0a526",
    boom: "#e0a526",
    steel: "#d4572a",
    mudmat: "#7a3418",
    barge: "#6f7c8a",
    wire: "#2a2f36",
    rigging: "#2a6fdb",
    edges: "#1d232b",
    target: "#1f9d55",
    accent: "#d4572a",
  },
  lines: { edges: true, edgeOpacity: 0.55, edgeThresholdDeg: 30 },
  light: { color: "#ffffff", ambient: 0.75, key: 0.9, flat: true },
};

export const blueprint: Style = {
  id: "blueprint",
  name: "Blueprint",
  camera: { kind: "orthographic", azimuth: 135, elevation: Math.atan(1 / Math.SQRT2) * DEG, margin: 1.08 },
  palette: {
    background: "#0f2f57",
    text: "#e8f0fb",
    muted: "#9db6d6",
    water: "#3d74b3",
    waterOpacity: 0.18,
    seabed: "#14396a",
    grid: "#2c5b94",
    hull: "#14396a",
    deck: "#14396a",
    crane: "#2c5b94",
    boom: "#e8f0fb",
    steel: "#6f9fd8",
    mudmat: "#9db6d6",
    barge: "#14396a",
    wire: "#e8f0fb",
    rigging: "#ffd166",
    edges: "#e8f0fb",
    target: "#7ee2a8",
    accent: "#ffd166",
  },
  lines: { edges: true, edgeOpacity: 0.95, edgeThresholdDeg: 30 },
  light: { color: "#ffffff", ambient: 1, key: 0, flat: true },
};

export const STYLES: Record<StyleId, Style> = {
  "engineering-isometric": engineeringIsometric,
  blueprint,
};

export function styleById(id: string | null | undefined): Style {
  return id && id in STYLES ? STYLES[id as StyleId] : engineeringIsometric;
}
