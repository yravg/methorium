/**
 * Wave 3F (W-S09 · FM-24, FM-25, FM-26) — Pure Wave-Slam & Mudmat Entry Transient CFD
 * Synchronized History, Multi-Mesh Convergence Overlay, and Multi-Point Cell Probe Table.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

export type CfdCaseKind = "wave_slam" | "mudmat_entry";

export interface CfdTimeSample {
  readonly timeS: number;
  readonly forceKN: number;
  readonly maxPressureKPa: number;
  readonly alphaWetFrac: number;
}

export interface MeshLevelSeries {
  readonly level: "coarse" | "medium" | "fine";
  readonly cells: number;
  readonly samples: readonly CfdTimeSample[];
  readonly peakForceKN: number;
  readonly peakTimeS: number;
  readonly maxPressureKPa: number;
}

export interface MeshConvergenceSummary {
  readonly caseKind: CfdCaseKind;
  readonly firstContactS: number;
  readonly peakTimeS: number;
  readonly series: readonly MeshLevelSeries[];
  readonly fineVsMediumDeltaPct: number;
  readonly fineVsCoarseDeltaPct: number;
  readonly converged: boolean;
}

export interface CellProbe {
  readonly id: string;
  readonly label: string;
  readonly xM: number;
  readonly yM: number;
}

export interface CellProbeReading {
  readonly probe: CellProbe;
  readonly timeS: number;
  readonly alpha: number;
  readonly pressurePa: number;
}

export const MAX_CELL_PROBES = 6;

export const DEFAULT_CELL_PROBES: readonly CellProbe[] = [
  { id: "P1", label: "Mudmat Center", xM: 0.0, yM: -0.15 },
  { id: "P2", label: "Leading Edge", xM: 2.8, yM: -0.12 },
  { id: "P3", label: "Skirt Lip", xM: -2.9, yM: -0.45 },
];

export const PRESET_EXTRA_PROBES: readonly CellProbe[] = [
  { id: "P4", label: "Leg Node Bay", xM: 1.4, yM: 0.6 },
  { id: "P5", label: "Brace Crown", xM: -1.2, yM: 1.1 },
  { id: "P6", label: "Wake Core", xM: -3.5, yM: 0.25 },
];

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDeterministicSeries(
  caseKind: CfdCaseKind,
  scaleFactor: number,
  cells: number,
  level: "coarse" | "medium" | "fine",
): MeshLevelSeries {
  const isSlam = caseKind === "wave_slam";
  const basePeakKN = isSlam ? 412.0 : 268.0;
  const basePeakKPa = isSlam ? 118.0 : 74.0;
  const tContact = isSlam ? 0.35 : 0.60;
  const tPeak = isSlam ? 0.75 : 1.35;
  const sigma = isSlam ? 0.24 : 0.42;

  const samples: CfdTimeSample[] = [];
  let peakForceKN = 0;
  let peakTimeS = 0;
  let maxPressureKPa = 0;

  for (let i = 0; i <= 24; i += 1) {
    const timeS = Number((i * 0.1).toFixed(2));
    const pulse =
      timeS < tContact
        ? 0.04 * (timeS / Math.max(0.01, tContact))
        : Math.exp(-Math.pow((timeS - tPeak) / sigma, 2)) +
          0.18 * Math.exp(-Math.max(0, timeS - tPeak) * 0.9);
    const forceKN = Number((basePeakKN * scaleFactor * Math.min(1.08, pulse)).toFixed(2));
    const samplePressureKPa = Number(
      (basePeakKPa * scaleFactor * Math.min(1.12, pulse * 1.04)).toFixed(2),
    );
    const alphaWetFrac = Number(
      Math.max(0, Math.min(1, timeS < tContact ? 0.05 : 0.25 + 0.75 * (1 - Math.exp(-(timeS - tContact) * 2.2)))).toFixed(3),
    );
    samples.push({ timeS, forceKN, maxPressureKPa: samplePressureKPa, alphaWetFrac });
    if (forceKN > peakForceKN) {
      peakForceKN = forceKN;
      peakTimeS = timeS;
    }
    if (samplePressureKPa > maxPressureKPa) {
      maxPressureKPa = samplePressureKPa;
    }
  }

  return { level, cells, samples, peakForceKN, peakTimeS, maxPressureKPa };
}

/** Build deterministic fictional coarse / medium / fine transient CFD convergence summary (FM-25). */
export function buildMeshConvergence(caseKind: CfdCaseKind): MeshConvergenceSummary {
  const coarse = buildDeterministicSeries(caseKind, 0.915, 24000, "coarse");
  const medium = buildDeterministicSeries(caseKind, 0.978, 72000, "medium");
  const fine = buildDeterministicSeries(caseKind, 1.0, 196000, "fine");

  const finePeak = Math.max(1e-6, fine.peakForceKN);
  const fineVsMediumDeltaPct = Math.abs((fine.peakForceKN - medium.peakForceKN) / finePeak) * 100;
  const fineVsCoarseDeltaPct = Math.abs((fine.peakForceKN - coarse.peakForceKN) / finePeak) * 100;

  return {
    caseKind,
    firstContactS: caseKind === "wave_slam" ? 0.35 : 0.60,
    peakTimeS: fine.peakTimeS,
    series: [coarse, medium, fine],
    fineVsMediumDeltaPct,
    fineVsCoarseDeltaPct,
    converged: fineVsMediumDeltaPct < 3.0,
  };
}

