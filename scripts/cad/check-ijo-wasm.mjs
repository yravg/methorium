// Optional offline browser probe. Only the compiled third-party loader and Wasm are served.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, manifest, out] = process.argv.slice(2);
const cad = JSON.parse(readFileSync(manifest, "utf8"));
if (!cad.fictional || cad.id !== "sample-jacket-lift") throw Error("Expected fictional jacket");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const origin = "http://localhost";
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url === origin + "/") return route.fulfill({ contentType: "text/html", body: "<title>Probe</title>" });
    for (const [suffix, contentType] of [["mjs", "text/javascript"], ["wasm", "application/wasm"]]) {
      const file = "pali_ijo." + suffix;
      if (url === origin + "/" + file) return route.fulfill({ contentType, path: join(dir, file) });
    }
    return route.abort();
  });
  await page.goto(origin);
  if (out) {
    mkdirSync(out);
    await page.exposeFunction("savePart", (id, step) => {
      if (!/^[a-z0-9-]+$/.test(id)) throw Error("Invalid part ID");
      writeFileSync(join(out, id + ".step"), step, { flag: "wx" });
    });
  }
  const report = await page.evaluate(async ({ members, recipe }) => {
    const { compileStreaming } = await import("/pali_ijo.mjs");
    const compiled = await compileStreaming(fetch("/pali_ijo.wasm"));
    (await compiled.instantiate({})).invokeMain();
    const results = {};
    async function run(op, args, input = null, id) {
      const record = results[op] ??= { ok: 0, failed: 0 };
      try {
        const answer = await globalThis.paliIjo.run(args, input);
        if (answer.code !== 0) throw Error(answer.stderr);
        if (args.includes("--out")) {
          if (!answer.files[args.at(-1)]?.length) throw Error("Empty output");
          if (op === "step" && globalThis.savePart)
            await globalThis.savePart(id, new TextDecoder().decode(answer.files["test.step"]));
        } else if (!answer.stdout) throw Error("Empty stdout");
        record.ok++;
        return answer.stdout;
      } catch (e) {
        record.failed++;
        record.firstError ??= String(e).slice(0, 180);
      }
    }
    const point = ({ x, y, z }) => [x, -z, y].map((n) => n * 1000).join(",");
    const s = recipe.mudmat * 1000;
    const blank = await run("box", ["box", "--size", [s, s, recipe.matThickness * 1000].join(",")]);
    let volume = 0;
    const inspect = async (id, body) => {
      if (!body) return;
      const measure = await run("measure", ["measure", "--json"], body);
      if (measure) volume += JSON.parse(measure).volume / 1e9;
      await run("step", ["export", "--out", "test.step"], body, id);
      await run("stl", ["export", "--out", "test.stl"], body);
    };
    for (const { id, a, b, diameter, wall } of members) {
      const r = diameter * 500;
      await inspect(id, await run("pipe", ["pipe", "--path=" + point(a) + ";" + point(b),
        "--radius", String(r), "--inner", String(r - wall * 1000)]));
    }
    const [x, z] = recipe.baseBay;
    let plate = 0;
    if (blank) for (const [i,j] of [[-1,1],[1,1],[1,-1],[-1,-1]]) {
      await inspect("plate-" + ++plate, await run("translate", ["translate", "--by=" +
        [i*x*500-s/2, j*z*500-s/2, 0].join(",")], blank));
    }
    return { results, measuredM3: volume };
  }, cad);
  console.log(JSON.stringify({ browser: browser.version(), ...report }, null, 2));
} finally {
  await browser.close();
}
