/**
 * Wave 3D (W-S05 · FM-12, FM-13, FM-14) — Pure Weight Control, MTO & CoG Envelope Math + HTML/SVG Renderers.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

import type { Cad } from "../../../packages/cad-core";

export type MtoKind = "leg" | "brace" | "mudmat";
export type MtoSortKey = "id" | "kind" | "lengthM" | "massT";

export interface MtoRow {
  readonly id: string;
  readonly kind: MtoKind;
  readonly quantity: number;
  readonly lengthM: number;
  readonly diameterOrWidthM: number;
  readonly wallOrThicknessM: number;
  readonly massT: number;
}

export interface WeightControlOptions {
  readonly includeGrowth: boolean;
  readonly growthPct: number;
  readonly riggingTonnes: number;
  readonly daf: number;
  readonly hookLimitTonnes: number;
  readonly seawaterDensity?: number;
}

export interface WeightControlSummary {
  readonly drySteelT: number;
  readonly growthContingencyT: number;
  readonly riggingT: number;
  readonly totalRiggedT: number;
  readonly dynamicHookLoadT: number;
  readonly swlUtilizationPct: number;
  readonly swlPass: boolean;
  readonly submergedWeightT: number;
  readonly memberCount: number;
}

export interface PadeyeLoad {
  readonly id: "P1" | "P2" | "P3" | "P4";
  readonly x: number;
  readonly z: number;
  readonly loadT: number;
  readonly sharePct: number;
}

export interface CogEnvelope {
  readonly halfX: number;
  readonly halfZ: number;
  readonly toleranceM: number;
  readonly shiftX: number;
  readonly shiftZ: number;
  readonly radialOffsetM: number;
  readonly withinTolerance: boolean;
  readonly totalRiggedT: number;
  readonly padeyes: readonly PadeyeLoad[];
  readonly maxPadeyeT: number;
  readonly skewFactor: number;
}

export const DEFAULT_WEIGHT_OPTIONS: WeightControlOptions = {
  includeGrowth: true,
  growthPct: 5,
  riggingTonnes: 25,
  daf: 1.1,
  hookLimitTonnes: 2500,
  seawaterDensity: 1.025,
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function classifyMember(id: string): MtoKind {
  const upper = id.toUpperCase();
  if (upper.startsWith("LEG") || upper.includes("LEG")) return "leg";
  if (upper.startsWith("MUD") || upper.includes("MAT")) return "mudmat";
  return "brace";
}

/** Build interactive MTO rows matching design.ts#takeoff() mass formula to 0.00001 t. */
export function buildMtoRows(cad: Cad): MtoRow[] {
  const { density, mudmat, matThickness } = cad.recipe;
  const rows: MtoRow[] = cad.members.map(({ id, a, b, diameter, wall }) => {
    const lengthM = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const massT = Math.PI * wall * (diameter - wall) * lengthM * density;
    return {
      id,
      kind: classifyMember(id),
      quantity: 1,
      lengthM,
      diameterOrWidthM: diameter,
      wallOrThicknessM: wall,
      massT,
    };
  });
  rows.push({
    id: "mudmat",
    kind: "mudmat",
    quantity: 4,
    lengthM: mudmat,
    diameterOrWidthM: mudmat,
    wallOrThicknessM: matThickness,
    massT: 4 * mudmat ** 2 * matThickness * density,
  });
  return rows;
}

export function filterMtoRows(
  rows: readonly MtoRow[],
  query: string,
  kind: "all" | MtoKind = "all",
): MtoRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (kind !== "all" && row.kind !== kind) return false;
    if (!q) return true;
    return row.id.toLowerCase().includes(q) || row.kind.includes(q);
  });
}

export function sortMtoRows(
  rows: readonly MtoRow[],
  key: MtoSortKey,
  direction: "asc" | "desc" = "desc",
): MtoRow[] {
  const mul = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === "id" || key === "kind") return a[key].localeCompare(b[key]) * mul;
    return (a[key] - b[key]) * mul;
  });
}

