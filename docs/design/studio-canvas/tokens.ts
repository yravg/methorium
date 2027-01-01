/**
 * Methorium Wave 3G — Blueprint-CAD Studio Design Tokens
 * Dual-theme system: Blueprint Dark (default) + Drafting Light
 *
 * Single source of truth for the interactive HTML design canvas (`studio-canvas.html`)
 * and downstream `/canvas-to-app` ports into `src/viewer/`.
 * Pure, clock-free, randomness-free.
 */

export type CanvasTheme = "dark" | "light";

export const DEFAULT_THEME: CanvasTheme = "dark";

export interface ColorPalette {
  readonly bgCanvas: string;
  readonly bgChrome: string;
  readonly bgSurface: string;
  readonly bgSurfaceAlt: string;
  readonly bgHover: string;
  readonly bgSelected: string;
  readonly gridMinor: string;
  readonly gridMajor: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly borderAccent: string;
  readonly inkPrimary: string;
  readonly inkSecondary: string;
  readonly inkMuted: string;
  readonly brandTeal: string;
  readonly brandTealHover: string;
  readonly brandTealSoft: string;
  readonly lineCyan: string;
  readonly lineCyanSoft: string;
  readonly calloutAmber: string;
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
  STRUCT_MAIN: "#eaf4ff",
  RIGGING_SLING: "#2dd4bf",
  CRANE_BOOM: "#f59e0b",
  BARGE_DECK: "#38bdf8",
  WATERLINE: "#0ea5e9",
  SEABED_TARGET: "#a78bfa",
  COG_ENVELOPE: "#fb7185",
  DIM_ANNOT: "#67e8f9",
  CENTERLINE: "#14b8a6",
  HIDDEN_EDGE: "#64748b",
  TITLE_BORDER: "#94a3b8",
  REDLINE_CRS: "#f43f5e",
} as const;

/** Blueprint Dark (Default) — Deep navy drafting table, cyan/white linework, crisp title blocks. */
export const BLUEPRINT_DARK_TOKENS: ColorPalette = {
  bgCanvas: "#061121",
  bgChrome: "#0a1930",
  bgSurface: "#0e2240",
  bgSurfaceAlt: "#132c52",
  bgHover: "#1a3a69",
  bgSelected: "#0f3d47",
  gridMinor: "rgba(56, 189, 248, 0.065)",
  gridMajor: "rgba(56, 189, 248, 0.145)",
  border: "rgba(148, 210, 255, 0.18)",
  borderStrong: "rgba(148, 210, 255, 0.34)",
  borderAccent: "rgba(56, 189, 248, 0.52)",
  inkPrimary: "#eaf4ff",
  inkSecondary: "#b9d5f2",
  inkMuted: "#7fa4cc",
  brandTeal: "#2dd4bf",
  brandTealHover: "#14b8a6",
  brandTealSoft: "rgba(45, 212, 191, 0.16)",
  lineCyan: "#38bdf8",
  lineCyanSoft: "rgba(56, 189, 248, 0.14)",
  calloutAmber: "#fbbf24",
  blueprintNavy: "#040c18",
  blueprintInk: "#f0f9ff",
  statusPass: "#6ee7b7",
  statusPassBg: "rgba(16, 185, 129, 0.18)",
  statusWarn: "#fcd34d",
  statusWarnBg: "rgba(245, 158, 11, 0.18)",
  statusFail: "#fda4af",
  statusFailBg: "rgba(244, 63, 94, 0.22)",
  statusInfo: "#7dd3fc",
  statusInfoBg: "rgba(56, 189, 248, 0.18)",
};

/** Drafting Light — Crisp engineering vellum sheet with navy title blocks and Methorium teal. */
export const DRAFTING_LIGHT_TOKENS: ColorPalette = {
  bgCanvas: "#edf2f6",
  bgChrome: "#f5f8fa",
  bgSurface: "#ffffff",
  bgSurfaceAlt: "#f7fafc",
  bgHover: "#e7eff4",
  bgSelected: "#dff4ef",
  gridMinor: "rgba(15, 47, 87, 0.045)",
  gridMajor: "rgba(15, 47, 87, 0.105)",
  border: "#cfdce4",
  borderStrong: "#9fb5c3",
  borderAccent: "#0284c7",
  inkPrimary: "#122430",
  inkSecondary: "#324a59",
  inkMuted: "#546e7d",
  brandTeal: "#007565",
  brandTealHover: "#005e55",
  brandTealSoft: "#dff4ef",
  lineCyan: "#0284c7",
  lineCyanSoft: "rgba(2, 132, 199, 0.10)",
  calloutAmber: "#b45309",
  blueprintNavy: "#0b223f",
  blueprintInk: "#eaf4ff",
  statusPass: "#05603a",
  statusPassBg: "#d1fadf",
  statusWarn: "#92400e",
  statusWarnBg: "#fef3c7",
  statusFail: "#b42318",
  statusFailBg: "#fee4e2",
  statusInfo: "#0369a1",
  statusInfoBg: "#e0f2fe",
};

