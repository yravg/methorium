/**
 * Wave 3F (W-S10 · FM-27, FM-28, FM-29) — Pure Joint FEA Nodal Contour Ramp,
 * DNV-RP-C203 Weld-Toe Hot-Spot Extrapolation (0.4t / 1.4t), and Mesh Quality Gate.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

export type JointLoadCaseId = "axial_1mn" | "bending_08mnm";

export interface WeldPathPoint {
  readonly distanceMm: number;
  readonly vonMisesMPa: number;
}

export interface JointLoadCase {
  readonly id: JointLoadCaseId;
  readonly label: string;
  readonly nominalMPa: number;
  readonly peakVonMisesMPa: number;
  readonly maxDispMm: number;
  readonly chordWallMm: number;
  readonly minJacobian: number;
  readonly forceResidual: number;
  readonly momentResidual: number;
  readonly nodes: number;
  readonly elements: number;
  readonly path: readonly WeldPathPoint[];
}

export interface HotSpotExtrapolation {
  readonly tMm: number;
  readonly x04Mm: number;
  readonly x14Mm: number;
  readonly stress04MPa: number;
  readonly stress14MPa: number;
  readonly hotSpotMPa: number;
  readonly scf: number;
}

export interface MeshQualityGate {
  readonly jacobianPass: boolean;
  readonly forceResPass: boolean;
  readonly momentResPass: boolean;
  readonly overall: "PASS" | "WARN" | "FAIL";
}

export const JOINT_LOAD_CASES: Record<JointLoadCaseId, JointLoadCase> = {
  axial_1mn: {
    id: "axial_1mn",
    label: "1.0 MN Brace Axial (Fictional)",
    nominalMPa: 58.4,
    peakVonMisesMPa: 214.6,
    maxDispMm: 1.84,
    chordWallMm: 55,
    minJacobian: 0.41,
    forceResidual: 2.4e-4,
    momentResidual: 3.1e-4,
    nodes: 18420,
    elements: 10940,
    path: [
      { distanceMm: 0, vonMisesMPa: 214.6 },
      { distanceMm: 12, vonMisesMPa: 186.2 },
      { distanceMm: 22, vonMisesMPa: 162.8 },
      { distanceMm: 40, vonMisesMPa: 134.5 },
      { distanceMm: 60, vonMisesMPa: 112.1 },
      { distanceMm: 77, vonMisesMPa: 96.4 },
      { distanceMm: 105, vonMisesMPa: 78.9 },
      { distanceMm: 140, vonMisesMPa: 64.2 },
    ],
  },
  bending_08mnm: {
    id: "bending_08mnm",
    label: "0.8 MN·m In-Plane Bending (Fictional)",
    nominalMPa: 72.0,
    peakVonMisesMPa: 289.4,
    maxDispMm: 3.12,
    chordWallMm: 55,
    minJacobian: 0.38,
    forceResidual: 4.1e-4,
    momentResidual: 5.8e-4,
    nodes: 18420,
    elements: 10940,
    path: [
      { distanceMm: 0, vonMisesMPa: 289.4 },
      { distanceMm: 12, vonMisesMPa: 248.1 },
      { distanceMm: 22, vonMisesMPa: 216.5 },
      { distanceMm: 40, vonMisesMPa: 174.0 },
      { distanceMm: 60, vonMisesMPa: 141.6 },
      { distanceMm: 77, vonMisesMPa: 119.2 },
      { distanceMm: 105, vonMisesMPa: 94.8 },
      { distanceMm: 140, vonMisesMPa: 76.5 },
    ],
  },
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Piecewise-linear interpolation of von Mises stress along weld-toe path. */
export function interpolatePathStress(path: readonly WeldPathPoint[], distanceMm: number): number {
  const first = path[0];
  const last = path[path.length - 1];
  if (!first || !last) return 0;
  if (distanceMm <= first.distanceMm) return first.vonMisesMPa;
  if (distanceMm >= last.distanceMm) return last.vonMisesMPa;

  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    if (!a || !b) continue;
    if (distanceMm >= a.distanceMm && distanceMm <= b.distanceMm) {
      const span = b.distanceMm - a.distanceMm || 1;
      const t = (distanceMm - a.distanceMm) / span;
      return a.vonMisesMPa + t * (b.vonMisesMPa - a.vonMisesMPa);
    }
  }
  return last.vonMisesMPa;
}