/** Compute Dry, Growth Contingency, Rigged, Dynamic Hook Load, SWL %, and Submerged Weight (FM-13). */
export function computeWeightControl(
  cad: Cad,
  options: Partial<WeightControlOptions> = {},
): WeightControlSummary {
  const cfg: WeightControlOptions = { ...DEFAULT_WEIGHT_OPTIONS, ...options };
  const rows = buildMtoRows(cad);
  const drySteelT = rows.reduce((sum, r) => sum + r.massT, 0);
  const growthPct = Math.max(0, Math.min(30, cfg.growthPct));
  const growthContingencyT = cfg.includeGrowth ? drySteelT * (growthPct / 100) : 0;
  const riggingT = Math.max(0, cfg.riggingTonnes);
  const totalRiggedT = drySteelT + growthContingencyT + riggingT;
  const daf = Math.max(1.0, cfg.daf);
  const dynamicHookLoadT = totalRiggedT * daf;
  const hookLimit = Math.max(1, cfg.hookLimitTonnes);
  const swlUtilizationPct = (dynamicHookLoadT / hookLimit) * 100;
  const rhoWater = cfg.seawaterDensity ?? 1.025;
  const rhoSteel = Math.max(1.1, cad.recipe.density);
  const submergedWeightT = drySteelT * (1 - rhoWater / rhoSteel);
  return {
    drySteelT,
    growthContingencyT,
    riggingT,
    totalRiggedT,
    dynamicHookLoadT,
    swlUtilizationPct,
    swlPass: swlUtilizationPct <= 100,
    submergedWeightT,
    memberCount: rows.length,
  };
}

/** Compute Plan-View CoG shift envelope vs. 4-point topBay lift padeyes & 4-leg load split (FM-14). */
export function computeCogEnvelope(
  cad: Cad,
  shiftX: number,
  shiftZ: number,
  totalRiggedT: number,
  toleranceM = 0.5,
): CogEnvelope {
  const halfX = Math.max(0.5, cad.recipe.topBay[0] / 2);
  const halfZ = Math.max(0.5, cad.recipe.topBay[1] / 2);
  const dx = Math.max(-halfX * 0.85, Math.min(halfX * 0.85, shiftX));
  const dz = Math.max(-halfZ * 0.85, Math.min(halfZ * 0.85, shiftZ));
  const radialOffsetM = Math.hypot(dx, dz);

  // Bilinear planar equilibrium across the 4 rectangular padeyes:
  // sum(w_i) = 1, sum(w_i * x_i) = dx, sum(w_i * z_i) = dz
  const corners: readonly { id: "P1" | "P2" | "P3" | "P4"; sx: number; sz: number }[] = [
    { id: "P1", sx: -1, sz: -1 },
    { id: "P2", sx: 1, sz: -1 },
    { id: "P3", sx: 1, sz: 1 },
    { id: "P4", sx: -1, sz: 1 },
  ];
  const rawWeights = corners.map((c) => Math.max(0, 0.25 * (1 + (c.sx * dx) / halfX) * (1 + (c.sz * dz) / halfZ)));
  const totalW = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const padeyes: PadeyeLoad[] = corners.map((c, idx) => {
    const share = (rawWeights[idx] ?? 0) / totalW;
    return {
      id: c.id,
      x: c.sx * halfX,
      z: c.sz * halfZ,
      loadT: totalRiggedT * share,
      sharePct: share * 100,
    };
  });
  const maxPadeyeT = Math.max(...padeyes.map((p) => p.loadT));
  const avgPadeyeT = totalRiggedT / 4 || 1;

  return {
    halfX,
    halfZ,
    toleranceM,
    shiftX: dx,
    shiftZ: dz,
    radialOffsetM,
    withinTolerance: radialOffsetM <= toleranceM + 1e-9,
    totalRiggedT,
    padeyes,
    maxPadeyeT,
    skewFactor: maxPadeyeT / avgPadeyeT,
  };
}

