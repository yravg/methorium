import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { assumptions, defaultSettings, simulate } from "../services/solvers/index.ts";

const readJson = async path => JSON.parse(await readFile(path, "utf8"));
try {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/sim-run.mjs <recipe.json>");
  const recipe = await readJson(process.argv[2]);
  const id = recipe?.id;
  if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id)) throw new Error("Invalid recipe id");
  const cad = await readJson(join("public", "cad", id, "manifest.json"));
  if (cad.id !== id || !isDeepStrictEqual(cad.recipe, recipe)) {
    throw new Error("CAD does not match recipe; rebuild CAD before screening");
  }
  const sim = simulate(cad, defaultSettings);
  const dir = join("public", "sim", id);
  const output = join(dir, "manifest.json");
  await mkdir(dir, { recursive: true });
  await writeFile(output, JSON.stringify(sim, null, 2) + "\n");
  console.log(`Analytical screening: ${output}\n${assumptions.join("\n")}`);
} catch (error) {
  console.error(`sim-run: ${error.message}`);
  process.exitCode = 1;
}
