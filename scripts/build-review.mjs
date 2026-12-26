// Build a self-contained review from a local parts list. No source media or network dependency.
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const [, , input, output] = process.argv;
if (!input || !output || !output.endsWith(".html"))
  throw Error("Expected parts.json output.html");
const parts = JSON.parse(await readFile(input, "utf8"));
if (!Array.isArray(parts) || !parts.length || parts.length > 2000)
  throw Error("Invalid parts list");
const license = await readFile("node_modules/three/LICENSE", "utf8");
const result = await build({
  configFile: false,
  build: {
    lib: {
      entry: resolve("src/viewer/lab/buildReview.ts"),
      formats: ["iife"],
      name: "Review",
    },
    write: false,
    sourcemap: false,
    minify: true,
  },
});
const files = [result].flat().flatMap((x) => x.output);
const code = files.find((f) => f.type === "chunk").code;
const css = files.find((f) => f.fileName.endsWith(".css")).source;
const data = JSON.stringify(parts).replaceAll("<", "\\u003c");
await writeFile(
  output,
  `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Methorium · 3D Build</title>
<style>body{font:16px system-ui;color:#173d44;background:#edf4f6;padding:5vw}button{padding:12px;cursor:pointer}${css}</style>
<h1>Methorium · 3D Build</h1><p>Private geometry review only. No load or clearance verification.</p>
<button id="reopen">Open assembly</button><details><summary>Three.js licence</summary><pre>${license}</pre></details>
<script>${code.replace(/<\/script/gi, "<\\/script")}
const launch=()=>Review.openBuild(${data});
document.getElementById("reopen").onclick=launch;launch();
</script></html>`,
  { flag: "wx" },
);
