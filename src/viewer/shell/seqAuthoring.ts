/**
 * Wave 3D (W-S03 · FM-06, FM-07, FM-08) — Pure .seq.json Procedure Authoring Model,
 * Action Templates, Live Zod Validation (via src/core), Step Diff & HTML Renderer.
 * Strictly pure: no DOM globals, no clock, no randomness.
 */

import { compile } from "../../core/compile";
import { parseProcedure, type Procedure, type Step } from "../../core/schema";

export interface StepTemplate {
  readonly id: string;
  readonly label: string;
  readonly badge: string;
  readonly build: (stepId: string) => Step;
}

export const STEP_TEMPLATES: readonly StepTemplate[] = [
  {
    id: "lift-off",
    label: "+ Lift-off & load check",
    badge: "hoist",
    build: (stepId) => ({
      id: stepId,
      title: "Lift off barge, hold 5 m clear for load check",
      action: "hoist",
      actor: "hlv",
      by: 5,
      hold: 10,
      duration: 15,
      narration: "Hold 5 m clear of deck grillage while hook load and levelness are verified.",
    }),
  },
  {
    id: "slew-overboard",
    label: "+ Slew overboard",
    badge: "slew",
    build: (stepId) => ({
      id: stepId,
      title: "Slew 90° to installation side",
      action: "slew",
      actor: "hlv",
      to: 180,
      duration: 20,
    }),
  },
  {
    id: "splash-zone",
    label: "+ Splash-zone lowering",
    badge: "lower",
    build: (stepId) => ({
      id: stepId,
      title: "Lower through splash zone within speed limit",
      action: "lower",
      actor: "hlv",
      toElevation: -10,
      duration: 30,
      narration: "Lower steadily through splash zone while monitoring dynamic amplification.",
    }),
  },
  {
    id: "seabed-setdown",
    label: "+ Seabed set-down",
    badge: "set-down",
    build: (stepId) => ({
      id: stepId,
      title: "Set down on mudmats within 0.5 m target box",
      action: "set-down",
      actor: "hlv",
      load: "jacket",
      tolerance: 0.5,
      duration: 20,
    }),
  },
  {
    id: "barge-clear",
    label: "+ Barge sail clear",
    badge: "sail",
    build: (stepId) => ({
      id: stepId,
      title: "Cargo barge cast off and stand clear",
      action: "sail",
      actor: "barge",
      to: { x: -60, z: -160 },
      duration: 30,
    }),
  },
];

export interface SeqValidationResult {
  readonly ok: boolean;
  readonly procedure?: Procedure;
  readonly issues: readonly { path: string; message: string }[];
  readonly totalDurationMin: number;
  readonly stepCount: number;
  readonly findingsCount: number;
}