/** Pure SVG plan-view CoG envelope plot with padeye polygon, tolerance ellipse, and corner loads. */
export function renderCogEnvelopeSvg(env: CogEnvelope): string {
  const w = 360;
  const h = 216;
  const cx = w / 2;
  const cy = h / 2 - 4;
  const scale = Math.min((w - 196) / (env.halfX * 2), (h - 76) / (env.halfZ * 2));
  const px = (x: number) => cx + x * scale;
  const pz = (z: number) => cy + z * scale;

  const rectX = px(-env.halfX);
  const rectY = pz(-env.halfZ);
  const rectW = env.halfX * 2 * scale;
  const rectH = env.halfZ * 2 * scale;
  const tolR = Math.max(8, env.toleranceM * scale);
  const pinX = px(env.shiftX);
  const pinY = pz(env.shiftZ);
  const pinColor = env.withinTolerance ? "#007565" : "#b42318";

  const cornerMarks = env.padeyes
    .map((p) => {
      const x = px(p.x);
      const y = pz(p.z);
      const labelX = p.x < 0 ? x - 7 : x + 7;
      const anchor = p.x < 0 ? "end" : "start";
      const labelY = p.z < 0 ? y - 6 : y + 12;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#162730" />
        <text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${anchor}" font-size="9.5" font-family="ui-monospace, monospace" fill="#162730">${p.id} ${p.loadT.toFixed(0)}t (${p.sharePct.toFixed(1)}%)</text>`;
    })
    .join("");

  return `<svg class="wc-cog-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Plan-view CoG envelope and 4-point lift padeye load distribution">
    <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#f8fafb" />
    <line x1="${cx}" y1="12" x2="${cx}" y2="${h - 20}" stroke="#d8e0e4" stroke-dasharray="3 3" />
    <line x1="14" y1="${cy}" x2="${w - 14}" y2="${cy}" stroke="#d8e0e4" stroke-dasharray="3 3" />
    <rect x="${rectX.toFixed(1)}" y="${rectY.toFixed(1)}" width="${rectW.toFixed(1)}" height="${rectH.toFixed(1)}" fill="rgba(0,117,101,0.06)" stroke="#354954" stroke-width="1.4" />
    <circle cx="${cx}" cy="${cy}" r="${tolR.toFixed(1)}" fill="rgba(0,117,101,0.12)" stroke="#007565" stroke-dasharray="4 3" stroke-width="1.3" />
    <line x1="${cx}" y1="${cy}" x2="${pinX.toFixed(1)}" y2="${pinY.toFixed(1)}" stroke="${pinColor}" stroke-width="1.5" />
    <circle cx="${pinX.toFixed(1)}" cy="${pinY.toFixed(1)}" r="5" fill="${pinColor}" stroke="#fff" stroke-width="1.5" />
    ${cornerMarks}
    <text x="${cx}" y="${h - 6}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="#536570">±${env.toleranceM.toFixed(1)} m tol · Δ=(${env.shiftX >= 0 ? "+" : ""}${env.shiftX.toFixed(2)}, ${env.shiftZ >= 0 ? "+" : ""}${env.shiftZ.toFixed(2)}) m</text>
  </svg>`;
}

export interface WeightPanelRenderState {
  readonly rows: readonly MtoRow[];
  readonly selectedId: string | null;
  readonly summary: WeightControlSummary;
  readonly envelope: CogEnvelope;
  readonly options: WeightControlOptions;
  readonly query: string;
  readonly kind: "all" | MtoKind;
  readonly sortKey: MtoSortKey;
  readonly sortDir: "asc" | "desc";
}

