/**
 * Wave 3E (W-S08 · FM-21, FM-22, FM-23) — Pure Crane Radius vs. SWL Capacity Curve,
 * 4-Leg DNV-ST-N001 Skew-Load Rigging Check, and 5-Check Traffic-Light Screening Summary.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

import type { Cad } from "../../../packages/cad-core";
import type { Sim } from "../../../services/solvers";

export interface CraneChartPoint {
  readonly radiusM: number;
  readonly swlTonnes: number;
}

/** Fictional HLV-9000 crane capacity chart (20–65 m radius; 40 m -> 2500 t, 48 m -> 1920 t). */
export const HLV_CRANE_CHART: readonly CraneChartPoint[] = [
  { radiusM: 20, swlTonnes: 3200 },
  { radiusM: 30, swlTonnes: 2900 },
  { radiusM: 40, swlTonnes: 2500 },
  { radiusM: 48, swlTonnes: 1920 },
  { radiusM: 55, swlTonnes: 1450 },
  { radiusM: 65, swlTonnes: 950 },
];

export type TrafficLevel = "PASS" | "WARN" | "FAIL";

export interface RiggingSkewResult {
  readonly slingLengthM: number;
  readonly horizontalSpreadM: number;
  readonly slingAngleDeg: number;
  readonly skewFactor: number;
  readonly nominalLegT: number;
  readonly peakLegT: number;
  readonly shackleWllT: number;
  readonly shackleUtilPct: number;
  readonly anglePass: boolean;
}

