import { z } from "zod";
import type { CompileResult } from "../../core";
import { solveDesign, type Design } from "./design";

const goal = z.strictObject({
  patch: z.tuple([z.strictObject({
    field: z.literal("slingUtilization"), op: z.literal("below"),
    value: z.number().positive().max(100), unit: z.literal("%"),
  })]),
  assumptions: z.array(z.string().max(200)).max(8),
});

// A target must never be mistaken for a percentage edit to an equipment rating.
export function readGoal(request: string, response: unknown) {
  const parsed = goal.safeParse(response);
  const intent = /utili[sz]ation|optimi[sz]e|\b(?:below|under|less than|target)\b|</i.test(request);
  if (!intent && !parsed.success) return undefined;
  const threshold = /(?:below|under|less than|<)\s*(\d+(?:\.\d+)?)\s*(?:%|percent\b)/i.exec(request);
  if (!parsed.success || !threshold || !/\bslings?\b/i.test(request) ||
      /\b(?:not|without|except|only|above|hook|current|daf|wall|length|yield|instead|do[n’']?t)\b/i.test(request) ||
      request.match(/\d+(?:\.\d+)?/g)?.length !== 1 ||
      parsed.data.patch[0].value !== Number(threshold[1]))
    throw Error("Use one goal, e.g. Keep sling utilization below 50%. Set search bounds separately.");
  return parsed.data.patch[0].value;
}

type Scenario = { length: number; wall: number; ratio?: number; reason?: string };
export type Search = {
  rows: Scenario[];
  best?: Scenario & { design: Design };
  target: number;
  passing: number;
  minimum: number;
};

export async function optimize(source: Design, target: number, minimum: number | undefined,
  check: (d: Design) => CompileResult, signal?: AbortSignal): Promise<Search> {
  const recipe = source.cad.recipe;
  const wall = +(recipe.legWall * 1000).toPrecision(12);
  const floor = minimum ?? wall;
  if (!(target > 0 && target <= 100)) throw Error("Enter a target between 0 and 100%.");
  if (!(floor > 0 && floor <= wall && floor >= wall - 10))
    throw Error("Enter a positive wall minimum within 10 mm of the applied thickness.");
  const result: Search = { rows: [], passing: 0, target, minimum: floor };
  // Search in preference order. Keep only the winning geometry in memory.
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
        const linked = check(design);
        const issue = linked.findings.find(f => f.severity !== "info");
        if (!linked.timeline.steps.length || issue) row.reason = issue?.code ?? "Invalid Procedure";
        else if (sim.hookLoad > sim.settings.hookLimit || sim.utilization > 1) row.reason = "Other limit";
        else if (!(row.ratio < target)) row.reason = "Miss";
        else {
          result.passing++;
          if (!result.best) result.best = Object.assign(row, { design });
        }
      } catch { row.reason = "Invalid design"; }
    }
  }
  return result;
}
