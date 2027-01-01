/**
 * Wave 3C (W-S04 · FM-10, FM-11) — Pure Presentation & State Helpers for Try it & Build it
 * Zero DOM globals, zero clock/randomness, zero sidecar logic.
 */

export interface StabilityChecks {
  readonly tiltPass: boolean;
  readonly slipPass: boolean;
  readonly oscillationPass: boolean;
}

export interface StabilityMetrics {
  readonly modelName: string;
  readonly stable: boolean;
  readonly peakTiltDeg: number;
  readonly lateralSlipM: number;
  readonly residualOscillationDeg: number;
  readonly settleTimeS: number;
  readonly lateralForceKn: number;
  readonly checks: StabilityChecks;
}

export type StabilityViewState =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly modelName: string; readonly lateralForceKn: number }
  | { readonly kind: "pass"; readonly metrics: StabilityMetrics }
  | { readonly kind: "fail"; readonly metrics: StabilityMetrics }
  | { readonly kind: "error"; readonly message: string; readonly httpStatus?: number }
  | { readonly kind: "offline"; readonly message: string };

export interface ExportResultInfo {
  readonly modelName: string;
  readonly stepName: string;
  readonly fictional: boolean;
  readonly provenance: string;
  readonly solverStepRel: string;
  readonly seqRel: string;
  readonly cadAutoloadUrl: string;
  readonly procedureUrl: string;
}

export type ExportViewState =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly modelName: string }
  | { readonly kind: "success"; readonly result: ExportResultInfo }
  | { readonly kind: "error"; readonly message: string; readonly httpStatus?: number }
  | { readonly kind: "offline"; readonly message: string };

