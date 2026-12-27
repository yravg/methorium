// Make a single offline copy of the viewer. File URLs can change their hash in
// place, so keep the same search parameters there instead of changing the path.
import { build } from "vite";
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const target = process.argv[2];
if (!target) throw Error("Provide a new HTML output file");
const simulation = process.argv.includes("--comparison");
const play = process.argv.includes("--play-lifts");
const example = play || process.argv.includes("--edited-jacket");
let queryString = simulation ? "mode=sim" : "mode=cad&focus=1";
if (example) {
  const {cad,sim} = JSON.parse(readFileSync("screenshots/parts/lift.review.json","utf8"));
  if (cad.recipe.fictional !== true || cad.id !== "sample-jacket-lift" || !cad.edits) throw Error("Expected the fictional part test output.");
  queryString = new URLSearchParams({mode:"sim", focus:"1", geometry:JSON.stringify(cad.recipe),
    loads:JSON.stringify(sim.settings), parts:JSON.stringify(cad.edits)}).toString();
}
const result = await build({
  logLevel: "error",
  plugins: [{
    name: "offline-cad-route",
    enforce: "pre",
    transform(text, id) {
      if (!id.endsWith("/viewer/main.ts") && !id.endsWith("/viewer/lab/workspace.ts")) return;
      const query = '(location.hash.slice(1) || ' + JSON.stringify(queryString) + ')';
      if (process.argv.includes("--build-mode") && id.endsWith("/viewer/main.ts"))
        text += '\nif (!location.hash) document.querySelector<HTMLButtonElement>("#lab-build")?.click();';
      if (example && id.endsWith("/viewer/main.ts")) {
        text += '\nif (!location.hash) document.querySelector<HTMLButtonElement>("#compare-jackets:not([hidden])")?.click();';
      }
      if (play && id.endsWith("/viewer/main.ts")) {
        text += '\nif (!location.hash) document.querySelector<HTMLButtonElement>("#lp-watch")?.click();';
      }
      if (simulation && id.endsWith("/viewer/main.ts")) {
        // Wait for workspace initialization, including any top-level awaits.
        text += '\nif (!location.hash) document.querySelector<HTMLButtonElement>(".sling-picks button:nth-child(2)")?.click();';
      }
      return text.replaceAll("location.search", query)
        .replaceAll("new URL(location.href)", 'new URL("?" + ' + query + ', location.href)')
        .replaceAll('history.replaceState(null, "", url)', 'history.replaceState(null, "", "#" + url.search.slice(1))');
    },
  }],
  build: { write: false, sourcemap: false, cssCodeSplit: false, modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } } },
});
const assets = (Array.isArray(result) ? result : [result]).flatMap(item => item.output);
const chunks = assets.filter(a => a.type === "chunk");
const css = assets.find(a => a.fileName.endsWith(".css"));
if (chunks.length !== 1 || !css) throw Error("Expected one script and stylesheet");
const notices = ["LICENSE", "NOTICE", "node_modules/three/LICENSE", "node_modules/zod/LICENSE"]
  .map(file => readFileSync(file, "utf8")).join("\n");
const html = assets.find(a => a.fileName === "index.html").source
  .replace(/<link [^>]*rel="stylesheet"[^>]*>/, () => "<style>" + css.source + "</style>")
  .replace(/<script type="module"[^>]*src=[^>]*><\/script>/, () =>
    '<script type="module">' + chunks[0].code.replace(/<\/script/gi, "<\\/script") + "</script>")
  .replace("</body>", () => '<script id="lift-kernel" type="application/octet-stream">' +
    readFileSync("public/part-tools/lift.mjs").toString("base64") + "</script></body>")
  .replace("</body>", () => '<script id="part-kernel" type="application/octet-stream">' +
    readFileSync("public/part-tools/worker.mjs").toString("base64") + "</script></body>")
  .replace("</body>", () => '<pre hidden>' + notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;") + "</pre></body>");
writeFileSync(resolve(target), html, { flag: "wx" });