/** Sample a series at a given timestamp using nearest frame. */
export function sampleAtTime(series: MeshLevelSeries, timeS: number): CfdTimeSample {
  const first = series.samples[0];
  if (!first) {
    return { timeS, forceKN: 0, maxPressureKPa: 0, alphaWetFrac: 0 };
  }
  let best = first;
  let bestDiff = Math.abs(first.timeS - timeS);
  for (const s of series.samples) {
    const d = Math.abs(s.timeS - timeS);
    if (d < bestDiff) {
      bestDiff = d;
      best = s;
    }
  }
  return best;
}

/** Evaluate up to MAX_CELL_PROBES pinned (x, y) cells at timestamp timeS (FM-26). */
export function evaluateCellProbes(
  probes: readonly CellProbe[],
  summary: MeshConvergenceSummary,
  timeS: number,
): CellProbeReading[] {
  const fine = summary.series[summary.series.length - 1];
  if (!fine) return [];
  const frame = sampleAtTime(fine, timeS);
  return probes.slice(0, MAX_CELL_PROBES).map((probe) => {
    const spatialFactor = Math.max(0.25, 1 - 0.11 * Math.hypot(probe.xM * 0.5, probe.yM));
    const depthBias = probe.yM < 0 ? 0.18 : -0.14;
    const alpha = Math.max(0, Math.min(1, Number((frame.alphaWetFrac * spatialFactor + depthBias).toFixed(3))));
    const pressurePa = Math.round(frame.maxPressureKPa * 1000 * spatialFactor * (0.45 + 0.55 * alpha));
    return { probe, timeS: frame.timeS, alpha, pressurePa };
  });
}

/** Pin a new cell probe up to MAX_CELL_PROBES without duplicates. */
export function addCellProbe(probes: readonly CellProbe[], next: CellProbe): CellProbe[] {
  if (probes.length >= MAX_CELL_PROBES) return [...probes];
  if (probes.some((p) => p.id === next.id)) return [...probes];
  return [...probes, next];
}

export function removeCellProbe(probes: readonly CellProbe[], id: string): CellProbe[] {
  return probes.filter((p) => p.id !== id);
}

/** Export pinned cell probe readings across current timestamp as CSV (FM-26). */
export function formatProbesCsv(readings: readonly CellProbeReading[]): string {
  const header = "probe_id,label,x_m,y_m,time_s,alpha_water,pressure_pa";
  const rows = readings.map(
    (r) =>
      `${r.probe.id},"${r.probe.label.replace(/"/g, '""')}",${r.probe.xM.toFixed(2)},${r.probe.yM.toFixed(2)},${r.timeS.toFixed(2)},${r.alpha.toFixed(3)},${r.pressurePa}`,
  );
  return [header, ...rows].join("\n") + "\n";
}

