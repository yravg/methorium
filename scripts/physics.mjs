// Offline only. No Docker transport, executable text or host directory is exposed by the viewer.
import { mkdtemp, mkdir, readFile, writeFile, rename, stat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { parseArgs } from "node:util";
import { spawnSync } from "node:child_process";
import { buildCad } from "../packages/cad-core/index.ts";
import { cases, levels, matchesRecipe, checkSeries } from "../services/solvers/study.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    speed: { type: "string" },
    amplitude: { type: "string" },
    "max-co": { type: "string" },
    "max-dt": { type: "string" },
    case: { type: "string", default: "all" },
    level: { type: "string", default: "medium" },
    study: { type: "boolean" },
    "no-build": { type: "boolean" },
    collect: { type: "string" },
    help: { type: "boolean" },
  },
});
const usage = `npm run sim:physics -- [samples/jacket-lift.cad.json] [--case impact|offshore|joint|all] [--level coarse|medium|fine] [--study] [--no-build]
  --case offshore: --speed 1.2..2.4 --amplitude 0..0.58 --max-co 0.2..0.65 --max-dt 0.001..0.008
  --case impact: --max-co 0.1..0.2 --max-dt 0.0001..0.005
  --study runs coarse, medium and fine grids in series; full logs and mesh stay in renders/physics/<job>.
  --collect <job> rebuilds reports from completed <job>/<case>/<level>/ outputs without running containers.`;
if (values.help) {
  console.log(usage);
  process.exit(0);
}
if (positionals.length > 1 || !levels.includes(values.level) || ![...cases, "all"].includes(values.case))
  throw Error(usage);
const controls = [];
const bounds =
  values.case === "offshore"
    ? { speed: [1.2, 2.4], amplitude: [0, 0.58], "max-co": [0.2, 0.65], "max-dt": [0.001, 0.008] }
    : values.case === "impact"
      ? { "max-co": [0.1, 0.2], "max-dt": [0.0001, 0.005] }
      : {};
for (const name of ["speed", "amplitude", "max-co", "max-dt"]) {
  if (values[name] === undefined) continue;
  const range = bounds[name],
    v = Number(values[name]);
  if (!range || values.collect || !values[name].trim() || !Number.isFinite(v) || v < range[0] || v > range[1])
    throw Error("Unsupported --" + name + " for this case. " + usage);
  controls.push("--" + name, String(v));
}
const source = JSON.parse(await readFile(positionals[0] ?? "samples/jacket-lift.cad.json", "utf8"));
const recipe = buildCad(source.cad?.recipe ?? source).recipe;
const selected = values.case === "all" ? cases : [values.case];
const order = values.study ? levels : [values.level];
await mkdir("renders/physics", { recursive: true });
const root = values.collect
  ? resolve(values.collect)
  : await mkdtemp(resolve("renders/physics", recipe.id + "-"));
console.log("Study:", root);
const compose = (cwd, ...args) => {
  const run = spawnSync("docker", ["compose", "-f", "docker-compose.solvers.yml", ...args], {
    env: { ...process.env, METHORIUM_WORK: cwd },
    stdio: "inherit",
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error(`Solver command failed (${args[0]}). Inspect ${cwd}`);
};
const json = async (path) => {
  if ((await stat(path)).size > 128 * 1024 * 1024) throw Error("Report exceeds 128 MiB");
  return JSON.parse(await readFile(path, "utf8"));
};
for (const kind of selected) {
  const runs = [];
  if (!values.collect && !values["no-build"]) compose(root, "build", kind);
  for (const level of order) {
    const dir = join(root, kind, level);
    if (!values.collect) {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "recipe.json"), JSON.stringify(recipe, null, 2) + "\n", { flag: "wx" });
      compose(dir, "run", "--rm", "-T", kind, "--level", level, ...controls);
    }
    const result = await json(join(dir, "result.json"));
    if (
      result.fictional !== true ||
      result.id !== recipe.id ||
      result.level !== level ||
      !matchesRecipe(recipe, result.recipe) ||
      !result.method
    )
      throw Error(`Invalid ${kind} identity or stale geometry`);
    if (kind !== "joint") checkSeries(result.history);
    else if (!Array.isArray(result.cases) || result.cases.length !== 2 || result.surface !== "surface.json")
      throw Error("Incomplete solid solution");
    runs.push(result);
    console.log(kind, level, result.method);
  }
  const preferred = runs.find((r) => r.level === values.level) ?? runs[0];
  const convergence = runs.map(({ history, frames, cases: loadCases, ...rest }) => ({
    ...rest,
    ...(loadCases ? { cases: loadCases } : {}),
    ...(history ? { sampleCount: history.length, observed: checkSeries(history) } : {}),
  }));
  const surface =
    kind === "joint" ? await json(join(root, kind, preferred.level, "surface.json")) : undefined;
  const data = {
    schema: "methorium-physics/1",
    fictional: true,
    kind,
    result: preferred,
    convergence,
    surface,
  };
  const dest = join(root, kind + ".physics.json");
  await writeFile(dest + ".tmp", JSON.stringify(data) + "\n");
  await rename(dest + ".tmp", dest);
  console.log("Simulation → Files → Open physics run:", dest);
}
