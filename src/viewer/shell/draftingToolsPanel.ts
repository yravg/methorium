/**
 * Wave 3E (W-S06 · FM-15, FM-16, FM-17) — Interactive 2D Drafting OSNAP & 12-Layer ACI Controller.
 */

import type { Cad } from "../../../packages/cad-core";
import {
  buildAciLayers,
  buildDefaultJacketDimensions,
  createLinearDimension,
  extractSnapTargets,
  findNearestSnap,
  formatDimensionsDxf,
  renderDraftingToolsHtml,
  toggleLayerLock,
  toggleLayerVisibility,
  type AciLayer,
  type LinearDimension,
  type OsnapMode,
} from "./draftingTools";
import "./draftingTools.css";

export interface DraftingToolsMountOptions {
  readonly cad: Cad;
  readonly onExportDimsDxf?: (filename: string, content: string) => void;
}

export interface DraftingToolsHandle {
  readonly update: (cad: Cad) => void;
  readonly destroy: () => void;
}

export function mountDraftingToolsPanel(
  host: HTMLElement,
  initial: DraftingToolsMountOptions,
): DraftingToolsHandle {
  let cad = initial.cad;
  let activeModes: OsnapMode[] = ["END", "MID", "CEN"];
  let orthoEnabled = true;
  let dimensions: LinearDimension[] = buildDefaultJacketDimensions(cad);
  let layers: AciLayer[] = buildAciLayers(cad, dimensions.length);

  function render() {
    const targets = extractSnapTargets(cad);
    const probePoint = { x: cad.recipe.baseBay[0] / 2, z: cad.recipe.baseBay[1] / 2 };
    const snapProbe = findNearestSnap(probePoint, targets, activeModes, 2.0);
    host.innerHTML = renderDraftingToolsHtml({
      activeModes,
      orthoEnabled,
      snapProbe,
      dimensions,
      layers,
      targetCount: targets.length,
    });
    wireEvents();
  }

  function wireEvents() {
    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-osnap]")) {
      btn.onclick = () => {
        const mode = btn.dataset.osnap as OsnapMode | undefined;
        if (!mode) return;
        if (activeModes.includes(mode)) activeModes = activeModes.filter((m) => m !== mode);
        else activeModes = [...activeModes, mode];
        render();
      };
    }

    const orthoBtn = host.querySelector<HTMLButtonElement>("#dt-ortho-btn");
    if (orthoBtn) {
      orthoBtn.onclick = () => {
        orthoEnabled = !orthoEnabled;
        render();
      };
    }

    const addDiag = host.querySelector<HTMLButtonElement>("#dt-add-diag");
    if (addDiag) {
      addDiag.onclick = () => {
        const [bx, bz] = cad.recipe.baseBay;
        const nextId = `DIM-DIAG-${dimensions.length + 1}`;
        dimensions = [
          ...dimensions,
          createLinearDimension(nextId, { x: -bx / 2, z: -bz / 2 }, { x: bx / 2, z: bz / 2 }),
        ];
        layers = layers.map((l) => (l.name === "DIM_ANNOT" ? { ...l, entities: dimensions.length } : l));
        render();
      };
    }

    const exportBtn = host.querySelector<HTMLButtonElement>("#dt-export-dim-dxf");
    if (exportBtn) {
      exportBtn.onclick = () => {
        initial.onExportDimsDxf?.("jacket-dims.dxf", formatDimensionsDxf(dimensions));
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-layer-vis]")) {
      btn.onclick = () => {
        const name = btn.dataset.layerVis;
        if (!name) return;
        layers = toggleLayerVisibility(layers, name);
        render();
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-layer-lock]")) {
      btn.onclick = () => {
        const name = btn.dataset.layerLock;
        if (!name) return;
        layers = toggleLayerLock(layers, name);
        render();
      };
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "F8" && !host.hidden) {
      e.preventDefault();
      orthoEnabled = !orthoEnabled;
      render();
    }
  }

  window.addEventListener("keydown", onKeyDown);
  render();

  return {
    update(nextCad) {
      cad = nextCad;
      dimensions = buildDefaultJacketDimensions(cad);
      layers = buildAciLayers(cad, dimensions.length);
      render();
    },
    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      host.innerHTML = "";
    },
  };
}