/**
 * DNV-RP-C203 linear hot-spot stress extrapolation from 0.4t and 1.4t read-out points (FM-28):
 *   sigma_hs = 1.4 * sigma(0.4t) - 0.4 * sigma(1.4t)
 */
export function computeHotSpotExtrapolation(loadCase: JointLoadCase): HotSpotExtrapolation {
  const tMm = loadCase.chordWallMm;
  const x04Mm = 0.4 * tMm;
  const x14Mm = 1.4 * tMm;
  const stress04MPa = interpolatePathStress(loadCase.path, x04Mm);
  const stress14MPa = interpolatePathStress(loadCase.path, x14Mm);
  const hotSpotMPa = 1.4 * stress04MPa - 0.4 * stress14MPa;
  const scf = hotSpotMPa / Math.max(1e-6, loadCase.nominalMPa);
  return { tMm, x04Mm, x14Mm, stress04MPa, stress14MPa, hotSpotMPa, scf };
}

/** Evaluate mesh scaled Jacobian (>= 0.30) and equilibrium residuals (< 1e-3) (FM-29). */
export function evaluateMeshQuality(
  minJacobian: number,
  forceResidual: number,
  momentResidual: number,
): MeshQualityGate {
  const jacobianPass = minJacobian >= 0.30;
  const forceResPass = forceResidual < 1e-3;
  const momentResPass = momentResidual < 1e-3;
  let overall: "PASS" | "WARN" | "FAIL" = "PASS";
  if (!jacobianPass || forceResidual >= 5e-3 || momentResidual >= 5e-3) {
    overall = "FAIL";
  } else if (!forceResPass || !momentResPass) {
    overall = "WARN";
  }
  return { jacobianPass, forceResPass, momentResPass, overall };
}

/** Export weld-toe crown path stress profile as CSV (FM-28). */
export function formatWeldPathCsv(loadCase: JointLoadCase): string {
  const header = "load_case,distance_mm,von_mises_mpa,ratio_to_nominal";
  const rows = loadCase.path.map(
    (p) =>
      `${loadCase.id},${p.distanceMm.toFixed(1)},${p.vonMisesMPa.toFixed(2)},${(p.vonMisesMPa / Math.max(1e-6, loadCase.nominalMPa)).toFixed(3)}`,
  );
  return [header, ...rows].join("\n") + "\n";
}

