/**
 * Wave 3D (W-S03 · FM-06, FM-07, FM-08) — Interactive Local .seq.json Procedure Authoring Drawer.
 */

import type { Procedure } from "../../core/schema";
import {
  diffProcedureSteps,
  insertStepTemplate,
  moveStep,
  removeStep,
  renderSeqAuthoringHtml,
  updateStepField,
  validateSeqDraft,
} from "./seqAuthoring";
import "./seqAuthoring.css";

export interface SeqAuthoringOptions {
  readonly getBaseline: () => Procedure;
  readonly onApply?: (procedure: Procedure) => void;
  readonly onDownload?: (filename: string, content: string) => void;
}

export interface SeqAuthoringHandle {
  readonly open: () => void;
  readonly close: () => void;
  readonly isOpen: () => boolean;
  readonly destroy: () => void;
}

export function mountSeqAuthoringDrawer(options: SeqAuthoringOptions): SeqAuthoringHandle {
  const backdrop = document.createElement("div");
  backdrop.id = "seq-authoring-drawer";
  backdrop.className = "sa-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", "Local .seq.json Procedure Authoring Editor");
  document.body.append(backdrop);

  let baseline: Procedure = options.getBaseline();
  let draft: Procedure = baseline;
  let rawJson = JSON.stringify(draft, null, 2);
  let selectedIndex = 0;

  function render() {
    const validation = validateSeqDraft(rawJson);
    const activeProc = validation.ok && validation.procedure ? validation.procedure : draft;
    const diff = diffProcedureSteps(baseline, activeProc);
    backdrop.innerHTML = renderSeqAuthoringHtml({
      procedure: activeProc,
      rawJson,
      validation,
      diff,
      selectedIndex: Math.min(selectedIndex, Math.max(0, activeProc.steps.length - 1)),
    });
    wireEvents();
  }

  function syncDraft(next: Procedure) {
    draft = next;
    rawJson = JSON.stringify(next, null, 2);
    render();
  }

  function wireEvents() {
    backdrop.querySelector<HTMLButtonElement>("#sa-close")?.addEventListener("click", close);

    backdrop.querySelector<HTMLButtonElement>("#sa-download")?.addEventListener("click", () => {
      const filename = `${draft.id || "procedure"}.seq.json`;
      if (options.onDownload) {
        options.onDownload(filename, rawJson);
      } else {
        const url = URL.createObjectURL(new Blob([rawJson], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }
    });

    backdrop.querySelector<HTMLButtonElement>("#sa-apply")?.addEventListener("click", () => {
      const check = validateSeqDraft(rawJson);
      if (!check.ok || !check.procedure) return;
      draft = check.procedure;
      baseline = check.procedure;
      options.onApply?.(check.procedure);
      close();
    });

    backdrop.querySelector<HTMLButtonElement>("#sa-format-json")?.addEventListener("click", () => {
      rawJson = JSON.stringify(draft, null, 2);
      render();
    });

    for (const btn of backdrop.querySelectorAll<HTMLButtonElement>("[data-tpl]")) {
      btn.onclick = () => {
        const tplId = btn.dataset.tpl;
        if (!tplId) return;
        const next = insertStepTemplate(draft, tplId, selectedIndex);
        selectedIndex = Math.min(selectedIndex + 1, next.steps.length - 1);
        syncDraft(next);
      };
    }

    for (const tr of backdrop.querySelectorAll<HTMLTableRowElement>("tr[data-step-idx]")) {
      tr.onclick = () => {
        selectedIndex = Number(tr.dataset.stepIdx) || 0;
        for (const row of backdrop.querySelectorAll<HTMLTableRowElement>("tr[data-step-idx]")) {
          row.classList.toggle("selected", row === tr);
        }
      };
    }

    for (const inp of backdrop.querySelectorAll<HTMLInputElement>("[data-field]")) {
      inp.onchange = () => {
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field as "title" | "duration" | "param";
        syncDraft(updateStepField(draft, idx, field, inp.value));
      };
    }

    for (const btn of backdrop.querySelectorAll<HTMLButtonElement>("[data-op]")) {
      btn.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.idx);
        const op = btn.dataset.op;
        if (op === "up") {
          selectedIndex = Math.max(0, idx - 1);
          syncDraft(moveStep(draft, idx, -1));
        } else if (op === "down") {
          selectedIndex = Math.min(draft.steps.length - 1, idx + 1);
          syncDraft(moveStep(draft, idx, 1));
        } else if (op === "del") {
          selectedIndex = Math.max(0, idx - 1);
          syncDraft(removeStep(draft, idx));
        }
      };
    }

    const area = backdrop.querySelector<HTMLTextAreaElement>("#sa-json-editor");
    if (area) {
      area.oninput = () => {
        rawJson = area.value;
        const check = validateSeqDraft(rawJson);
        if (check.ok && check.procedure) draft = check.procedure;
        const diagEl = backdrop.querySelector(".sa-diag");
        const applyBtn = backdrop.querySelector<HTMLButtonElement>("#sa-apply");
        if (applyBtn) applyBtn.disabled = !check.ok;
        if (diagEl) {
          diagEl.className = `sa-diag ${check.ok ? "ok" : "err"}`;
          diagEl.innerHTML = check.ok
            ? `✓ Valid Procedure v0.1 · ${check.stepCount} steps · ${check.totalDurationMin} min total · ${check.findingsCount} screening findings`
            : `<strong>${check.issues.length} Zod schema issue(s):</strong><ul>${check.issues
                .slice(0, 6)
                .map((i) => `<li><code>${i.path || "root"}</code>: ${i.message}</li>`)
                .join("")}</ul>`;
        }
      };
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape" && !backdrop.hidden) close();
  }

  function open() {
    baseline = options.getBaseline();
    draft = baseline;
    rawJson = JSON.stringify(draft, null, 2);
    selectedIndex = 0;
    backdrop.hidden = false;
    render();
  }

  function close() {
    backdrop.hidden = true;
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener("keydown", onKeyDown);

  return {
    open,
    close,
    isOpen: () => !backdrop.hidden,
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      backdrop.remove();
    },
  };
}