export interface SeqDiffSummary {
  readonly changed: boolean;
  readonly stepDelta: number;
  readonly durationDeltaMin: number;
  readonly modifiedCount: number;
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Generate next collision-free lower-case step id (e.g. s11). */
export function nextStepId(steps: readonly Step[]): string {
  const existing = new Set(steps.map((s) => s.id));
  let n = steps.length + 1;
  while (existing.has(`s${n}`)) n += 1;
  return `s${n}`;
}

export function insertStepTemplate(
  procedure: Procedure,
  templateId: string,
  afterIndex?: number,
): Procedure {
  const tpl = STEP_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return procedure;
  const newStep = tpl.build(nextStepId(procedure.steps));
  const steps = [...procedure.steps];
  const insertAt =
    afterIndex !== undefined && afterIndex >= 0 && afterIndex < steps.length
      ? afterIndex + 1
      : steps.length;
  steps.splice(insertAt, 0, newStep);
  return { ...procedure, steps };
}

export function moveStep(procedure: Procedure, index: number, delta: -1 | 1): Procedure {
  const target = index + delta;
  if (index < 0 || target < 0 || index >= procedure.steps.length || target >= procedure.steps.length) {
    return procedure;
  }
  const steps = [...procedure.steps];
  const item = steps[index];
  steps.splice(index, 1);
  if (item === undefined) {
    return { ...procedure, steps: [...procedure.steps] };
  }
  steps.splice(target, 0, item);
  return { ...procedure, steps };
}

export function removeStep(procedure: Procedure, index: number): Procedure {
  if (procedure.steps.length <= 1 || index < 0 || index >= procedure.steps.length) return procedure;
  const steps = procedure.steps.filter((_, i) => i !== index);
  return { ...procedure, steps };
}

export function updateStepField(
  procedure: Procedure,
  index: number,
  field: "title" | "duration" | "param",
  rawValue: string,
): Procedure {
  const current = procedure.steps[index];
  if (!current) return procedure;
  const next: Record<string, unknown> = { ...current };
  if (field === "title") {
    next.title = rawValue;
  } else if (field === "duration") {
    next.duration = Number(rawValue);
  } else if (field === "param") {
    const num = Number(rawValue);
    if (current.action === "hoist") next.by = num;
    else if (current.action === "slew") next.to = num;
    else if (current.action === "lower") next.toElevation = num;
    else if (current.action === "set-down") next.tolerance = num;
  }
  const steps = procedure.steps.map((s, i) => (i === index ? (next as Step) : s));
  return { ...procedure, steps };
}

export function stepParamMeta(step: Step): { label: string; value: string; editable: boolean } {
  switch (step.action) {
    case "hoist":
      return { label: "Hoist by (m)", value: String(step.by), editable: true };
    case "slew":
      return { label: "Slew to (°)", value: String(step.to), editable: true };
    case "lower":
      return { label: "To elev (m)", value: String(step.toElevation), editable: true };
    case "set-down":
      return { label: "Tol (m)", value: String(step.tolerance), editable: true };
    case "sail":
      return { label: "To (x,z)", value: `${step.to.x}, ${step.to.z}`, editable: false };
    case "attach":
      return { label: "Load", value: `${step.load}/${step.rigging}`, editable: false };
    case "release":
      return { label: "Rigging", value: step.rigging, editable: false };
  }
}

/** Validate raw JSON text or object using pure src/core parseProcedure() + compile(). Never throws. */
export function validateSeqDraft(rawOrObj: string | unknown): SeqValidationResult {
  let parsedObj: unknown = rawOrObj;
  if (typeof rawOrObj === "string") {
    try {
      parsedObj = JSON.parse(rawOrObj);
    } catch (err) {
      return {
        ok: false,
        issues: [{ path: "json", message: err instanceof Error ? err.message : "Invalid JSON syntax" }],
        totalDurationMin: 0,
        stepCount: 0,
        findingsCount: 0,
      };
    }
  }
  const res = parseProcedure(parsedObj);
  if (!res.ok) {
    return {
      ok: false,
      issues: res.issues,
      totalDurationMin: 0,
      stepCount: 0,
      findingsCount: 0,
    };
  }
  const compiled = compile(res.procedure);
  const totalDurationMin = res.procedure.steps.reduce((sum, s) => sum + s.duration, 0);
  return {
    ok: true,
    procedure: res.procedure,
    issues: [],
    totalDurationMin,
    stepCount: res.procedure.steps.length,
    findingsCount: compiled.findings.length,
  };
}

export function diffProcedureSteps(baseline: Procedure, current: Procedure): SeqDiffSummary {
  const baseDur = baseline.steps.reduce((s, st) => s + st.duration, 0);
  const currDur = current.steps.reduce((s, st) => s + st.duration, 0);
  const baseMap = new Map(baseline.steps.map((s) => [s.id, JSON.stringify(s)]));
  let modifiedCount = 0;
  for (const st of current.steps) {
    const prev = baseMap.get(st.id);
    if (prev !== undefined && prev !== JSON.stringify(st)) modifiedCount += 1;
  }
  const stepDelta = current.steps.length - baseline.steps.length;
  const durationDeltaMin = currDur - baseDur;
  return {
    changed: stepDelta !== 0 || durationDeltaMin !== 0 || modifiedCount > 0,
    stepDelta,
    durationDeltaMin,
    modifiedCount,
  };
}

export interface SeqAuthoringRenderState {
  readonly procedure: Procedure;
  readonly rawJson: string;
  readonly validation: SeqValidationResult;
  readonly diff: SeqDiffSummary;
  readonly selectedIndex: number;
}

export function renderSeqAuthoringHtml(state: SeqAuthoringRenderState): string {
  const { procedure, rawJson, validation, diff, selectedIndex } = state;
  const rowsHtml = procedure.steps
    .map((step, idx) => {
      const param = stepParamMeta(step);
      return `<tr data-step-idx="${idx}" class="${idx === selectedIndex ? "selected" : ""}">
        <td class="sa-id"><code>${esc(step.id)}</code></td>
        <td><span class="sa-act">${esc(step.action)}</span></td>
        <td><input type="text" class="sa-title-in" data-field="title" data-idx="${idx}" value="${esc(step.title)}" aria-label="Step ${esc(step.id)} title" /></td>
        <td class="num"><input type="number" class="sa-num-in" data-field="duration" data-idx="${idx}" min="1" step="1" value="${step.duration}" aria-label="Step ${esc(step.id)} duration" /></td>
        <td>${
          param.editable
            ? `<input type="number" class="sa-num-in" data-field="param" data-idx="${idx}" step="any" value="${esc(param.value)}" title="${esc(param.label)}" aria-label="${esc(param.label)}" />`
            : `<span class="sa-readonly">${esc(param.value)}</span>`
        }</td>
        <td class="sa-row-ops">
          <button type="button" data-op="up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""} aria-label="Move step up">↑</button>
          <button type="button" data-op="down" data-idx="${idx}" ${idx === procedure.steps.length - 1 ? "disabled" : ""} aria-label="Move step down">↓</button>
          <button type="button" data-op="del" data-idx="${idx}" ${procedure.steps.length <= 1 ? "disabled" : ""} aria-label="Delete step">✕</button>
        </td>
      </tr>`;
    })
    .join("");

  const issuesHtml = validation.ok
    ? `<div class="sa-diag ok">✓ Valid Procedure v0.1 · ${validation.stepCount} steps · ${validation.totalDurationMin} min total · ${validation.findingsCount} screening findings</div>`
    : `<div class="sa-diag err" role="alert"><strong>${validation.issues.length} Zod schema issue(s):</strong><ul>${validation.issues
        .slice(0, 6)
        .map((i) => `<li><code>${esc(i.path || "root")}</code>: ${esc(i.message)}</li>`)
        .join("")}</ul></div>`;

  const diffBadge = diff.changed
    ? `<span class="sa-pill warn">Δ ${diff.stepDelta >= 0 ? "+" : ""}${diff.stepDelta} steps · ${diff.durationDeltaMin >= 0 ? "+" : ""}${diff.durationDeltaMin} min</span>`
    : `<span class="sa-pill ok">Clean</span>`;

  return `<div class="sa-shell" data-screen="W-S03">
    <div class="sa-header">
      <div>
        <h2>Local .seq.json Procedure Authoring</h2>
        <span class="sa-sub">${esc(procedure.id)} · FICTIONAL SAMPLE · ${validation.totalDurationMin || procedure.steps.reduce((s, x) => s + x.duration, 0)} min</span>
      </div>
      <div class="sa-head-actions">
        ${diffBadge}
        <button type="button" id="sa-download" class="sa-btn">Download .seq.json</button>
        <button type="button" id="sa-apply" class="sa-btn primary" ${validation.ok ? "" : "disabled"}>Apply to Timeline</button>
        <button type="button" id="sa-close" class="sa-btn" aria-label="Close Authoring Editor">✕</button>
      </div>
    </div>

    <div class="sa-templates" data-feature="FM-08">
      <span class="sa-tpl-label">Action templates:</span>
      ${STEP_TEMPLATES.map((t) => `<button type="button" class="sa-tpl-btn" data-tpl="${t.id}">${esc(t.label)}</button>`).join("")}
    </div>

    <div class="sa-split">
      <section class="sa-pane" data-feature="FM-06">
        <div class="sa-table-wrap">
          <table class="sa-table">
            <thead>
              <tr><th>ID</th><th>Action</th><th>Step Title</th><th class="num">Min</th><th>Param</th><th>Order</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </section>

      <section class="sa-pane sa-json-pane" data-feature="FM-07">
        <div class="sa-json-head">
          <strong>Raw .seq.json + Live Zod Diagnostics</strong>
          <button type="button" id="sa-format-json" class="sa-btn-sm">Sync from Table</button>
        </div>
        ${issuesHtml}
        <textarea id="sa-json-editor" class="sa-json-area" spellcheck="false" aria-label="Raw procedure JSON editor">${esc(rawJson)}</textarea>
      </section>
    </div>
  </div>`;
}
