import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildCad, toDxf } from "../../packages/cad-core/index.ts";

try {
  const args = process.argv.slice(2);
  const flag = args.includes("--dxf");
  if (flag) args.splice(args.indexOf("--dxf"), 1);
  const [input = "samples/jacket-lift.cad.json"] = args;
  if (input.startsWith("-") || args.length > 1) {
    throw new Error("Usage: node scripts/cad/build.mjs [recipe.cad.json] [--dxf]");
  }
  const cad = buildCad(JSON.parse(await readFile(input, "utf8")));
  const dir = join("public", "cad", cad.id);
  const path = join(dir, flag ? "layout.dxf" : "manifest.json");
  const contents = flag ? toDxf(cad) : JSON.stringify(cad, null, 2) + "\n";
  await mkdir(dir, { recursive: true });
  await writeFile(path, contents);
  console.log(path);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