function esc(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function parseMujocoResponse(
  httpStatus: number,
  body: Record<string, unknown>,
  fallbackModel: string,
  fallbackForceKn: number,
): StabilityViewState {
  if (httpStatus < 200 || httpStatus >= 300 || body.ok !== true) {
    const detail =
      typeof body.error === "string"
        ? body.error
        : typeof body.detail === "string"
          ? body.detail
          : `MuJoCo sidecar returned HTTP ${httpStatus}.`;
    return { kind: "error", message: detail, httpStatus };
  }

  const peakTiltDeg = Number(body.peak_tilt_deg ?? 0);
  const lateralSlipM = Number(body.lateral_slip_m ?? 0);
  const residualOscillationDeg = Number(body.residual_oscillation_deg ?? 0);
  const settleTimeS = Number(body.settle_time_s ?? 0);
  const lateralForceKn = Number(body.lateral_force_kn ?? fallbackForceKn);
  const rawChecks = (body.checks ?? {}) as Record<string, unknown>;
  const checks: StabilityChecks = {
    tiltPass: typeof rawChecks.tilt_pass === "boolean" ? rawChecks.tilt_pass : peakTiltDeg < 10.0,
    slipPass: typeof rawChecks.slip_pass === "boolean" ? rawChecks.slip_pass : lateralSlipM < 0.5,
    oscillationPass:
      typeof rawChecks.oscillation_pass === "boolean"
        ? rawChecks.oscillation_pass
        : residualOscillationDeg < 1.5,
  };
  const stable =
    typeof body.stable === "boolean"
      ? body.stable
      : checks.tiltPass && checks.slipPass && checks.oscillationPass;

  const metrics: StabilityMetrics = {
    modelName: typeof body.model_name === "string" ? body.model_name : fallbackModel,
    stable,
    peakTiltDeg,
    lateralSlipM,
    residualOscillationDeg,
    settleTimeS,
    lateralForceKn,
    checks,
  };
  return { kind: stable ? "pass" : "fail", metrics };
}

export function formatStabilityKpi(state: StabilityViewState): {
  readonly text: string;
  readonly tone: "neutral" | "ok" | "fail" | "warn";
} {
  switch (state.kind) {
    case "idle":
      return { text: "Not tested", tone: "neutral" };
    case "running":
      return { text: "Testing…", tone: "warn" };
    case "pass":
      return { text: `PASS · ${state.metrics.peakTiltDeg.toFixed(1)}°`, tone: "ok" };
    case "fail":
      return { text: `FAIL · ${state.metrics.peakTiltDeg.toFixed(1)}°`, tone: "fail" };
    case "error":
      return { text: "Unavailable", tone: "warn" };
    case "offline":
      return { text: "Offline (:8010)", tone: "warn" };
  }
}

export function renderStabilityPanelHtml(state: StabilityViewState): string {
  if (state.kind === "idle") {
    return `<div class="stb-empty">Run drop + lateral push simulation to measure settling time, peak tilt, and residual oscillation.</div>`;
  }
  if (state.kind === "running") {
    return `<div class="stb-status-box warn" role="status">Running MuJoCo drop + ${state.lateralForceKn.toFixed(0)} kN lateral push on <code>${esc(state.modelName)}</code>…</div>`;
  }
  if (state.kind === "offline" || state.kind === "error") {
    const label = state.kind === "offline" ? "SIDECAR OFFLINE" : "TEST UNAVAILABLE";
    return `<div class="stb-result-card err" role="alert">
      <div class="stb-head">
        <span class="stb-badge fail">${label}</span>
        <button type="button" id="st-mujoco-rerun" class="stb-rerun">Retry</button>
      </div>
      <p class="stb-msg">${esc(state.message)}</p>
      <p class="stb-hint">Start isolated sidecar: <code>uvicorn services/studio-engine/main.py --port 8010</code></p>
    </div>`;
  }

  const m = state.metrics;
  const badgeClass = state.kind === "pass" ? "ok" : "fail";
  const badgeText = state.kind === "pass" ? "PASS · STABLE" : "FAIL · UNSTABLE";
  const pill = (ok: boolean, label: string) =>
    `<span class="stb-check ${ok ? "ok" : "fail"}">${ok ? "✓" : "✕"} ${label}</span>`;

  return `<div class="stb-result-card ${badgeClass}" data-feature="FM-10">
    <div class="stb-head">
      <div>
        <span class="stb-badge ${badgeClass}">${badgeText}</span>
        <span class="stb-model-tag">${esc(m.modelName)} · ${m.lateralForceKn.toFixed(0)} kN push</span>
      </div>
      <button type="button" id="st-mujoco-rerun" class="stb-rerun">Rerun</button>
    </div>
    <div class="stb-grid">
      <div><span>Settling time</span><strong>${m.settleTimeS.toFixed(2)} s</strong></div>
      <div><span>Max tilt</span><strong>${m.peakTiltDeg.toFixed(2)}°</strong></div>
      <div><span>Residual osc.</span><strong>${m.residualOscillationDeg.toFixed(2)}°</strong></div>
      <div><span>Lateral slip</span><strong>${m.lateralSlipM.toFixed(3)} m</strong></div>
    </div>
    <div class="stb-checks">
      ${pill(m.checks.tiltPass, "Tilt < 10°")}
      ${pill(m.checks.oscillationPass, "Osc. < 1.5°")}
      ${pill(m.checks.slipPass, "Slip < 0.5 m")}
    </div>
  </div>`;
}

export function parseExportResponse(
  httpStatus: number,
  body: Record<string, unknown>,
  fallbackModel: string,
): ExportViewState {
  if (httpStatus < 200 || httpStatus >= 300) {
    const detail =
      typeof body.detail === "string"
        ? body.detail
        : typeof body.error === "string"
          ? body.error
          : `Export failed with HTTP ${httpStatus}.`;
    return { kind: "error", message: detail, httpStatus };
  }
  const modelName = typeof body.model_name === "string" ? body.model_name : fallbackModel;
  const stepName = typeof body.step_name === "string" ? body.step_name : `${modelName}.step`;
  return {
    kind: "success",
    result: {
      modelName,
      stepName,
      fictional: body.fictional !== false,
      provenance: typeof body.provenance === "string" ? body.provenance : "FICTIONAL SAMPLE",
      solverStepRel:
        typeof body.solver_step_rel === "string"
          ? body.solver_step_rel
          : `services/solvers/input/${stepName}`,
      seqRel:
        typeof body.seq_rel === "string"
          ? body.seq_rel
          : `samples/generated/${modelName}.seq.json`,
      cadAutoloadUrl:
        typeof body.cad_autoload_url === "string"
          ? body.cad_autoload_url
          : `/?mode=cad&step=${stepName}`,
      procedureUrl:
        typeof body.procedure_url === "string"
          ? body.procedure_url
          : `/?mode=procedure&seq=generated/${modelName}.seq.json`,
    },
  };
}

export function renderExportCardHtml(state: ExportViewState): string {
  if (state.kind === "idle") {
    return `<div class="stb-empty">Export copies compiled <code>.step</code> to <code>services/solvers/input/</code> and writes a fictional <code>.seq.json</code>.</div>`;
  }
  if (state.kind === "running") {
    return `<div class="stb-status-box warn" role="status">Exporting <code>${esc(state.modelName)}</code> via <code>POST :8010/export-workflow</code>…</div>`;
  }
  if (state.kind === "offline" || state.kind === "error") {
    const label = state.kind === "offline" ? "SIDECAR OFFLINE" : "EXPORT FAILED";
    return `<div class="stb-result-card err" role="alert">
      <div class="stb-head">
        <span class="stb-badge fail">${label}</span>
      </div>
      <p class="stb-msg">${esc(state.message)}</p>
      <p class="stb-hint">No files were fabricated. Compile in Design it with local sidecar :8010 running, then export again.</p>
    </div>`;
  }

  const r = state.result;
  return `<div class="stb-result-card ok" data-feature="FM-11">
    <div class="stb-head">
      <div class="stb-badges-row">
        <span class="stb-badge ok">EXPORTED</span>
        <span class="stb-badge prov">${esc(r.provenance)}</span>
      </div>
    </div>
    <dl class="stb-files">
      <dt>Solver STEP</dt><dd><code>${esc(r.solverStepRel)}</code></dd>
      <dt>Sequence</dt><dd><code>${esc(r.seqRel)}</code></dd>
    </dl>
    <div class="stb-actions">
      <a class="stb-link-btn primary" href="${esc(r.cadAutoloadUrl)}" data-st-open-cad="${esc(r.stepName)}">Open in CAD (?mode=cad)</a>
      <a class="stb-link-btn" href="${esc(r.procedureUrl)}" data-st-open-proc="1">Procedure Animation →</a>
    </div>
  </div>`;
}
