/**
 * Methorium Wave 3 — Studio UI Design Tokens
 * Style 04: Modern CAD Blueprint Studio (light drafting sheet + blueprint dark mode)
 *
 * Single source of truth for both the Wave 3 interactive HTML design canvas
 * (`studio-canvas.html`) and downstream `/canvas-to-app` ports into `src/viewer/`.
 */

export interface ColorPalette {
  readonly bgCanvas: string;
  readonly bgChrome: string;
  readonly bgSurface: string;
  readonly bgSurfaceAlt: string;
  readonly bgHover: string;
  readonly bgSelected: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly inkPrimary: string;
  readonly inkSecondary: string;
  readonly inkMuted: string;
  readonly brandTeal: string;
  readonly brandTealHover: string;
  readonly brandTealSoft: string;
  readonly blueprintNavy: string;
  readonly blueprintInk: string;
  readonly statusPass: string;
  readonly statusPassBg: string;
  readonly statusWarn: string;
  readonly statusWarnBg: string;
  readonly statusFail: string;
  readonly statusFailBg: string;
  readonly statusInfo: string;
  readonly statusInfoBg: string;
}

/** Standard AutoCAD ACI layer colors aligned with `cad-swarm-player/src/seq_to_dxf.rs`. */
export const CAD_LAYER_COLORS = {
  STRUCT_MAIN: "#162730",
  RIGGING_SLING: "#007565",
  CRANE_BOOM: "#b54708",
  BARGE_DECK: "#1d4ed8",
  WATERLINE: "#0284c7",
  SEABED_TARGET: "#7c3aed",
  COG_ENVELOPE: "#dc2626",
  DIM_ANNOT: "#475569",
  CENTERLINE: "#0f766e",
  HIDDEN_EDGE: "#64748b",
  TITLE_BORDER: "#0f172a",
  REDLINE_CRS: "#e11d48",
} as const;

export const LIGHT_TOKENS: ColorPalette = {
  bgCanvas: "#f1f4f6",
  bgChrome: "#f7f9fa",
  bgSurface: "#ffffff",
  bgSurfaceAlt: "#f8fafb",
  bgHover: "#edf2f4",
  bgSelected: "#e3f3ee",
  border: "#d8e0e4",
  borderStrong: "#b8c6cd",
  inkPrimary: "#162730",
  inkSecondary: "#354954",
  inkMuted: "#536570",
  brandTeal: "#007565",
  brandTealHover: "#005e55",
  brandTealSoft: "#e3f3ee",
  blueprintNavy: "#0f2f57",
  blueprintInk: "#e8f0fb",
  statusPass: "#05603a",
  statusPassBg: "#d1fadf",
  statusWarn: "#9a3412",
  statusWarnBg: "#ffedd5",
  statusFail: "#b42318",
  statusFailBg: "#fee4e2",
  statusInfo: "#1d4ed8",
  statusInfoBg: "#dbeafe",
};

export const DARK_TOKENS: ColorPalette = {
  bgCanvas: "#0b192c",
  bgChrome: "#0f233d",
  bgSurface: "#132c4c",
  bgSurfaceAlt: "#17355b",
  bgHover: "#1e416d",
  bgSelected: "#124b4a",
  border: "rgba(232, 240, 251, 0.16)",
  borderStrong: "rgba(232, 240, 251, 0.30)",
  inkPrimary: "#e8f0fb",
  inkSecondary: "#c1d4ec",
  inkMuted: "#8da9cc",
  brandTeal: "#2dd4bf",
  brandTealHover: "#14b8a6",
  brandTealSoft: "rgba(45, 212, 191, 0.15)",
  blueprintNavy: "#081424",
  blueprintInk: "#f8fafc",
  statusPass: "#6ee7b7",
  statusPassBg: "rgba(16, 185, 129, 0.18)",
  statusWarn: "#fcd34d",
  statusWarnBg: "rgba(245, 158, 11, 0.18)",
  statusFail: "#fda4af",
  statusFailBg: "rgba(244, 63, 94, 0.22)",
  statusInfo: "#93c5fd",
  statusInfoBg: "rgba(59, 130, 246, 0.20)",
};

export const TYPOGRAPHY = {
  fontSans: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  fontMono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  sizeXs: "11px",
  sizeSm: "12px",
  sizeBase: "13px",
  sizeMd: "14px",
  sizeLg: "16px",
  sizeXl: "20px",
} as const;

export const LAYOUT = {
  headerHeightPx: 48,
  browserWidthPx: 236,
  sidebarWidthPx: 320,
  transportHeightPx: 44,
  metricsHeightPx: 58,
  radiusSm: "5px",
  radiusMd: "8px",
  radiusLg: "12px",
  maxModuleLoc: 800,
} as const;

export function emitCssVariables(): string {
  const toVars = (p: ColorPalette) =>
    [
      `--bg-canvas: ${p.bgCanvas};`,
      `--bg-chrome: ${p.bgChrome};`,
      `--bg-surface: ${p.bgSurface};`,
      `--bg-surface-alt: ${p.bgSurfaceAlt};`,
      `--bg-hover: ${p.bgHover};`,
      `--bg-selected: ${p.bgSelected};`,
      `--border: ${p.border};`,
      `--border-strong: ${p.borderStrong};`,
      `--ink-primary: ${p.inkPrimary};`,
      `--ink-secondary: ${p.inkSecondary};`,
      `--ink-muted: ${p.inkMuted};`,
      `--brand-teal: ${p.brandTeal};`,
      `--brand-teal-hover: ${p.brandTealHover};`,
      `--brand-teal-soft: ${p.brandTealSoft};`,
      `--blueprint-navy: ${p.blueprintNavy};`,
      `--blueprint-ink: ${p.blueprintInk};`,
      `--status-pass: ${p.statusPass};`,
      `--status-pass-bg: ${p.statusPassBg};`,
      `--status-warn: ${p.statusWarn};`,
      `--status-warn-bg: ${p.statusWarnBg};`,
      `--status-fail: ${p.statusFail};`,
      `--status-fail-bg: ${p.statusFailBg};`,
      `--status-info: ${p.statusInfo};`,
      `--status-info-bg: ${p.statusInfoBg};`,
    ].join("\n  ");

  const layerVars = Object.entries(CAD_LAYER_COLORS)
    .map(([k, v]) => `--cad-${k.toLowerCase().replaceAll("_", "-")}: ${v};`)
    .join("\n  ");

  return `:root {\n  ${toVars(LIGHT_TOKENS)}\n  ${layerVars}\n  --font-sans: ${TYPOGRAPHY.fontSans};\n  --font-mono: ${TYPOGRAPHY.fontMono};\n  --radius-sm: ${LAYOUT.radiusSm};\n  --radius-md: ${LAYOUT.radiusMd};\n  --radius-lg: ${LAYOUT.radiusLg};\n}\n[data-theme="dark"] {\n  ${toVars(DARK_TOKENS)}\n}`;
}
