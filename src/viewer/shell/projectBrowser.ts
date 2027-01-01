/**
 * Wave 3A (W-S01 · FM-01, FM-02, FM-03) — Pure Project Catalog & Unit Formatting
 * Zero DOM / Three.js / clock / randomness dependencies.
 */

export type ProjectSource = "fictional_sample" | "generated" | "local_untracked";
export type UnitSystem = "si" | "mm_t";

export interface ShellProjectItem {
  readonly id: string;
  readonly title: string;
  readonly source: ProjectSource;
  readonly fictional: boolean;
  readonly hasStep: boolean;
  readonly hasGlb: boolean;
  readonly hasSeq: boolean;
  readonly stepName: string | null;
  readonly cadAutoloadUrl: string | null;
  readonly procedureUrl: string | null;
}

export interface SidecarProjectWire {
  readonly id: string;
  readonly title?: string;
  readonly source?: string;
  readonly fictional?: boolean;
  readonly has_step?: boolean;
  readonly has_glb?: boolean;
  readonly has_seq?: boolean;
  readonly step_name?: string | null;
  readonly cad_autoload_url?: string | null;
  readonly procedure_url?: string | null;
}

export const BUNDLED_PROJECTS: readonly ShellProjectItem[] = [
  {
    id: "jacket-lift",
    title: "Four-Leg Jacket Lift (Sample)",
    source: "fictional_sample",
    fictional: true,
    hasStep: false,
    hasGlb: false,
    hasSeq: true,
    stepName: null,
    cadAutoloadUrl: null,
    procedureUrl: "/?mode=procedure",
  },
  {
    id: "studio-demo",
    title: "Studio Demo 4-Leg Jacket (STEP)",
    source: "generated",
    fictional: true,
    hasStep: true,
    hasGlb: false,
    hasSeq: false,
    stepName: "studio-demo.step",
    cadAutoloadUrl: "/?mode=cad&step=studio-demo.step",
    procedureUrl: null,
  },
];

export function normalizeSidecarProject(raw: SidecarProjectWire): ShellProjectItem {
  const source: ProjectSource =
    raw.source === "generated"
      ? "generated"
      : raw.source === "local_untracked"
        ? "local_untracked"
        : "fictional_sample";
  return {
    id: raw.id,
    title: raw.title || raw.id,
    source,
    fictional: raw.fictional !== false,
    hasStep: Boolean(raw.has_step),
    hasGlb: Boolean(raw.has_glb),
    hasSeq: Boolean(raw.has_seq),
    stepName: raw.step_name ?? null,
    cadAutoloadUrl: raw.cad_autoload_url ?? null,
    procedureUrl: raw.procedure_url ?? null,
  };
}

export function mergeSidecarProjects(
  bundled: readonly ShellProjectItem[],
  remote: readonly SidecarProjectWire[],
): ShellProjectItem[] {
  const byId = new Map<string, ShellProjectItem>();
  for (const item of bundled) byId.set(item.id, item);
  for (const wire of remote) {
    if (!wire.id) continue;
    byId.set(wire.id, normalizeSidecarProject(wire));
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function filterProjects(
  items: readonly ShellProjectItem[],
  query: string,
  sourceFilter: "all" | ProjectSource = "all",
): ShellProjectItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (sourceFilter !== "all" && item.source !== sourceFilter) return false;
    if (!q) return true;
    return (
      item.id.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      (item.stepName ?? "").toLowerCase().includes(q)
    );
  });
}

export function provenanceBadgeLabel(item: Pick<ShellProjectItem, "source" | "fictional">): string {
  if (item.source === "local_untracked") return "LOCAL UNTRACKED";
  if (item.source === "generated") return item.fictional ? "GENERATED · FICTIONAL" : "GENERATED";
  return "FICTIONAL SAMPLE";
}

export function formatEngineeringLength(meters: number, unit: UnitSystem): string {
  if (unit === "mm_t") {
    return `${Math.round(meters * 1000).toLocaleString("en-US")} mm`;
  }
  return `${meters.toFixed(2)} m`;
}

export function formatEngineeringMass(tonnes: number, unit: UnitSystem): string {
  if (unit === "mm_t") {
    return `${tonnes.toFixed(1)} t`;
  }
  return `${(tonnes * 1000).toLocaleString("en-US", { maximumFractionDigits: 0 })} kg`;
}
