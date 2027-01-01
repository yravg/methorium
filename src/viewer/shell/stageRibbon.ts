/**
 * Wave 3A (W-S02 · FM-04, FM-05) — Unified Stage Ribbon, Layout Presets & Dirty Pill
 */

import type { UnitSystem } from "./projectBrowser";

export type LayoutPreset = "single" | "two-up";

export interface RibbonState {
  readonly browserOpen: boolean;
  readonly unitSystem: UnitSystem;
  readonly layoutPreset: LayoutPreset;
  readonly dirty: boolean;
  readonly provenance: string;
}

export interface RibbonHandlers {
  readonly onToggleBrowser: () => void;
  readonly onOpenPalette: () => void;
  readonly onToggleUnits: () => void;
  readonly onToggleLayout: () => void;
}

export function resolveShellDefaults(viewportWidth: number): {
  browserOpen: boolean;
  layoutPreset: LayoutPreset;
} {
  return {
    browserOpen: viewportWidth >= 1280,
    layoutPreset: "single",
  };
}

export function mountStageRibbon(
  host: HTMLElement,
  initial: RibbonState,
  handlers: RibbonHandlers,
): { update: (next: RibbonState) => void; destroy: () => void } {
  const wrap = document.createElement("div");
  wrap.className = "sh-ribbon";
  wrap.dataset.screen = "W-S02";
  wrap.innerHTML = `<button type="button" id="sh-btn-browser" class="sh-chip" data-feature="FM-01" aria-pressed="${initial.browserOpen}" title="Toggle Project Browser">Projects</button>
    <span id="sh-provenance" class="sh-pill-fictional" data-feature="FM-02">${initial.provenance}</span>
    <button type="button" id="sh-btn-units" class="sh-chip sh-hide-sm" data-feature="FM-03" title="Switch unit display (SI vs mm/t)">${initial.unitSystem === "si" ? "SI · m/kg" : "Metric · mm/t"}</button>
    <button type="button" id="sh-btn-layout" class="sh-chip sh-hide-md" data-feature="FM-04" aria-pressed="${initial.layoutPreset === "two-up"}" title="Toggle Single / 2-Up Split Viewport">${initial.layoutPreset === "two-up" ? "2-Up" : "Single"}</button>
    <span id="sh-dirty-pill" class="sh-dirty" data-feature="FM-05" data-dirty="${initial.dirty}">${initial.dirty ? "Unsaved" : "Saved"}</span>
    <button type="button" id="sh-btn-cmd" class="sh-chip sh-cmd-trigger" data-feature="FM-03" title="Command Palette (⌘K)">⌘K</button>`;

  host.prepend(wrap);

  const browserBtn = wrap.querySelector<HTMLButtonElement>("#sh-btn-browser")!;
  const provEl = wrap.querySelector<HTMLElement>("#sh-provenance")!;
  const unitsBtn = wrap.querySelector<HTMLButtonElement>("#sh-btn-units")!;
  const layoutBtn = wrap.querySelector<HTMLButtonElement>("#sh-btn-layout")!;
  const dirtyEl = wrap.querySelector<HTMLElement>("#sh-dirty-pill")!;
  const cmdBtn = wrap.querySelector<HTMLButtonElement>("#sh-btn-cmd")!;

  browserBtn.onclick = handlers.onToggleBrowser;
  unitsBtn.onclick = handlers.onToggleUnits;
  layoutBtn.onclick = handlers.onToggleLayout;
  cmdBtn.onclick = handlers.onOpenPalette;

  return {
    update(next: RibbonState) {
      browserBtn.setAttribute("aria-pressed", String(next.browserOpen));
      provEl.textContent = next.provenance;
      unitsBtn.textContent = next.unitSystem === "si" ? "SI · m/kg" : "Metric · mm/t";
      layoutBtn.setAttribute("aria-pressed", String(next.layoutPreset === "two-up"));
      layoutBtn.textContent = next.layoutPreset === "two-up" ? "2-Up" : "Single";
      dirtyEl.dataset.dirty = String(next.dirty);
      dirtyEl.textContent = next.dirty ? "Unsaved" : "Saved";
    },
    destroy() {
      wrap.remove();
    },
  };
}
