/**
 * Wave 3F (W-S10 · FM-27, FM-28, FM-29) — Interactive Joint FEA Nodal & Weld-Toe Studio Controller.
 */

import {
  formatWeldPathCsv,
  JOINT_LOAD_CASES,
  renderJointStudioHtml,
  type JointLoadCaseId,
} from "./jointFeaStudio";
import "./jointFeaStudio.css";

export interface JointStudioMountOptions {
  readonly onExportCsv?: (filename: string, content: string) => void;
}

export interface JointStudioHandle {
  readonly destroy: () => void;
}

export function mountJointFeaStudioPanel(
  host: HTMLElement,
  options: JointStudioMountOptions = {},
): JointStudioHandle {
  let loadCaseId: JointLoadCaseId = "axial_1mn";
  let yieldClampMPa = 355;
  let dispScale = 15;

  function render() {
    host.innerHTML = renderJointStudioHtml({
      loadCaseId,
      yieldClampMPa,
      dispScale,
    });
    wireEvents();
  }

  function wireEvents() {
    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-jf-case]")) {
      btn.onclick = () => {
        const next = btn.dataset.jfCase as JointLoadCaseId | undefined;
        if (!next || next === loadCaseId) return;
        loadCaseId = next;
        render();
      };
    }

    const clampSlider = host.querySelector<HTMLInputElement>("#jf-yield-clamp");
    if (clampSlider) {
      clampSlider.oninput = () => {
        const v = Number(clampSlider.value);
        if (Number.isFinite(v)) {
          yieldClampMPa = v;
          render();
        }
      };
    }

    const dispSlider = host.querySelector<HTMLInputElement>("#jf-disp-scale");
    if (dispSlider) {
      dispSlider.oninput = () => {
        const v = Number(dispSlider.value);
        if (Number.isFinite(v)) {
          dispScale = v;
          render();
        }
      };
    }

    const exportBtn = host.querySelector<HTMLButtonElement>("#jf-export-path");
    if (exportBtn) {
      exportBtn.onclick = () => {
        const lc = JOINT_LOAD_CASES[loadCaseId];
        options.onExportCsv?.(`joint-weld-path-${loadCaseId}.csv`, formatWeldPathCsv(lc));
      };
    }
  }

  render();

  return {
    destroy() {
      host.innerHTML = "";
    },
  };
}
