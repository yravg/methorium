// Build outside the viewer bundle. No upstream sources or generated binaries in Git.
import { rolldown } from "rolldown";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pin = "ca87788ea1f7819b4d526cfc87da515084994f5f";
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const read = file => readFileSync(file, "utf8");
const folder = resolve("engine-rs/target");
mkdirSync(folder, { recursive: true });
const scratch = mkdtempSync(join(folder, "parts-"));
const repo = process.env.PALI_REPO || join(folder, "PaliCAD");
if (!existsSync(repo)) run("git", ["clone", "--no-checkout", "https://github.com/braydennilsen/PaliCAD.git", repo]);
const archive = join(scratch, "kernel.tar");
run("git", ["archive", "-o", archive, pin, "packages/pali_ijo"], repo);
run("tar", ["-xf", archive], scratch);
const kernel = join(scratch, "packages/pali_ijo");
const log = join(kernel, "lib/src/ijo_log.dart");
let source = read(log);
for (const getter of ["enabled", "verbose", "where"]) {
  const match = "get " + getter + " {";
  if (!source.includes(match)) throw Error("Check upstream logger");
  const value = getter === "where" ? "'web'" : "false";
  source = source.replace(match, match + "\n    if (const bool.fromEnvironment('dart.library.js_interop')) return " + value + ";");
}
writeFileSync(log, source);
run("dart", ["pub", "get", "--enforce-lockfile"], kernel);
run("dart", ["compile", "wasm", "wasm/pali_ijo_wasm.dart", "-o", join(scratch,"ijo.wasm")], kernel);
run("cargo", ["rustc", "--release", "--locked", "--target", "wasm32-unknown-unknown", "--lib", "--crate-type", "cdylib"], "engine-rs");
run("wasm-bindgen", ["--target", "web", "--out-dir", scratch, join(folder, "wasm32-unknown-unknown/release/methorium.wasm")]);

const sdk = dirname(dirname(realpathSync(run("which", ["dart"]).trim())));
const notes = ["Dart SDK", read(join(sdk, "LICENSE")), read(join(kernel,"NOTICE")),"Pali Ijo " + pin + " · browser logger adjusted", read(join(kernel,"NOTICES")),
  read(join(kernel,"THIRD_PARTY_NOTICES.txt")), read("LICENSE"), read("NOTICE")];
const config = join(kernel, ".dart_tool/package_config.json");
const deps = JSON.parse(run("dart", ["pub", "deps", "--json"], kernel)).packages;
const locations = JSON.parse(read(config)).packages;
for (const pkg of deps.filter(p => p.kind === "direct" || p.kind === "transitive")) {
  const item = locations.find(l => l.name === pkg.name);
  const dir = fileURLToPath(new URL(item.rootUri, pathToFileURL(config)));
  if (existsSync(join(dir,"LICENSE"))) notes.push(pkg.name, read(join(dir,"LICENSE")));
}
const cargo = JSON.parse(run("cargo", ["metadata","--locked","--format-version","1","--filter-platform","wasm32-unknown-unknown"], "engine-rs"));
for (const pkg of cargo.packages.filter(p => p.source)) {
  const dir = dirname(pkg.manifest_path);
  const file = ["LICENSE-MIT", "LICENSE", "LICENSE-APACHE"].find(name => existsSync(join(dir,name)));
  if (file) notes.push(pkg.name, read(join(dir,file)));
}
const encode = name => readFileSync(join(scratch,name)).toString("base64");
const entry = join(scratch,"worker.mjs");
writeFileSync(entry, read("scripts/cad/part-worker.mjs")
  .replace("RUST_BYTES", encode("methorium_bg.wasm"))
  .replace("IJO_BYTES", encode("ijo.wasm")));
const bundle = await rolldown({ input:entry });
const { output } = await bundle.generate({format:"iife"});
await bundle.close();
const assembled = output[0].code;
mkdirSync("public/part-tools", { recursive: true });
writeFileSync("public/part-tools/worker.mjs", assembled + "\n/*\n" + notes.join("\n").replaceAll("*/","* /") + "\n*/\n");
// The interactive screening form and URL restoration need a synchronous,
// pure Rust solver after initialization, independently of the Pali worker.
const glue = read(join(scratch,"methorium.js"));
const init = '\nawait __wbg_init({ module_or_path: Uint8Array.from(atob("' +
  encode("methorium_bg.wasm") + '"), c => c.charCodeAt(0)) });\n';
writeFileSync("public/part-tools/lift.mjs", glue + init + "\n/*\n" + notes.join("\n").replaceAll("*/","* /") + "\n*/\n");
console.log("Prepared CAD part tools and Rust lift screening");
