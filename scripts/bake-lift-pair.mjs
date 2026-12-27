// Two matched Blender inputs from the same verified review and Procedure.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const [seq, file, out] = process.argv.slice(2);
if (!out) throw Error("Provide a linked Procedure, edited review and new output directory");
const engine = "engine-rs/target/release/methorium";
const {cad,sim} = JSON.parse(readFileSync(file));
if (!cad?.edits || !Object.keys(cad.edits).length) throw Error("Select an edited review");
mkdirSync(out);
const save = (name,value) => {
  const path = join(out,name+".json");
  writeFileSync(path,JSON.stringify(value));
  return path;
};
const job = save("original-input",{recipe:cad.recipe,edits:{},settings:sim.settings});
const original = JSON.parse(execFileSync(engine,["lift",job]));
for (const [name,d] of [["edited",{cad,sim}],["original",original]]) {
  const path=join(out,name+".json");
  execFileSync(engine,["bake",seq,"--cad",save(name+"-cad",d.cad),"--sim",save(name+"-sim",d.sim),"-o",path]);
  const b=JSON.parse(readFileSync(path));
  if (!b.jacketGeometry || !Object.values(b.frames[0].loads)[0]?.pose)
    throw Error("Missing verified motion");
}
