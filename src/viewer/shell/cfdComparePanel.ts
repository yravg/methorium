/**
 * Wave 3F (W-S09 · FM-24, FM-25, FM-26) — Interactive Transient CFD Compare & Probe Controller.
 */

import {
  addCellProbe,
  buildMeshConvergence,
  DEFAULT_CELL_PROBES,
  evaluateCellProbes,
  formatProbesCsv,
  PRESET_EXTRA_PROBES,
  removeCellProbe,
  renderCfdCompareHtml,
  type CellProbe,
  type CfdCaseKind,
} from "./cfdCompare";
import "./cfdCompare.css";

export interface CfdCompareMountOptions {
  readonly onExportCsv?: (filename: string, content: string) => void;
}

export interface CfdCompareHandle {
  readonly destroy: () => void;
}

export function mountCfdComparePanel(
  host: HTMLElement,
  options: CfdCompareMountOptions = {},
): CfdCompareHandle {
  let caseKind: CfdCaseKind = "wave_slam";
  let summary = buildMeshConvergence(caseKind);
  let timeS = summary.peakTimeS;
  let overlayMeshes = true;
  let probes: CellProbe[] = [...DEFAULT_CELL_PROBES];

  function render() {
    host.innerHTML = renderCfdCompareHtml({
      summary,
      timeS,
      overlayMeshes,
      probes,
    });
    wireEvents();
  }

  function wireEvents() {
    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-cfd-case]")) {
      btn.onclick = () => {
        const next = btn.dataset.cfdCase as CfdCaseKind | undefined;
        if (!next || next === caseKind) return;
        caseKind = next;
        summary = buildMeshConvergence(caseKind);
        timeS = summary.peakTimeS;
        render();
      };
    }

    const slider = host.querySelector<HTMLInputElement>("#cfd-time");
    if (slider) {
      slider.oninput = () => {
        const v = Number(slider.value);
        if (Number.isFinite(v)) {
          timeS = v;
          render();
        }
      };
    }

    const contactBtn = host.querySelector<HTMLButtonElement>("#cfd-jump-contact");
    if (contactBtn) {
      contactBtn.onclick = () => {
        timeS = summary.firstContactS;
        render();
      };
    }

    const peakBtn = host.querySelector<HTMLButtonElement>("#cfd-jump-peak");
    if (peakBtn) {
      peakBtn.onclick = () => {
        timeS = summary.peakTimeS;
        render();
      };
    }

    const meshBtn = host.querySelector<HTMLButtonElement>("#cfd-toggle-mesh");
    if (meshBtn) {
      meshBtn.onclick = () => {
        overlayMeshes = !overlayMeshes;
        render();
      };
    }

    const addBtn = host.querySelector<HTMLButtonElement>("#cfd-add-probe");
    if (addBtn) {
      addBtn.onclick = () => {
        const candidate = PRESET_EXTRA_PROBES.find((p) => !probes.some((x) => x.id === p.id));
        if (candidate) {
          probes = addCellProbe(probes, candidate);
          render();
        }
      };
    }

    const csvBtn = host.querySelector<HTMLButtonElement>("#cfd-export-csv");
    if (csvBtn) {
      csvBtn.onclick = () => {
        const readings = evaluateCellProbes(probes, summary, timeS);
        options.onExportCsv?.(`cfd-probes-${caseKind}.csv`, formatProbesCsv(readings));
      };
    }

    for (const del of host.querySelectorAll<HTMLButtonElement>("[data-del-probe]")) {
      del.onclick = () => {
        const id = del.dataset.delProbe;
        if (!id) return;
        probes = removeCellProbe(probes, id);
        render();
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
