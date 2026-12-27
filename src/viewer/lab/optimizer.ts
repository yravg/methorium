import { CapacityError, installationTime } from "./installationTime";
import { installedCost, validateRates, type Breakdown, type Rates } from "./installedCost";
import { z } from "zod";
import type { CompileResult } from "../../core";
import { solveDesign, type Design } from "./design";

const goal = z.strictObject({
  patch: z.tuple([z.strictObject({
    field: z.literal("slingUtilization"), op: z.literal("below"),
    value: z.number().positive().max(100), unit: z.literal("%"),
  })]),
  assumptions: z.array(z.string().max(1200)).max(8),
});

// A target must never be mistaken for a percentage edit to an equipment rating.
export function wantsInstalled(request: string) {
  return /\binstalled\s+costs?\b/i.test(request);
}

export function wantsTradeoffs(request: string) {
  return wantsInstalled(request) || (/\b(?:weight|mass)\b/i.test(request) && /\bcosts?\b/i.test(request));
}

export function readGoal(request: string, response: unknown) {
  const multi = wantsTradeoffs(request);
  if (multi) request = request.replace(/\btop\s+3\b/ig, "top three");
  if ((!multi && /\b(?:costs?|weight|mass|stress)\b/i.test(request) && /%/.test(request)) ||
      (multi && /\b(?:maximi[sz]e|increase|ignore|exclude)\b/i.test(request)))
    throw Error("Request minimum weight and cost with one sling target. Set the stress cap in Optimization bounds.");
  const parsed = goal.safeParse(response);
  const intent = /utili[sz]ation|optimi[sz]e|\b(?:below|under|less than|target)\b|</i.test(request);
  if (!multi && !intent && !parsed.success) return undefined;
  const threshold = /(?:below|under|less than|<)\s*(\d+(?:\.\d+)?)\s*(?:%|percent\b)/i.exec(request);
  if (!parsed.success || !threshold || !/\bslings?\b/i.test(request) ||
      /\b(?:not|without|except|only|above|hook|current|daf|wall|length|yield|instead|do[n’']?t)\b/i.test(request) ||
      request.match(/\d+(?:\.\d+)?/g)?.length !== 1 ||
      parsed.data.patch[0].value !== Number(threshold[1]))
    throw Error("Use one goal, e.g. Keep sling utilization below 50%. Set search bounds separately.");
  return parsed.data.patch[0].value;
}

type Scenario = { length: number; wall: number; ratio?: number; reason?: string; cost?: number; breakdown?: Breakdown };
export type Study = { steel: number; sling: number; allowable: number; rates?: Rates };
type Candidate = Scenario & { mass: number; stress: number; cost: number; layer: number; ratio: number };
export type Option = Candidate & { design: Design };

// Prefer non-dominated solutions. Within each layer minimize the distance
// from the ideal (minimum mass, minimum cost) after rescaling both to [0,1].
function shortlist(pool: Candidate[]): Candidate[] {
  const picks: Candidate[] = [];
  for (let layer = 1; pool.length && picks.length < 3; layer++) {
    const front = pool.filter(a => !pool.some(b => b.mass <= a.mass && b.cost <= a.cost &&
      (b.mass < a.mass || b.cost < a.cost)));
    const scale = (key: "mass" | "cost") => {
      const values = front.map(r => r[key]);
      const min = Math.min(...values), span = Math.max(...values) - min;
      return (row: Candidate) => span ? (row[key] - min) / span : 0;
    };
    const mass = scale("mass"), cost = scale("cost");
    const score = (r: Candidate) => mass(r) ** 2 + cost(r) ** 2;
    front.sort((a,b) => score(a)-score(b) || a.cost-b.cost || a.mass-b.mass || a.ratio-b.ratio);
    for (const row of front) row.layer = layer;
    picks.push(...front);
    pool = pool.filter(row => !front.includes(row));
  }
  return picks.slice(0,3);
}

export type Search = {
  study?: Study;
  options?: Option[];
  previous?: Candidate[];
  minima?: { mass: number; cost: number };
  rows: Scenario[];
  best?: Scenario & { design: Design };
  target: number;
  passing: number;
  minimum: number;
};

export async function optimize(source: Design, target: number, minimum: number | undefined,
  check: (d: Design) => CompileResult, signal?: AbortSignal, study?: Study): Promise<Search> {
  if (study && ![study.steel, study.sling, study.allowable].every(v => Number.isFinite(v) && v > 0))
    throw Error("Enter a positive axial stress cap and both unit rates in Optimization bounds.");
  if (study?.rates) validateRates(study.rates);
  const pool: Candidate[] = [];
  const recipe = source.cad.recipe;
  const wall = +(recipe.legWall * 1000).toPrecision(12);
  const floor = minimum ?? wall;
  if (!(target > 0 && target <= 100)) throw Error("Enter a target between 0 and 100%.");
  if (!(floor > 0 && floor <= wall && floor >= wall - 10))
    throw Error("Enter a positive wall minimum within 10 mm of the applied thickness.");
  const result: Search = { rows: [], passing: 0, target, minimum: floor };
  // Keep only scalar metrics during the grid search.
  for (let step = 0; step <= Math.ceil(wall - floor); step++) {
    const mm = Math.max(floor, wall - step);
    for (let half = 0; half <= 12; half++) {
      if (result.rows.length && result.rows.length % 8 === 0)
        await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      const length = recipe.slingLength + half / 2;
      const row: Scenario = { length, wall: mm };
      result.rows.push(row);
      try {
        const design = solveDesign({ ...recipe, slingLength: length,
          legWall: step === 0 ? recipe.legWall : mm / 1000 }, source.sim.settings);
        const { sim } = design;
        row.ratio = Math.max(...sim.tensions) / sim.settings.slingLimit * 100;
        const stress = Math.max(...sim.stressMPa);
        const mass = design.cad.mass;
        const linked = check(design);
        if (study?.rates && linked.timeline.steps.length) {
          const time = installationTime(design, linked.timeline, study.rates);
          row.breakdown = installedCost(mass, length, time, study, study.rates);
        }
        const cost = row.breakdown?.total ?? (study ? mass * study.steel + 4 * length * study.sling : 0);
        const issue = linked.findings.find(f => f.severity !== "info");
        if (!linked.timeline.steps.length || issue) row.reason = issue?.code ?? "Invalid Procedure";
        else if (sim.hookLoad > sim.settings.hookLimit || sim.utilization > 1) row.reason = "Other limit";
        else if (study && stress > study.allowable) row.reason = "Axial cap";
        else if (!Number.isFinite(cost)) row.reason = "Invalid cost";
        else if (!(row.ratio < target)) row.reason = "Miss";
        else {
          result.passing++;
          if (study) pool.push(Object.assign(row, { mass, cost, stress, ratio: row.ratio, layer: 0 }));
          else if (!result.best) result.best = Object.assign(row, { design });
        }
      } catch (e) { row.reason = e instanceof CapacityError ? e.message : "Invalid design"; }
    }
  }
  if (study) {
    result.study = study;
    if (pool.length) result.minima = {
      mass: Math.min(...pool.map(row => row.mass)),
      cost: Math.min(...pool.map(row => row.cost)),
    };
    let ranked: Candidate[];
    if (study.rates) {
      // Recreate the previous mass/supply shortlist on the same feasible grid.
      const prior = pool.map(r => ({ ...r, cost: r.breakdown!.steel + r.breakdown!.rigging }));
      result.previous = shortlist(prior);
      ranked = pool.sort((a,b) => a.cost-b.cost || a.mass-b.mass || a.ratio-b.ratio).slice(0,3);
    } else ranked = shortlist(pool);
    result.options = ranked.map(row => Object.assign(row, {
      design: solveDesign({ ...recipe, slingLength: row.length,
        legWall: row.wall === wall ? recipe.legWall : row.wall / 1000 }, source.sim.settings),
    }));
    result.best = result.options[0];
  }
  return result;
}