/** Pure SVG Force-Time History with synced time cursor & optional mesh overlay (FM-24, FM-25). */
export function renderForceHistorySvg(
  summary: MeshConvergenceSummary,
  timeS: number,
  overlayMeshes: boolean,
): string {
  const w = 440;
  const h = 210;
  const padL = 46;
  const padR = 16;
  const padT = 26;
  const padB = 28;
  const maxT = 2.4;
  const fine = summary.series[summary.series.length - 1];
  const maxF = Math.max(100, Math.ceil(((fine?.peakForceKN ?? 420) * 1.15) / 100) * 100);

  const sx = (t: number) => padL + (Math.max(0, Math.min(maxT, t)) / maxT) * (w - padL - padR);
  const sy = (f: number) => h - padB - (Math.max(0, Math.min(maxF, f)) / maxF) * (h - padT - padB);

  const palette: Record<MeshLevelSeries["level"], { stroke: string; dash: string; width: string }> = {
    coarse: { stroke: "#94a3b8", dash: "4 3", width: "1.5" },
    medium: { stroke: "#0284c7", dash: "2 2", width: "1.7" },
    fine: { stroke: "#007565", dash: "", width: "2.2" },
  };

  const visibleSeries = overlayMeshes ? summary.series : fine ? [fine] : [];
  const cursorX = sx(timeS);
  const contactX = sx(summary.firstContactS);
  const peakX = sx(summary.peakTimeS);
  const curSample = fine ? sampleAtTime(fine, timeS) : { timeS, forceKN: 0, maxPressureKPa: 0, alphaWetFrac: 0 };

  const yTicks = [0, Math.round(maxF / 2), maxF];
  const xTicks = [0, 0.6, 1.2, 1.8, 2.4];

  return `<svg class="cfd-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Transient CFD Force-Time History">
    <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#f8fafb" />
    ${yTicks
      .map(
        (v) => `<line x1="${padL}" y1="${sy(v).toFixed(1)}" x2="${w - padR}" y2="${sy(v).toFixed(1)}" stroke="#e2e9ed" />
        <text x="${padL - 6}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${v}</text>`,
      )
      .join("")}
    ${xTicks
      .map(
        (t) => `<line x1="${sx(t).toFixed(1)}" y1="${padT}" x2="${sx(t).toFixed(1)}" y2="${h - padB}" stroke="#edf2f4" />
        <text x="${sx(t).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">${t.toFixed(1)}s</text>`,
      )
      .join("")}
    <line x1="${contactX.toFixed(1)}" y1="${padT}" x2="${contactX.toFixed(1)}" y2="${h - padB}" stroke="#d97706" stroke-dasharray="3 3" />
    <line x1="${peakX.toFixed(1)}" y1="${padT}" x2="${peakX.toFixed(1)}" y2="${h - padB}" stroke="#dc2626" stroke-dasharray="3 3" />
    ${visibleSeries
      .map((s) => {
        const st = palette[s.level];
        const pts = s.samples.map((p) => `${sx(p.timeS).toFixed(1)},${sy(p.forceKN).toFixed(1)}`).join(" ");
        return `<polyline points="${pts}" fill="none" stroke="${st.stroke}" stroke-width="${st.width}" ${st.dash ? `stroke-dasharray="${st.dash}"` : ""} />`;
      })
      .join("")}
    <line x1="${cursorX.toFixed(1)}" y1="${padT}" x2="${cursorX.toFixed(1)}" y2="${h - padB}" stroke="#162730" stroke-width="1.4" />
    <circle cx="${cursorX.toFixed(1)}" cy="${sy(curSample.forceKN).toFixed(1)}" r="4.5" fill="#007565" stroke="#fff" stroke-width="1.5" />
    <text x="${padL}" y="15" font-size="9.5" font-family="ui-monospace, monospace" fill="#162730">t=${curSample.timeS.toFixed(2)}s · |F|=${curSample.forceKN.toFixed(1)} kN · p_max=${curSample.maxPressureKPa.toFixed(1)} kPa</text>
  </svg>`;
}

export interface CfdCompareRenderState {
  readonly summary: MeshConvergenceSummary;
  readonly timeS: number;
  readonly overlayMeshes: boolean;
  readonly probes: readonly CellProbe[];
}

export function renderCfdCompareHtml(state: CfdCompareRenderState): string {
  const { summary, timeS, overlayMeshes, probes } = state;
  const readings = evaluateCellProbes(probes, summary, timeS);
  const fine = summary.series[summary.series.length - 1];
  const cur = fine ? sampleAtTime(fine, timeS) : { timeS, forceKN: 0, maxPressureKPa: 0, alphaWetFrac: 0 };

  return `<div class="cfd-root" data-screen="W-S09">
    <section class="cfd-card" data-feature="FM-24">
      <div class="cfd-card-head">
        <h3>Transient CFD History &amp; Mesh Convergence (Fictional)</h3>
        <div class="cfd-head-controls">
          <div class="cfd-seg" role="group" aria-label="CFD transient case">
            <button type="button" data-cfd-case="wave_slam" aria-pressed="${summary.caseKind === "wave_slam"}">Wave Slam</button>
            <button type="button" data-cfd-case="mudmat_entry" aria-pressed="${summary.caseKind === "mudmat_entry"}">Mudmat Entry</button>
          </div>
          <span class="cfd-pill ${summary.converged ? "pass" : "warn"}">Fine vs Med Δ ${summary.fineVsMediumDeltaPct.toFixed(1)}%</span>
        </div>
      </div>

      <div class="cfd-svg-wrap">${renderForceHistorySvg(summary, timeS, overlayMeshes)}</div>

      <div class="cfd-toolbar">
        <label class="cfd-time-slider">
          <span>Time (s)</span>
          <input type="range" id="cfd-time" min="0" max="2.4" step="0.05" value="${timeS.toFixed(2)}" />
          <code>${timeS.toFixed(2)} s</code>
        </label>
        <div class="cfd-jump-btns">
          <button type="button" id="cfd-jump-contact" class="cfd-btn-sm">First Contact (${summary.firstContactS.toFixed(2)}s)</button>
          <button type="button" id="cfd-jump-peak" class="cfd-btn-sm primary">Peak |F| (${summary.peakTimeS.toFixed(2)}s)</button>
          <button type="button" id="cfd-toggle-mesh" class="cfd-btn-sm" aria-pressed="${overlayMeshes}">Overlay Mesh Levels</button>
        </div>
      </div>

      <div class="cfd-mini-kpis">
        <div><span>Instant Force |F|</span><strong>${cur.forceKN.toFixed(1)} kN</strong></div>
        <div><span>Max Wall Pressure</span><strong>${cur.maxPressureKPa.toFixed(1)} kPa</strong></div>
        <div><span>Wetted α Fraction</span><strong>${(cur.alphaWetFrac * 100).toFixed(0)}%</strong></div>
      </div>
    </section>

    <div class="cfd-bottom-grid">
      <section class="cfd-card" data-feature="FM-25">
        <div class="cfd-card-head">
          <h3>Mesh Convergence Table</h3>
          <span class="cfd-pill muted">3 levels</span>
        </div>
        <div class="cfd-table-wrap">
          <table class="cfd-table">
            <thead><tr><th>Mesh</th><th class="num">Cells</th><th class="num">Peak |F|</th><th class="num">Max p</th></tr></thead>
            <tbody>
              ${summary.series
                .map(
                  (s) => `<tr>
                    <td><span class="cfd-dot ${s.level}"></span><strong>${s.level}</strong></td>
                    <td class="num">${s.cells.toLocaleString("en-US")}</td>
                    <td class="num">${s.peakForceKN.toFixed(1)} kN</td>
                    <td class="num">${s.maxPressureKPa.toFixed(1)} kPa</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="cfd-card" data-feature="FM-26">
        <div class="cfd-card-head">
          <h3>Pinned Cell Probes (${probes.length}/${MAX_CELL_PROBES})</h3>
          <div class="cfd-actions">
            <button type="button" id="cfd-add-probe" class="cfd-btn-sm" ${probes.length >= MAX_CELL_PROBES ? "disabled" : ""}>+ Pin Probe</button>
            <button type="button" id="cfd-export-csv" class="cfd-btn-sm">Export CSV</button>
          </div>
        </div>
        <div class="cfd-table-wrap">
          <table class="cfd-table">
            <thead><tr><th>Probe</th><th>(x, y) m</th><th class="num">α</th><th class="num">Pressure</th><th></th></tr></thead>
            <tbody>
              ${readings
                .map(
                  (r) => `<tr>
                    <td><code>${esc(r.probe.id)}</code> ${esc(r.probe.label)}</td>
                    <td class="mono">(${r.probe.xM.toFixed(1)}, ${r.probe.yM.toFixed(2)})</td>
                    <td class="num">${r.alpha.toFixed(2)}</td>
                    <td class="num">${r.pressurePa.toLocaleString("en-US")} Pa</td>
                    <td class="num"><button type="button" class="cfd-del" data-del-probe="${esc(r.probe.id)}" aria-label="Remove ${esc(r.probe.id)}">✕</button></td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>`;
}