/** Pure SVG Weld-Toe Crown Stress Decay Chart with 0.4t / 1.4t DNV-RP-C203 guides (FM-28). */
export function renderWeldToeSvg(
  loadCase: JointLoadCase,
  yieldClampMPa: number,
): string {
  const w = 440;
  const h = 210;
  const padL = 46;
  const padR = 16;
  const padT = 26;
  const padB = 28;
  const maxX = 140;
  const maxY = Math.max(360, Math.ceil((Math.max(loadCase.peakVonMisesMPa, yieldClampMPa) * 1.1) / 50) * 50);

  const sx = (x: number) => padL + (Math.max(0, Math.min(maxX, x)) / maxX) * (w - padL - padR);
  const sy = (y: number) => h - padB - (Math.max(0, Math.min(maxY, y)) / maxY) * (h - padT - padB);

  const hs = computeHotSpotExtrapolation(loadCase);
  const pts = loadCase.path.map((p) => `${sx(p.distanceMm).toFixed(1)},${sy(p.vonMisesMPa).toFixed(1)}`).join(" ");
  const clampY = sy(yieldClampMPa);
  const x04 = sx(hs.x04Mm);
  const x14 = sx(hs.x14Mm);
  const y04 = sy(hs.stress04MPa);
  const y14 = sy(hs.stress14MPa);
  const yHs = sy(hs.hotSpotMPa);

  const yTicks = [0, Math.round(maxY / 2), maxY];
  const xTicks = [0, 35, 70, 105, 140];

  return `<svg class="jf-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Weld-toe stress decay chart with 0.4t and 1.4t markers">
    <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#f8fafb" />
    ${yTicks
      .map(
        (v) => `<line x1="${padL}" y1="${sy(v).toFixed(1)}" x2="${w - padR}" y2="${sy(v).toFixed(1)}" stroke="#e2e9ed" />
        <text x="${padL - 6}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${v}</text>`,
      )
      .join("")}
    ${xTicks
      .map(
        (x) => `<line x1="${sx(x).toFixed(1)}" y1="${padT}" x2="${sx(x).toFixed(1)}" y2="${h - padB}" stroke="#edf2f4" />
        <text x="${sx(x).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${x}mm</text>`,
      )
      .join("")}
    <line x1="${padL}" y1="${clampY.toFixed(1)}" x2="${w - padR}" y2="${clampY.toFixed(1)}" stroke="#dc2626" stroke-dasharray="4 3" />
    <line x1="${x04.toFixed(1)}" y1="${padT}" x2="${x04.toFixed(1)}" y2="${h - padB}" stroke="#0284c7" stroke-dasharray="3 3" />
    <line x1="${x14.toFixed(1)}" y1="${padT}" x2="${x14.toFixed(1)}" y2="${h - padB}" stroke="#0284c7" stroke-dasharray="3 3" />
    <line x1="${sx(0).toFixed(1)}" y1="${yHs.toFixed(1)}" x2="${x14.toFixed(1)}" y2="${y14.toFixed(1)}" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4 2" />
    <polyline points="${pts}" fill="none" stroke="#007565" stroke-width="2.2" />
    <circle cx="${x04.toFixed(1)}" cy="${y04.toFixed(1)}" r="4" fill="#0284c7" stroke="#fff" stroke-width="1.4" />
    <circle cx="${x14.toFixed(1)}" cy="${y14.toFixed(1)}" r="4" fill="#0284c7" stroke="#fff" stroke-width="1.4" />
    <circle cx="${sx(0).toFixed(1)}" cy="${yHs.toFixed(1)}" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.4" />
    <text x="${padL}" y="15" font-size="9.5" font-family="ui-monospace, monospace" fill="#162730">0.4t=${hs.x04Mm.toFixed(0)}mm · 1.4t=${hs.x14Mm.toFixed(0)}mm · σ_hs=${hs.hotSpotMPa.toFixed(1)} MPa (SCF ${hs.scf.toFixed(2)})</text>
  </svg>`;
}

export interface JointStudioRenderState {
  readonly loadCaseId: JointLoadCaseId;
  readonly yieldClampMPa: number;
  readonly dispScale: number;
}

export function renderJointStudioHtml(state: JointStudioRenderState): string {
  const loadCase = JOINT_LOAD_CASES[state.loadCaseId];
  const hs = computeHotSpotExtrapolation(loadCase);
  const gate = evaluateMeshQuality(loadCase.minJacobian, loadCase.forceResidual, loadCase.momentResidual);
  const clampedUtilPct = (loadCase.peakVonMisesMPa / Math.max(1, state.yieldClampMPa)) * 100;
  const dispExaggeratedMm = loadCase.maxDispMm * state.dispScale;

  return `<div class="jf-root" data-screen="W-S10">
    <section class="jf-card" data-feature="FM-27">
      <div class="jf-card-head">
        <h3>Joint FEA Nodal Contour &amp; Load Cases (CalculiX · Fictional)</h3>
        <div class="jf-seg" role="group" aria-label="Joint FEA load case">
          <button type="button" data-jf-case="axial_1mn" aria-pressed="${state.loadCaseId === "axial_1mn"}">1.0 MN Axial</button>
          <button type="button" data-jf-case="bending_08mnm" aria-pressed="${state.loadCaseId === "bending_08mnm"}">0.8 MN·m Bending</button>
        </div>
      </div>

      <div class="jf-ramp-bar">
        <span class="mono">0 MPa</span>
        <div class="jf-ramp-grad" aria-hidden="true"></div>
        <span class="mono">${state.yieldClampMPa} MPa cap</span>
      </div>

      <div class="jf-sliders">
        <label>
          <span>Yield Cap</span>
          <input type="range" id="jf-yield-clamp" min="150" max="420" step="5" value="${state.yieldClampMPa}" />
          <code>${state.yieldClampMPa} MPa</code>
        </label>
        <label>
          <span>Disp. Scale</span>
          <input type="range" id="jf-disp-scale" min="1" max="50" step="1" value="${state.dispScale}" />
          <code>${state.dispScale}×</code>
        </label>
      </div>

      <div class="jf-mini-kpis">
        <div><span>Peak von Mises</span><strong>${loadCase.peakVonMisesMPa.toFixed(1)} MPa</strong></div>
        <div><span>Cap Utilization</span><strong>${clampedUtilPct.toFixed(1)}%</strong></div>
        <div><span>Visual Disp.</span><strong>${dispExaggeratedMm.toFixed(1)} mm</strong></div>
      </div>
    </section>

    <div class="jf-bottom-grid">
      <section class="jf-card" data-feature="FM-28">
        <div class="jf-card-head">
          <h3>DNV-RP-C203 Weld-Toe Path (0.4t / 1.4t)</h3>
          <button type="button" id="jf-export-path" class="jf-btn-sm">Export Path CSV</button>
        </div>
        <div class="jf-svg-wrap">${renderWeldToeSvg(loadCase, state.yieldClampMPa)}</div>
        <div class="jf-mini-kpis">
          <div><span>σ(0.4t = ${hs.x04Mm.toFixed(0)}mm)</span><strong>${hs.stress04MPa.toFixed(1)} MPa</strong></div>
          <div><span>σ(1.4t = ${hs.x14Mm.toFixed(0)}mm)</span><strong>${hs.stress14MPa.toFixed(1)} MPa</strong></div>
          <div><span>Hot-Spot / SCF</span><strong>${hs.hotSpotMPa.toFixed(1)} · ${hs.scf.toFixed(2)}</strong></div>
        </div>
      </section>

      <section class="jf-card" data-feature="FM-29">
        <div class="jf-card-head">
          <h3>Mesh Quality &amp; Equilibrium Gate</h3>
          <span class="jf-pill ${gate.overall.toLowerCase()}">${gate.overall}</span>
        </div>
        <ul class="jf-gate-list">
          <li>
            <span>Min Scaled Jacobian (≥ 0.30)</span>
            <strong class="${gate.jacobianPass ? "ok" : "fail"}">${loadCase.minJacobian.toFixed(2)} · ${gate.jacobianPass ? "PASS" : "FAIL"}</strong>
          </li>
          <li>
            <span>Force Residual (&lt; 1e-3)</span>
            <strong class="${gate.forceResPass ? "ok" : "fail"}">${loadCase.forceResidual.toExponential(1)} · ${gate.forceResPass ? "PASS" : "WARN"}</strong>
          </li>
          <li>
            <span>Moment Residual (&lt; 1e-3)</span>
            <strong class="${gate.momentResPass ? "ok" : "fail"}">${loadCase.momentResidual.toExponential(1)} · ${gate.momentResPass ? "PASS" : "WARN"}</strong>
          </li>
          <li>
            <span>Solid Mesh Density</span>
            <strong>${loadCase.nodes.toLocaleString("en-US")} nodes · ${loadCase.elements.toLocaleString("en-US")} elems</strong>
          </li>
        </ul>
        <p class="jf-hint">${esc(loadCase.label)} · Chord wall t = ${loadCase.chordWallMm} mm, nominal brace stress ${loadCase.nominalMPa.toFixed(1)} MPa.</p>
      </section>
    </div>
  </div>`;
}