/** Backward-compatible aliases. */
export const DARK_TOKENS: ColorPalette = BLUEPRINT_DARK_TOKENS;
export const LIGHT_TOKENS: ColorPalette = DRAFTING_LIGHT_TOKENS;

export const TYPOGRAPHY = {
  fontSans: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  fontMono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  sizeMicro: "10px",
  sizeXs: "11px",
  sizeSm: "12px",
  sizeBase: "13px",
  sizeMd: "14px",
  sizeLg: "16px",
  sizeXl: "20px",
  trackingTech: "0.06em",
  lineHeightTight: "1.25",
  lineHeightBase: "1.45",
} as const;

export const SPACING = {
  xxs: "4px",
  xs: "6px",
  sm: "10px",
  md: "14px",
  lg: "18px",
  xl: "24px",
  gridMinorPx: 24,
  gridMajorPx: 120,
} as const;

export const LAYOUT = {
  headerHeightPx: 48,
  browserWidthPx: 236,
  sidebarWidthPx: 320,
  transportHeightPx: 44,
  metricsHeightPx: 58,
  radiusSm: "4px",
  radiusMd: "7px",
  radiusLg: "10px",
  maxModuleLoc: 800,
} as const;

export function getPalette(theme: CanvasTheme): ColorPalette {
  return theme === "light" ? DRAFTING_LIGHT_TOKENS : BLUEPRINT_DARK_TOKENS;
}

function paletteToCssVars(p: ColorPalette): string {
  return [
    `--bg-canvas: ${p.bgCanvas};`,
    `--bg-chrome: ${p.bgChrome};`,
    `--bg-surface: ${p.bgSurface};`,
    `--bg-surface-alt: ${p.bgSurfaceAlt};`,
    `--bg-hover: ${p.bgHover};`,
    `--bg-selected: ${p.bgSelected};`,
    `--grid-minor: ${p.gridMinor};`,
    `--grid-major: ${p.gridMajor};`,
    `--border: ${p.border};`,
    `--border-strong: ${p.borderStrong};`,
    `--border-accent: ${p.borderAccent};`,
    `--ink-primary: ${p.inkPrimary};`,
    `--ink-secondary: ${p.inkSecondary};`,
    `--ink-muted: ${p.inkMuted};`,
    `--brand-teal: ${p.brandTeal};`,
    `--brand-teal-hover: ${p.brandTealHover};`,
    `--brand-teal-soft: ${p.brandTealSoft};`,
    `--line-cyan: ${p.lineCyan};`,
    `--line-cyan-soft: ${p.lineCyanSoft};`,
    `--callout-amber: ${p.calloutAmber};`,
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
}

export function emitCssVariables(): string {
  const layerVars = Object.entries(CAD_LAYER_COLORS)
    .map(([k, v]) => `--cad-${k.toLowerCase().replaceAll("_", "-")}: ${v};`)
    .join("\n  ");

  return `:root, [data-theme="dark"] {
  ${paletteToCssVars(BLUEPRINT_DARK_TOKENS)}
  ${layerVars}
  --font-sans: ${TYPOGRAPHY.fontSans};
  --font-mono: ${TYPOGRAPHY.fontMono};
  --tracking-tech: ${TYPOGRAPHY.trackingTech};
  --grid-minor-px: ${SPACING.gridMinorPx}px;
  --grid-major-px: ${SPACING.gridMajorPx}px;
  --space-xs: ${SPACING.xs};
  --space-sm: ${SPACING.sm};
  --space-md: ${SPACING.md};
  --space-lg: ${SPACING.lg};
  --radius-sm: ${LAYOUT.radiusSm};
  --radius-md: ${LAYOUT.radiusMd};
  --radius-lg: ${LAYOUT.radiusLg};
}
[data-theme="light"] {
  ${paletteToCssVars(DRAFTING_LIGHT_TOKENS)}
}`;
}