export function renderWeightControlHtml(state: WeightPanelRenderState): string {
  const { rows, selectedId, summary, envelope, options, query, kind, sortKey, sortDir } = state;
  const sortArrow = (k: MtoSortKey) => (sortKey === k ? (sortDir === "asc" ? " ▲" : " ▼") : "");
  const rowsHtml = rows.length
    ? rows
        .map(
          (r) => `<tr data-mto-id="${esc(r.id)}" class="${r.id === selectedId ? "selected" : ""}">
            <td><code>${esc(r.id)}</code></td>
            <td><span class="wc-kind wc-kind-${r.kind}">${r.kind}</span></td>
            <td class="num">${r.quantity}</td>
            <td class="num">${r.lengthM.toFixed(2)}</td>
            <td class="num">${r.diameterOrWidthM.toFixed(3)}</td>
            <td class="num">${(r.wallOrThicknessM * 1000).toFixed(0)}</td>
            <td class="num"><strong>${r.massT.toFixed(2)}</strong></td>
          </tr>`,
        )
        .join("")
    : `<tr><td colspan="7" class="wc-empty">No MTO members match the current filter.</td></tr>`;

  return `<div class="wc-root" data-screen="W-S05">
    <div class="wc-top-grid">
      <section class="wc-card" data-feature="FM-13">
        <div class="wc-card-head">
          <h3>Weight Control Summary</h3>
          <span class="wc-pill ${summary.swlPass ? "ok" : "fail"}">SWL ${summary.swlUtilizationPct.toFixed(1)}%</span>
        </div>
        <div class="wc-kpi-grid">
          <div><span>Dry steel</span><strong>${summary.drySteelT.toFixed(2)} t</strong></div>
          <div><span>Growth (${options.includeGrowth ? options.growthPct : 0}%)</span><strong>+${summary.growthContingencyT.toFixed(2)} t</strong></div>
          <div><span>Rigging &amp; spread</span><strong>+${summary.riggingT.toFixed(1)} t</strong></div>
          <div><span>Rigged hook</span><strong>${summary.totalRiggedT.toFixed(2)} t</strong></div>
          <div><span>Dynamic (×${options.daf.toFixed(2)})</span><strong>${summary.dynamicHookLoadT.toFixed(2)} t</strong></div>
          <div><span>Submerged</span><strong>${summary.submergedWeightT.toFixed(2)} t</strong></div>
        </div>
        <div class="wc-controls-row">
          <label class="wc-check-label">
            <input type="checkbox" id="wc-growth-toggle" ${options.includeGrowth ? "checked" : ""} />
            <span>+${options.growthPct}% growth contingency</span>
          </label>
          <label class="wc-num-label"><span>Rigging (t)</span><input type="number" id="wc-rigging" min="0" max="500" step="1" value="${options.riggingTonnes}" /></label>
          <label class="wc-num-label"><span>DAF</span><input type="number" id="wc-daf" min="1" max="2" step="0.05" value="${options.daf.toFixed(2)}" /></label>
        </div>
      </section>

      <section class="wc-card" data-feature="FM-14">
        <div class="wc-card-head">
          <h3>Plan-View CoG Envelope</h3>
          <span class="wc-pill ${envelope.withinTolerance ? "ok" : "fail"}">${envelope.withinTolerance ? "WITHIN ±0.5 m" : "EXCEEDS ±0.5 m"} · Skew ${envelope.skewFactor.toFixed(2)}×</span>
        </div>
        <div class="wc-cog-wrap">${renderCogEnvelopeSvg(envelope)}</div>
        <div class="wc-cog-sliders">
          <label><span>CoG ΔX (m)</span><input type="range" id="wc-cog-x" min="-1.0" max="1.0" step="0.05" value="${envelope.shiftX.toFixed(2)}" /><code>${envelope.shiftX >= 0 ? "+" : ""}${envelope.shiftX.toFixed(2)}</code></label>
          <label><span>CoG ΔZ (m)</span><input type="range" id="wc-cog-z" min="-1.0" max="1.0" step="0.05" value="${envelope.shiftZ.toFixed(2)}" /><code>${envelope.shiftZ >= 0 ? "+" : ""}${envelope.shiftZ.toFixed(2)}</code></label>
        </div>
      </section>
    </div>

    <section class="wc-card wc-mto-card" data-feature="FM-12">
      <div class="wc-card-head">
        <h3>Interactive Material Take-Off (${rows.length} items)</h3>
        <div class="wc-mto-tools">
          <input type="search" id="wc-mto-search" placeholder="Filter part ID…" value="${esc(query)}" aria-label="Filter MTO parts" />
          <div class="wc-kind-filters" role="group" aria-label="Member type filter">
            ${(["all", "leg", "brace", "mudmat"] as const)
              .map((k) => `<button type="button" data-wc-kind="${k}" aria-pressed="${kind === k}">${k === "all" ? "All" : k}</button>`)
              .join("")}
          </div>
          <button type="button" id="wc-export-csv" class="wc-btn">Export CSV</button>
        </div>
      </div>
      <div class="wc-table-wrap">
        <table class="wc-table">
          <thead>
            <tr>
              <th><button type="button" data-wc-sort="id">Part${sortArrow("id")}</button></th>
              <th><button type="button" data-wc-sort="kind">Type${sortArrow("kind")}</button></th>
              <th class="num">Qty</th>
              <th class="num"><button type="button" data-wc-sort="lengthM">Length (m)${sortArrow("lengthM")}</button></th>
              <th class="num">OD / W (m)</th>
              <th class="num">WT (mm)</th>
              <th class="num"><button type="button" data-wc-sort="massT">Mass (t)${sortArrow("massT")}</button></th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  </div>`;
}
