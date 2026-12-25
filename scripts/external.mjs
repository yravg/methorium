// Explicit local job only. Never expose a container API or arbitrary shell to the viewer.
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildCad } from "../packages/cad-core/index.ts";
import { simulate, defaultSettings } from "../services/solvers/index.ts";
const recipe = JSON.parse(await readFile(process.argv[2] ?? "samples/jacket-lift.cad.json", "utf8"));
const cad = buildCad(recipe.cad?.recipe ?? recipe);
const sim = simulate(cad, recipe.sim?.settings ?? defaultSettings);
await mkdir("renders/solvers", { recursive: true });
const work = await mkdtemp(resolve("renders/solvers", cad.id + "-"));
const put = (name, value) => writeFile(`${work}/${name}.json`, JSON.stringify(value, null, 2) + "\n");
await put("cad", cad);
await put("analytical", sim);
console.log("Solver folder:", work);
function compose(...args) {
  const run = spawnSync("docker", ["compose", "-f", "docker-compose.solvers.yml", ...args], {
    env: { ...process.env, METHORIUM_WORK: work },
    stdio: "inherit",
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`Solver command failed (${args[0]}). Inspect ${work}`);
}
compose("build", "fea", "flow");
compose("run", "--rm", "-T", "fea", "cad.json", "fea", "--daf", String(sim.settings.daf));
compose(
  "run",
  "--rm",
  "-T",
  "flow",
  "--cad",
  "/work/cad.json",
  "--out",
  "/work/flow",
  "--current",
  String(sim.settings.current),
);
const result = async (name) => JSON.parse(await readFile(`${work}/${name}/result.json`, "utf8"));
const fea = await result("fea"),
  flow = await result("flow");
await put("solver-review", { cad, sim, fea, flow });
console.log(
  `Peak axial stress ${fea.maxAbsStressMPa} MPa; section drag ${flow.dragNPerM} N/m.\nOpen ${work}/solver-review.json in Simulation.`,
);