export interface ScreeningCheckRow {
  readonly id: string;
  readonly label: string;
  readonly demandText: string;
  readonly limitText: string;
  readonly utilPct: number;
  readonly level: TrafficLevel;
  readonly stepId: string;
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Piecewise-linear interpolation of crane SWL (t) at working radius (m). */
export function interpolateCraneSwl(
  radiusM: number,
  curve: readonly CraneChartPoint[] = HLV_CRANE_CHART,
): number {
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (!first || !last) return 0;
  if (radiusM <= first.radiusM) return first.swlTonnes;
  if (radiusM >= last.radiusM) return last.swlTonnes;

  for (let i = 0; i < curve.length - 1; i += 1) {
    const a = curve[i];
    const b = curve[i + 1];
    if (!a || !b) continue;
    if (radiusM >= a.radiusM && radiusM <= b.radiusM) {
      const span = b.radiusM - a.radiusM || 1;
      const t = (radiusM - a.radiusM) / span;
      return a.swlTonnes + t * (b.swlTonnes - a.swlTonnes);
    }
  }
  return last.swlTonnes;
}

/** Compute 4-leg sling geometry, fleet angle, and DNV-ST-N001 skew-load tension (FM-22). */
export function computeRiggingCheck(
  hookLoadT: number,
  slingLengthM: number,
  topBay: readonly [number, number],
  skewFactor: number,
  shackleWllT: number,
): RiggingSkewResult {
  const halfDiag = Math.hypot(topBay[0] / 2, topBay[1] / 2);
  const safeSling = Math.max(halfDiag + 0.5, slingLengthM);
  const cosTheta = Math.min(0.99, halfDiag / safeSling);
  const sinTheta = Math.max(0.1, Math.sqrt(Math.max(0.01, 1 - cosTheta * cosTheta)));
  const slingAngleDeg = (Math.asin(sinTheta) * 180) / Math.PI;
  const nominalLegT = hookLoadT / (4 * sinTheta);
  const safeSkew = Math.max(1.0, skewFactor);
  const peakLegT = nominalLegT * safeSkew;
  const safeShackle = Math.max(1, shackleWllT);
  const shackleUtilPct = (peakLegT / safeShackle) * 100;

  return {
    slingLengthM: safeSling,
    horizontalSpreadM: halfDiag,
    slingAngleDeg,
    skewFactor: safeSkew,
    nominalLegT,
    peakLegT,
    shackleWllT: safeShackle,
    shackleUtilPct,
    anglePass: slingAngleDeg >= 60,
  };
}

export function classifyUtilization(utilPct: number): TrafficLevel {
  if (utilPct > 100) return "FAIL";
  if (utilPct >= 80) return "WARN";
  return "PASS";
}

/** Build 5-check traffic-light screening summary (FM-23). */
export function evaluateScreeningChecks(
  sim: Sim,
  craneSwlT: number,
  rigging: RiggingSkewResult,
  bearingLimitKPa = 150,
): ScreeningCheckRow[] {
  const effHookLimit = Math.min(sim.settings.hookLimit, craneSwlT);
  const hookPct = (sim.hookLoad / Math.max(1, effHookLimit)) * 100;
  const slingPct = (rigging.peakLegT / Math.max(1, sim.settings.slingLimit)) * 100;
  const axialPct = sim.utilization * 100;
  const bearingPct = (sim.bearingKPa / Math.max(1, bearingLimitKPa)) * 100;
  const splashDemand = Math.min(sim.settings.speedLimit * 1.15, 0.35);
  const splashPct = (splashDemand / Math.max(0.01, sim.settings.speedLimit)) * 100;

  return [
    {
      id: "hook",
      label: "Crane Hook SWL",
      demandText: `${sim.hookLoad.toFixed(1)} t`,
      limitText: `${effHookLimit.toFixed(0)} t`,
      utilPct: hookPct,
      level: classifyUtilization(hookPct),
      stepId: "s3",
    },
    {
      id: "sling",
      label: `4-Leg Sling (×${rigging.skewFactor.toFixed(2)})`,
      demandText: `${rigging.peakLegT.toFixed(1)} t`,
      limitText: `${sim.settings.slingLimit.toFixed(0)} t`,
      utilPct: slingPct,
      level: classifyUtilization(slingPct),
      stepId: "s3",
    },
    {
      id: "axial",
      label: "Member Axial Stress",
      demandText: `${axialPct.toFixed(1)}% Fy`,
      limitText: `${sim.settings.yieldMPa.toFixed(0)} MPa`,
      utilPct: axialPct,
      level: classifyUtilization(axialPct),
      stepId: "s5",
    },
    {
      id: "bearing",
      label: "Mudmat Bearing",
      demandText: `${sim.bearingKPa.toFixed(1)} kPa`,
      limitText: `${bearingLimitKPa.toFixed(0)} kPa`,
      utilPct: bearingPct,
      level: classifyUtilization(bearingPct),
      stepId: "s8",
    },
    {
      id: "splash",
      label: "Splash Lowering Rate",
      demandText: `${splashDemand.toFixed(2)} m/s`,
      limitText: `${sim.settings.speedLimit.toFixed(2)} m/s`,
      utilPct: splashPct,
      level: classifyUtilization(splashPct),
      stepId: "s6",
    },
  ];
}

/** Pure SVG Radius-vs-SWL Crane Chart plot with live operating point (FM-21). */
export function renderCraneChartSvg(
  radiusM: number,
  hookLoadT: number,
  curve: readonly CraneChartPoint[] = HLV_CRANE_CHART,
): string {
  const w = 380;
  const h = 210;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const minR = 20;
  const maxR = 65;
  const maxSwl = 3500;

  const sx = (r: number) => padL + ((r - minR) / (maxR - minR)) * (w - padL - padR);
  const sy = (swl: number) => h - padB - (swl / maxSwl) * (h - padT - padB);

  const pts = curve.map((p) => `${sx(p.radiusM).toFixed(1)},${sy(p.swlTonnes).toFixed(1)}`).join(" ");
  const areaPts = `${sx(minR).toFixed(1)},${sy(0).toFixed(1)} ${pts} ${sx(maxR).toFixed(1)},${sy(0).toFixed(1)}`;
  const swlAtR = interpolateCraneSwl(radiusM, curve);
  const opX = sx(Math.max(minR, Math.min(maxR, radiusM)));
  const opY = sy(Math.max(0, Math.min(maxSwl, hookLoadT)));
  const swlY = sy(swlAtR);
  const over = hookLoadT > swlAtR;
  const dotColor = over ? "#b42318" : hookLoadT / Math.max(1, swlAtR) >= 0.8 ? "#b45309" : "#007565";

  const yTicks = [0, 1000, 2000, 3000];
  const xTicks = [20, 30, 40, 50, 60];

  return `<svg class="cc-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="HLV Crane Radius versus SWL capacity curve">
    <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#f8fafb" />
    ${yTicks
      .map(
        (v) => `<line x1="${padL}" y1="${sy(v).toFixed(1)}" x2="${w - padR}" y2="${sy(v).toFixed(1)}" stroke="#e2e9ed" />
        <text x="${padL - 6}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${v}</text>`,
      )
      .join("")}
    ${xTicks
      .map(
        (r) => `<line x1="${sx(r).toFixed(1)}" y1="${padT}" x2="${sx(r).toFixed(1)}" y2="${h - padB}" stroke="#edf2f4" />
        <text x="${sx(r).toFixed(1)}" y="${h - 12}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${r}m</text>`,
      )
      .join("")}
    <polygon points="${areaPts}" fill="rgba(0,117,101,0.08)" />
    <polyline points="${pts}" fill="none" stroke="#007565" stroke-width="2" />
    <line x1="${opX.toFixed(1)}" y1="${swlY.toFixed(1)}" x2="${opX.toFixed(1)}" y2="${h - padB}" stroke="#64748b" stroke-dasharray="3 3" />
    <circle cx="${opX.toFixed(1)}" cy="${swlY.toFixed(1)}" r="3.5" fill="#007565" />
    <circle cx="${opX.toFixed(1)}" cy="${opY.toFixed(1)}" r="5.5" fill="${dotColor}" stroke="#fff" stroke-width="1.5" />
    <text x="${padL + 6}" y="${padT + 10}" font-size="9.5" font-family="ui-monospace, monospace" fill="#162730">SWL @ ${radiusM.toFixed(0)}m = ${swlAtR.toFixed(0)} t · Hook = ${hookLoadT.toFixed(0)} t</text>
  </svg>`;
}

export interface CranePanelRenderState {
  readonly cad: Cad;
  readonly sim: Sim;
  readonly radiusM: number;
  readonly skewFactor: number;
  readonly shackleWllT: number;
}

export function renderCraneChartPanelHtml(state: CranePanelRenderState): string {
  const { cad, sim, radiusM, skewFactor, shackleWllT } = state;
  const swlAtR = interpolateCraneSwl(radiusM);
  const reserveT = swlAtR - sim.hookLoad;
  const utilPct = (sim.hookLoad / Math.max(1, swlAtR)) * 100;
  const level = classifyUtilization(utilPct);
  const rigging = computeRiggingCheck(
    sim.hookLoad,
    cad.recipe.slingLength,
    cad.recipe.topBay,
    skewFactor,
    shackleWllT,
  );
  const checks = evaluateScreeningChecks(sim, swlAtR, rigging);

  return `<div class="cc-root" data-screen="W-S08">
    <div class="cc-top-grid">
      <section class="cc-card" data-feature="FM-21">
        <div class="cc-card-head">
          <h3>HLV-9000 Crane Chart (Fictional)</h3>
          <span class="cc-pill ${level.toLowerCase()}">${level} · ${utilPct.toFixed(1)}% SWL</span>
        </div>
        <div class="cc-svg-wrap">${renderCraneChartSvg(radiusM, sim.hookLoad)}</div>
        <div class="cc-slider-row">
          <label>
            <span>Radius (m)</span>
            <input type="range" id="cc-radius" min="20" max="65" step="1" value="${radiusM}" />
            <code>${radiusM} m</code>
          </label>
        </div>
        <div class="cc-mini-kpis">
          <div><span>Chart SWL</span><strong>${swlAtR.toFixed(0)} t</strong></div>
          <div><span>Hook Load</span><strong>${sim.hookLoad.toFixed(1)} t</strong></div>
          <div><span>Reserve</span><strong>${reserveT >= 0 ? "+" : ""}${reserveT.toFixed(0)} t</strong></div>
        </div>
      </section>

      <section class="cc-card" data-feature="FM-22">
        <div class="cc-card-head">
          <h3>4-Leg Rigging &amp; DNV Skew-Load</h3>
          <span class="cc-pill ${rigging.anglePass ? "pass" : "warn"}">${rigging.slingAngleDeg.toFixed(1)}° angle</span>
        </div>
        <div class="cc-skew-toggle" role="group" aria-label="DNV skew-load factor">
          <button type="button" data-skew="1.0" aria-pressed="${skewFactor <= 1.01}">Symmetric (1.00×)</button>
          <button type="button" data-skew="1.25" aria-pressed="${skewFactor > 1.01}">DNV 75/25 Skew (1.25×)</button>
        </div>
        <div class="cc-mini-kpis">
          <div><span>Nominal leg</span><strong>${rigging.nominalLegT.toFixed(1)} t</strong></div>
          <div><span>Peak skewed</span><strong>${rigging.peakLegT.toFixed(1)} t</strong></div>
          <div><span>Shackle WLL</span><strong>${rigging.shackleUtilPct.toFixed(1)}%</strong></div>
        </div>
        <p class="cc-hint">Sling length ${rigging.slingLengthM.toFixed(1)} m over ${rigging.horizontalSpreadM.toFixed(2)} m half-diagonal. Shackle WLL basis: ${rigging.shackleWllT} t.</p>
      </section>
    </div>

    <section class="cc-card" data-feature="FM-23">
      <div class="cc-card-head">
        <h3>Code Screening Traffic-Light Summary</h3>
        <span class="cc-hint-inline">PASS &lt; 80% · WARN 80–100% · FAIL &gt; 100%</span>
      </div>
      <div class="cc-checks-grid">
        ${checks
          .map(
            (c) => `<button type="button" class="cc-check-tile ${c.level.toLowerCase()}" data-jump-step="${esc(c.stepId)}">
              <div class="cc-check-top">
                <strong>${esc(c.label)}</strong>
                <span class="cc-pill ${c.level.toLowerCase()}">${c.level}</span>
              </div>
              <div class="cc-check-vals">${esc(c.demandText)} / ${esc(c.limitText)} · <b>${c.utilPct.toFixed(1)}%</b></div>
              <div class="cc-check-step">Inspect step ${esc(c.stepId.toUpperCase())} →</div>
            </button>`,
          )
          .join("")}
      </div>
    </section>
  </div>`;
}
