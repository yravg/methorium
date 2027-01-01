/**
 * Wave 3D (W-S05 · FM-12, FM-13, FM-14) — Interactive Weight Control & CoG Envelope Panel Controller.
 */

import type { Cad } from "../../../packages/cad-core";
import {
  buildMtoRows,
  computeCogEnvelope,
  computeWeightControl,
  DEFAULT_WEIGHT_OPTIONS,
  filterMtoRows,
  renderWeightControlHtml,
  sortMtoRows,
  type MtoKind,
  type MtoSortKey,
  type WeightControlOptions,
} from "./weightControl";
import "./weightControl.css";

export interface WeightControlMountOptions {
  readonly cad: Cad;
  readonly daf?: number;
  readonly hookLimitTonnes?: number;
  readonly onExportCsv?: () => void;
}

export interface WeightControlHandle {
  readonly update: (cad: Cad, daf?: number, hookLimitTonnes?: number) => void;
  readonly destroy: () => void;
}

export function mountWeightControlPanel(
  host: HTMLElement,
  initial: WeightControlMountOptions,
): WeightControlHandle {
  let cad = initial.cad;
  let options: WeightControlOptions = {
    ...DEFAULT_WEIGHT_OPTIONS,
    daf: initial.daf ?? DEFAULT_WEIGHT_OPTIONS.daf,
    hookLimitTonnes: initial.hookLimitTonnes ?? DEFAULT_WEIGHT_OPTIONS.hookLimitTonnes,
  };
  let query = "";
  let kind: "all" | MtoKind = "all";
  let sortKey: MtoSortKey = "massT";
  let sortDir: "asc" | "desc" = "desc";
  let selectedId: string | null = null;
  let cogShiftX = 0;
  let cogShiftZ = 0;

  function render() {
    const allRows = buildMtoRows(cad);
    const filtered = sortMtoRows(filterMtoRows(allRows, query, kind), sortKey, sortDir);
    const summary = computeWeightControl(cad, options);
    const envelope = computeCogEnvelope(cad, cogShiftX, cogShiftZ, summary.totalRiggedT);
    host.innerHTML = renderWeightControlHtml({
      rows: filtered,
      selectedId,
      summary,
      envelope,
      options,
      query,
      kind,
      sortKey,
      sortDir,
    });
    wireEvents();
  }

  function wireEvents() {
    const growthCb = host.querySelector<HTMLInputElement>("#wc-growth-toggle");
    if (growthCb) {
      growthCb.onchange = () => {
        options = { ...options, includeGrowth: growthCb.checked };
        render();
      };
    }

    const rigInput = host.querySelector<HTMLInputElement>("#wc-rigging");
    if (rigInput) {
      rigInput.onchange = () => {
        const val = Number(rigInput.value);
        if (Number.isFinite(val) && val >= 0) {
          options = { ...options, riggingTonnes: val };
          render();
        }
      };
    }

    const dafInput = host.querySelector<HTMLInputElement>("#wc-daf");
    if (dafInput) {
      dafInput.onchange = () => {
        const val = Number(dafInput.value);
        if (Number.isFinite(val) && val >= 1) {
          options = { ...options, daf: val };
          render();
        }
      };
    }

    const cogX = host.querySelector<HTMLInputElement>("#wc-cog-x");
    if (cogX) {
      cogX.oninput = () => {
        cogShiftX = Number(cogX.value) || 0;
        render();
      };
    }

    const cogZ = host.querySelector<HTMLInputElement>("#wc-cog-z");
    if (cogZ) {
      cogZ.oninput = () => {
        cogShiftZ = Number(cogZ.value) || 0;
        render();
      };
    }

    const search = host.querySelector<HTMLInputElement>("#wc-mto-search");
    if (search) {
      search.oninput = () => {
        query = search.value;
        const pos = search.selectionStart ?? query.length;
        render();
        const nextSearch = host.querySelector<HTMLInputElement>("#wc-mto-search");
        if (nextSearch) {
          nextSearch.focus();
          nextSearch.setSelectionRange(pos, pos);
        }
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-wc-kind]")) {
      btn.onclick = () => {
        kind = btn.dataset.wcKind as "all" | MtoKind;
        render();
      };
    }

    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-wc-sort]")) {
      btn.onclick = () => {
        const nextKey = btn.dataset.wcSort as MtoSortKey;
        if (sortKey === nextKey) sortDir = sortDir === "asc" ? "desc" : "asc";
        else {
          sortKey = nextKey;
          sortDir = nextKey === "id" || nextKey === "kind" ? "asc" : "desc";
        }
        render();
      };
    }

    for (const tr of host.querySelectorAll<HTMLTableRowElement>("tr[data-mto-id]")) {
      tr.onclick = () => {
        const id = tr.dataset.mtoId ?? null;
        selectedId = selectedId === id ? null : id;
        render();
      };
    }

    const exportBtn = host.querySelector<HTMLButtonElement>("#wc-export-csv");
    if (exportBtn) {
      exportBtn.onclick = () => initial.onExportCsv?.();
    }
  }

  render();

  return {
    update(nextCad, nextDaf, nextHookLimit) {
      cad = nextCad;
      options = {
        ...options,
        daf: nextDaf ?? options.daf,
        hookLimitTonnes: nextHookLimit ?? options.hookLimitTonnes,
      };
      render();
    },
    destroy() {
      host.innerHTML = "";
    },
  };
}
