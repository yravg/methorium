/**
 * Wave 3A (W-S01 + W-S02) — Three-Frame Studio Shell & Project Browser Controller
 * Mounts cleanly alongside existing Methorium stages without removing any control.
 */

import { mountCommandPalette, type PaletteCommand } from "./commandPalette";
import {
  BUNDLED_PROJECTS,
  filterProjects,
  mergeSidecarProjects,
  provenanceBadgeLabel,
  type ProjectSource,
  type ShellProjectItem,
  type SidecarProjectWire,
  type UnitSystem,
} from "./projectBrowser";
import { mountStageRibbon, resolveShellDefaults, type LayoutPreset } from "./stageRibbon";
import "./studioShell.css";

const SIDECAR_ORIGIN = `${"http"}://127.0.0.1:8010`;

export interface StudioShellApi {
  readonly getStage: () => "studio" | "cad" | "sim" | "procedure";
  readonly goStage: (stage: "studio" | "cad" | "sim" | "procedure") => void;
  readonly openCadStep: (stepName: string) => void;
  readonly openWeightControl?: () => void;
  readonly openDraftingTools?: () => void;
  readonly openCraneChart?: () => void;
  readonly openCfdCompare?: () => void;
  readonly openJointStudio?: () => void;
  readonly openSeqAuthoring?: () => void;
}

export interface StudioShellHandle {
  readonly setDirty: (dirty: boolean) => void;
  readonly destroy: () => void;
}

