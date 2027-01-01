/**
 * Methorium Wave 3G — Shared Board Contract & Current-Shipped UI Chrome Helpers
 * Every mockup renders the CURRENT Wave 3A–3F shipped Methorium UI chrome
 * using fictional offshore sample data only.
 */

import type { CanvasControl, CanvasMarker, CanvasTicket, WaveId } from "./manifest.js";

export interface BoardStateSpec {
  readonly state: string;
  readonly label: string;
  readonly entry: string;
  readonly data: string;
  readonly summary: string;
  readonly previewHtml: string;
}

export interface BoardSpec {
  readonly screen: string;
  readonly slug: string;
  readonly title: string;
  readonly wave: WaveId;
  readonly shippedWave?: string;
  readonly area: string;
  readonly targetFile: string;
  readonly maxLoc: number;
  readonly closestScreen: string;
  readonly auditGap: string;
  readonly markers: readonly CanvasMarker[];
  readonly tickets: readonly CanvasTicket[];
  readonly states: readonly BoardStateSpec[];
  readonly controls: readonly CanvasControl[];
  readonly later: readonly string[];
}

export const SAMPLE_PROJECT = {
  id: "sample-jacket-lift",
  name: "Four-Leg Jacket Lift (Sample)",
  tag: "FICTIONAL SAMPLE",
  vessel: "HLV-9000",
  barge: "CB-12",
  waterDepthM: 65,
  dryMassT: 713.3,
  hookLoadT: 1292.5,
  swlT: 2500,
  stepFile: "studio-demo.step",
} as const;

export type StageKey = "studio" | "cad" | "sim" | "procedure";

/** Renders the exact current shipped top workspace header (Wave 3A–3F). */
export function renderAppHeaderMock(active: StageKey, extraChip = "Saved"): string {
  const stages: readonly [StageKey, string, string][] = [
    ["studio", "0", "3D Studio"],
    ["cad", "1", "CAD & drafting"],
    ["sim", "2", "Simulation"],
    ["procedure", "3", "Procedure"],
  ];
  return `<div class="bp-appbar">
    <span class="bp-logo"><b>M</b> Methorium</span>
    <span class="bp-stages">${stages
      .map(
        ([k, n, lbl]) =>
          `<span class="bp-stg${k === active ? " active" : ""}"><i>${n}</i>${lbl}</span>`,
      )
      .join("")}</span>
    <span class="bp-ribbon-r">
      <span class="bp-chip active">Projects</span>
      <span class="bp-chip prov">FICTIONAL SAMPLE</span>
      <span class="bp-chip">SI · m/kg</span>
      <span class="bp-chip">${extraChip}</span>
      <span class="bp-kbd">⌘K</span>
    </span>
  </div>`;
}

/** Renders the current shipped sub-toolbar for CAD or Simulation tabs (Wave 3A–3F). */
export function renderSubToolbarMock(tabs: readonly string[], activeTab: string): string {
  return `<div class="bp-subbar">
    <span class="bp-seg">${tabs
      .map((t) => `<span class="bp-seg-item${t === activeTab ? " active" : ""}">${t}</span>`)
      .join("")}</span>
    <span class="bp-sub-r"><span class="bp-kbd">↶</span><span class="bp-kbd">↷</span><span class="bp-chip">Files ▾</span></span>
  </div>`;
}

/** Renders the collapsible left Project Browser rail (W-S01 shipped chrome). */
export function renderProjectRailMock(activeItem: "jacket" | "step" = "jacket"): string {
  return `<div class="m-rail">
    <div class="m-hd">PROJECT BROWSER</div>
    <div class="bp-search-mock">Filter models or STEP…</div>
    <div class="bp-mini-tabs"><span class="active">All</span><span>Samples</span><span>Generated</span></div>
    <div class="bp-proj-card${activeItem === "jacket" ? " active" : ""}">
      <b>Four-Leg Jacket Lift</b>
      <div><span class="m-pill pass">FICTIONAL</span> <span class="bp-tag">SEQ</span></div>
    </div>
    <div class="bp-proj-card${activeItem === "step" ? " active" : ""}">
      <b>Studio Demo 4-Leg Jacket</b>
      <div><span class="m-pill info">GENERATED</span> <span class="bp-tag">STEP</span></div>
    </div>
  </div>`;
}

/** Renders a drafting dimension callout pill. */
export function dimCallout(label: string, value: string): string {
  return `<span class="bp-dim"><span>${label}</span><b>${value}</b></span>`;
}
