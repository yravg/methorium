import { z } from "zod";
import { solveDesign, type Design } from "./design";
import { cadFields, simFields } from "./designFields";

const response = z.strictObject({
  patch: z.array(z.strictObject({
    field: z.string(), op: z.enum(["set", "increase", "decrease"]),
    value: z.number().nonnegative(), unit: z.string(),
  })).max(12),
  assumptions: z.array(z.string().max(200)).max(8),
});
const bays = { topX: ["topBay", 0], topZ: ["topBay", 1], baseX: ["baseBay", 0], baseZ: ["baseBay", 1] } as const;

export function propose(source: Design, request: string, raw: unknown) {
  const parsed = response.safeParse(raw);
  if (!parsed.success) throw new Error("Unexpected model response. Try one change with a value and unit.");
  const { patch, assumptions } = parsed.data;
  if (!patch.length) throw new Error(assumptions[0] || "Specify an input and a numeric value.");
  const numbers = (request.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
  const recipe = structuredClone(source.cad.recipe);
  const settings = { ...source.sim.settings };
  const seen = new Set<string>();
  const changes: string[] = [];
  for (const edit of patch) {
    const spec = [...cadFields, ...simFields].find(([key]) => key === edit.field);
    const index = numbers.indexOf(edit.value);
    if (!spec || seen.has(edit.field) || index < 0) throw new Error("Check for duplicate fields or unexpected values.");
    numbers.splice(index, 1);
    seen.add(edit.field);
    const [key, label, unit] = spec;
    const percent = edit.unit === "%" && edit.op !== "set";
    if (!percent && edit.unit !== unit) throw new Error("Use " + (unit || "a count") + " for " + label + ".");
    const scale = unit === "mm" ? 1000 : 1;
    function adjust(n: number) {
      const from = n * scale;
      const amount = percent ? from * edit.value / 100 : edit.value;
      const to = edit.op === "set" ? amount : from + (edit.op === "increase" ? amount : -amount);
      changes.push(`${label} ${+from.toPrecision(12)} → ${+to.toPrecision(12)} ${unit}`);
      return +to.toPrecision(12) / scale;
    }
    if (Object.hasOwn(bays, key)) {
      const [pair, axis] = bays[key as keyof typeof bays];
      recipe[pair][axis] = adjust(recipe[pair][axis]);
    } else if (Object.hasOwn(settings, key)) {
      const k = key as keyof typeof settings;
      settings[k] = adjust(settings[k]);
    } else {
      const k = key as Exclude<typeof key, keyof typeof settings | keyof typeof bays>;
      recipe[k] = adjust(recipe[k]);
    }
  }
  if (numbers.length) throw new Error("Some values were not matched. Give one number per change.");
  return { design: solveDesign(recipe, settings), changes, assumptions };
}