export function mountStudioShell(api: StudioShellApi): StudioShellHandle {
  const defaults = resolveShellDefaults(window.innerWidth);
  let browserOpen = defaults.browserOpen;
  let unitSystem: UnitSystem = "si";
  let layoutPreset: LayoutPreset = defaults.layoutPreset;
  let dirty = false;
  let activeProjectId = "jacket-lift";
  let searchQuery = "";
  let sourceFilter: "all" | ProjectSource = "all";
  let projects: ShellProjectItem[] = [...BUNDLED_PROJECTS];
  let disposed = false;

  const head = document.getElementById("workspace-head");
  const teamTools = document.getElementById("team-tools");
  const appRoot = document.getElementById("app");
  if (!head || !teamTools || !appRoot) {
    return { setDirty: () => {}, destroy: () => {} };
  }

  // Collapsible Left Project Browser (W-S01 · FM-01, FM-02)
  const drawer = document.createElement("aside");
  drawer.id = "studio-browser";
  drawer.className = "sh-browser";
  drawer.dataset.screen = "W-S01";
  drawer.setAttribute("aria-label", "Project & Asset Browser");
  drawer.innerHTML = `<div class="sh-browser-head">
      <strong>Project Browser</strong>
      <button type="button" id="sh-browser-close" class="sh-icon-btn" aria-label="Collapse Project Browser">✕</button>
    </div>
    <div class="sh-browser-tools" data-feature="FM-01">
      <input type="search" id="sh-proj-search" class="sh-search" placeholder="Filter models or STEP…" aria-label="Filter projects" />
      <div class="sh-filter-row" role="group" aria-label="Project source filter">
        <button type="button" data-src="all" aria-pressed="true">All</button>
        <button type="button" data-src="fictional_sample" aria-pressed="false">Samples</button>
        <button type="button" data-src="generated" aria-pressed="false">Generated</button>
      </div>
    </div>
    <ul id="sh-proj-list" class="sh-proj-list"></ul>
    <div class="sh-browser-foot" data-feature="FM-02">
      <span id="sh-sidecar-note">Bundled fictional samples active · Sidecar :8010 optional</span>
    </div>`;

  const drawerBackdrop = document.createElement("div");
  drawerBackdrop.className = "sh-drawer-backdrop";
  drawerBackdrop.hidden = true;
  document.body.append(drawerBackdrop, drawer);

  const listEl = drawer.querySelector<HTMLUListElement>("#sh-proj-list")!;
  const searchInput = drawer.querySelector<HTMLInputElement>("#sh-proj-search")!;
  const sidecarNote = drawer.querySelector<HTMLElement>("#sh-sidecar-note")!;

  function activeProvenance(): string {
    const active = projects.find((p) => p.id === activeProjectId) ?? projects[0];
    return active ? provenanceBadgeLabel(active) : "FICTIONAL SAMPLE";
  }

  function applyBodyAttrs() {
    document.body.dataset.browserOpen = String(browserOpen);
    document.body.dataset.units = unitSystem;
    document.body.dataset.layoutPreset = layoutPreset;
    drawer.classList.toggle("open", browserOpen);
    drawerBackdrop.hidden = !(browserOpen && window.innerWidth <= 1080);
  }

  function renderProjects() {
    const visible = filterProjects(projects, searchQuery, sourceFilter);
    if (!visible.length) {
      listEl.innerHTML = `<li class="sh-proj-empty">No matching projects.</li>`;
      return;
    }
    listEl.innerHTML = visible
      .map((p) => {
        const badges = [
          p.hasStep ? `<span class="sh-tag">STEP</span>` : "",
          p.hasGlb ? `<span class="sh-tag">GLB</span>` : "",
          p.hasSeq ? `<span class="sh-tag">SEQ</span>` : "",
        ]
          .filter(Boolean)
          .join("");
        return `<li class="sh-proj-item${p.id === activeProjectId ? " active" : ""}" data-proj-id="${p.id}">
          <div class="sh-proj-title">${p.title}</div>
          <div class="sh-proj-meta">
            <span class="sh-prov-mini">${provenanceBadgeLabel(p)}</span>
            <span class="sh-tags">${badges}</span>
          </div>
        </li>`;
      })
      .join("");
  }

  function selectProject(item: ShellProjectItem) {
    activeProjectId = item.id;
    renderProjects();
    ribbon.update(currentRibbonState());
    if (window.innerWidth <= 1080) {
      browserOpen = false;
      applyBodyAttrs();
      ribbon.update(currentRibbonState());
    }
    if (item.stepName) {
      api.openCadStep(item.stepName);
    } else if (item.hasSeq) {
      api.goStage("procedure");
    } else {
      api.goStage("studio");
    }
  }

  function currentRibbonState() {
    return {
      browserOpen,
      unitSystem,
      layoutPreset,
      dirty,
      provenance: activeProvenance(),
    };
  }

  const palette = mountCommandPalette((): PaletteCommand[] => {
    const base: PaletteCommand[] = [
      { id: "go-studio", label: "Open 3D Studio (Design it · Try it · Build it)", category: "Stage", shortcut: "0", run: () => api.goStage("studio") },
      { id: "go-cad", label: "Open CAD & Drafting", category: "Stage", shortcut: "1", run: () => api.goStage("cad") },
      { id: "go-sim", label: "Open Simulation & Screening", category: "Stage", shortcut: "2", run: () => api.goStage("sim") },
      { id: "go-proc", label: "Open Procedure Playback", category: "Stage", shortcut: "3", run: () => api.goStage("procedure") },
      { id: "open-weight-cog", label: "Open Weight Control, MTO & CoG Envelope (W-S05)", category: "CAD", keywords: "mto weight cog takeoff", run: () => api.openWeightControl?.() },
      { id: "open-draft-tools", label: "Open 2D Drafting OSNAP & 12-Layer ACI Manager (W-S06)", category: "CAD", keywords: "osnap ortho layers aci dimensions dxf", run: () => api.openDraftingTools?.() },
      { id: "open-crane-chart", label: "Open Crane Chart & DNV Skew-Load Screening (W-S08)", category: "Tools", keywords: "crane swl radius skew dnv rigging", run: () => api.openCraneChart?.() },
      { id: "open-cfd-compare", label: "Open Transient CFD History & Cell Probes (W-S09)", category: "Tools", keywords: "cfd wave slam mudmat mesh convergence probes", run: () => api.openCfdCompare?.() },
      { id: "open-joint-studio", label: "Open Joint FEA Nodal & Weld-Toe Path Studio (W-S10)", category: "Tools", keywords: "joint fea hotspot scf dnv weld jacobian", run: () => api.openJointStudio?.() },
      { id: "open-seq-author", label: "Open .seq.json Procedure Authoring Editor (W-S03)", category: "Authoring", keywords: "seq json procedure editor steps", run: () => api.openSeqAuthoring?.() },
      {
        id: "toggle-browser",
        label: browserOpen ? "Collapse Project Browser" : "Open Project Browser",
        category: "View",
        run: () => {
          browserOpen = !browserOpen;
          applyBodyAttrs();
          ribbon.update(currentRibbonState());
        },
      },
      {
        id: "toggle-units",
        label: unitSystem === "si" ? "Switch display units to Metric (mm / t)" : "Switch display units to SI (m / kg)",
        category: "View",
        run: () => {
          unitSystem = unitSystem === "si" ? "mm_t" : "si";
          applyBodyAttrs();
          ribbon.update(currentRibbonState());
        },
      },
      {
        id: "toggle-layout",
        label: layoutPreset === "single" ? "Switch viewport preset to 2-Up Split" : "Switch viewport preset to Single",
        category: "View",
        run: () => {
          layoutPreset = layoutPreset === "single" ? "two-up" : "single";
          applyBodyAttrs();
          ribbon.update(currentRibbonState());
        },
      },
    ];
    for (const p of projects) {
      base.push({
        id: `proj-${p.id}`,
        label: `Open ${p.title}`,
        category: "Project",
        keywords: `${p.id} ${p.stepName ?? ""}`,
        run: () => selectProject(p),
      });
    }
    return base;
  });

  const ribbon = mountStageRibbon(teamTools, currentRibbonState(), {
    onToggleBrowser: () => {
      browserOpen = !browserOpen;
      applyBodyAttrs();
      ribbon.update(currentRibbonState());
    },
    onOpenPalette: () => palette.open(),
    onToggleUnits: () => {
      unitSystem = unitSystem === "si" ? "mm_t" : "si";
      applyBodyAttrs();
      ribbon.update(currentRibbonState());
    },
    onToggleLayout: () => {
      layoutPreset = layoutPreset === "single" ? "two-up" : "single";
      applyBodyAttrs();
      ribbon.update(currentRibbonState());
    },
  });

  drawer.querySelector<HTMLButtonElement>("#sh-browser-close")!.onclick = () => {
    browserOpen = false;
    applyBodyAttrs();
    ribbon.update(currentRibbonState());
  };
  drawerBackdrop.onclick = () => {
    browserOpen = false;
    applyBodyAttrs();
    ribbon.update(currentRibbonState());
  };
  searchInput.oninput = () => {
    searchQuery = searchInput.value;
    renderProjects();
  };
  for (const btn of drawer.querySelectorAll<HTMLButtonElement>("[data-src]")) {
    btn.onclick = () => {
      sourceFilter = btn.dataset.src as "all" | ProjectSource;
      for (const b of drawer.querySelectorAll<HTMLButtonElement>("[data-src]")) {
        b.setAttribute("aria-pressed", String(b === btn));
      }
      renderProjects();
    };
  }
  listEl.onclick = (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>("[data-proj-id]");
    if (!li) return;
    const picked = projects.find((p) => p.id === li.dataset.projId);
    if (picked) selectProject(picked);
  };

  async function refreshSidecarProjects() {
    try {
      const res = await fetch(`${SIDECAR_ORIGIN}/projects`);
      if (!res.ok) return;
      const data = (await res.json()) as { projects?: SidecarProjectWire[] };
      if (disposed || !Array.isArray(data.projects)) return;
      projects = mergeSidecarProjects(BUNDLED_PROJECTS, data.projects);
      sidecarNote.textContent = `Sidecar :8010 synced · ${projects.length} projects`;
      renderProjects();
      ribbon.update(currentRibbonState());
    } catch {
      // Offline mode stays silent and uses bundled fictional catalog.
    }
  }

  applyBodyAttrs();
  renderProjects();
  void refreshSidecarProjects();

  return {
    setDirty(nextDirty: boolean) {
      dirty = nextDirty;
      ribbon.update(currentRibbonState());
    },
    destroy() {
      disposed = true;
      palette.destroy();
      ribbon.destroy();
      drawer.remove();
      drawerBackdrop.remove();
    },
  };
}
