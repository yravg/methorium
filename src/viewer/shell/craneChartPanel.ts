/**
 * Wave 3E (W-S08 · FM-21, FM-22, FM-23) — Interactive Crane Chart & DNV Skew-Load Controller.
 */

import type { Cad } from "../../../packages/cad-core";
import type { Sim } from "../../../services/solvers";
import { renderCraneChartPanelHtml } from "./craneChart";
import "./craneChart.css";

export interface CraneChartMountOptions {
  readonly cad: Cad;
  readonly sim: Sim;
  readonly onJumpStep?: (stepId: string) => void;
}

export interface CraneChartHandle {
  readonly update: (cad: Cad, sim: Sim) => void;
  readonly destroy: () => void;
}

export function mountCraneChartPanel(
  host: HTMLElement,
  initial: CraneChartMountOptions,
): CraneChartHandle {
  let cad = initial.cad;
  let sim = initial.sim;
  let radiusM = 40;
  let skewFactor = 1.25;
  const shackleWllT = 500;

  function render() {
    host.innerHTML = renderCraneChartPanelHtml({
      cad,
      sim,
      radiusM,
      skewFactor,
      shackleWllT,
    });
    wireEvents();
  }

  function wireEvents() {
    const slider = host.querySelector<HTMLInputElement>("#cc-radius");
    if (slider) {
      slider.oninput = () => {
        const val = Number(slider.value);
        if (Number.isFinite(val)) {
          radiusM = val;
          render();
        }
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-skew]")) {
      btn.onclick = () => {
        const val = Number(btn.dataset.skew);
        if (Number.isFinite(val) && val >= 1) {
          skewFactor = val;
          render();
        }
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-jump-step]")) {
      btn.onclick = () => {
        const stepId = btn.dataset.jumpStep;
        if (stepId) initial.onJumpStep?.(stepId);
      };
    }
  }

  render();

  return {
    update(nextCad, nextSim) {
      cad = nextCad;
      sim = nextSim;
      render();
    },
    destroy() {
      host.innerHTML = "";
    },
  };
}
