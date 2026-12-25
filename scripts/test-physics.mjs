import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
const out = process.env.OUT_DIR ?? "renders/physics-ui";
mkdirSync(out, { recursive: true });
const server = process.env.UI_URL
  ? null
  : await preview({
      preview: {
        host: "127.0.0.1",
        port: 0,
        headers: {
          "Content-Security-Policy":
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        },
      },
      logLevel: "error",
    });
const base = process.env.UI_URL ?? `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: [
    "--disable-gpu",
    "--use-gl=angle",
    "--use-angle=swiftshader-webgl",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
  ],
});
const errors = [];
try {
  for (const width of [1440, 768, 390]) {
    const p = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const l = (q) => p.locator(q);
    const click = async (q) => l(q).click();
    const paint = () =>
      p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const snap = async (name) => {
      await paint();
      await p.screenshot({ path: `${out}/${width}-${name}.png` });
      const widths = await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll("#design-lab,.lab-toolbar,#study-canvas,.wv,.jv,#lab-metrics"),
        ]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
          .map((e) => [e.id || e.className, e.clientWidth, e.scrollWidth]),
      );
      assert.deepEqual(widths, []);
    };
    const ready = async (k) => {
      await l("#study-canvas:is([data-state=ready],[data-state=blocked])").waitFor();
      assert.equal(
        await l("#study-canvas").getAttribute("data-state"),
        "ready",
        await l("#study-canvas").innerText(),
      );
      assert.equal(new URL(p.url()).searchParams.get("case"), k);
      assert.equal(await l("#stage-sim").getAttribute("aria-current"), "step");
      assert.equal(await l(`button[data-study=${k}]`).getAttribute("aria-pressed"), "true");
      assert.equal(await l(".study-mesh tbody tr").count(), 4);
    };
    for (const k of ["impact", "offshore", "joint"]) {
      const resp = await p.goto(base + "?mode=sim&case=" + k);
      assert.equal(resp.status(), 200);
      assert.ok(
        (await resp.text()).includes(
          readFileSync("dist/index.html", "utf8").match(/assets\/index-[^" ]+\.js/)[0],
        ),
      );
      await ready(k);
      if (k === "joint") {
        await l(".jv-stage canvas").first().waitFor();
        assert.match(await l("#lab-metrics").innerText(), /88.38/);
        await snap(k);
        await click("[data-jv=mesh]");
        await click("[data-jv=max]");
        await click("[data-jv=displacement]");
        await click("[data-jv=deform]");
        await click("[data-load=bending]");
        assert.match(await l("#lab-metrics").innerText(), /34.48/);
        await click("[data-jv=fit]");
        await click("[data-jv=displacement]");
        await snap("bend");
      } else {
        await click(".wv-peak");
        assert.match(await l("#lab-metrics").innerText(), k === "impact" ? /2.59 / : /803.20/);
        await snap(k);
        await click(".wv-p");
        await l(".wv-grid").press("ArrowRight");
        assert.match(await l(".wv-probe").innerText(), /Pa|Solid/);
        await snap(k + "-pressure");
        await click(".wv-contact");
        const t = await l(".wv-time").innerText();
        await click(".wv-play");
        await p.waitForFunction((old) => document.querySelector(".wv-time").innerText !== old, t);
        await click(".wv-play");
      }
    }
    await click("#lab-screen");
    await l("#lab-fields input").first().waitFor();
    await click("button[data-study=impact]");
    await ready("impact");
    await click("#stage-cad");
    await p.getByLabel("Leg wall", { exact: true }).fill("65");
    await click("#lab-next");
    await click("#stage-sim");
    await l("#study-canvas[data-state=blocked]").waitFor();
    await snap("blocked");
    assert.equal(await l("#lab-metrics strong").count(), 0);
    await click("#lab-undo");
    await ready("impact");
    if (width === 1440) {
      const [download] = await Promise.all([p.waitForEvent("download"), click("#study-json")]);
      assert.deepEqual(
        JSON.parse(readFileSync(await download.path(), "utf8")),
        JSON.parse(readFileSync("samples/physics/impact.physics.json", "utf8")),
      );
      await l("#study-input").setInputFiles("samples/physics/joint.physics.json");
      await p.getByText(/CalculiX · Imported/i).waitFor();
      await ready("joint");
      const [csv] = await Promise.all([p.waitForEvent("download"), click("#study-csv")]);
      assert.equal(
        readFileSync(await csv.path(), "utf8")
          .trim()
          .split("\n").length,
        7,
      );
      await click("#study-restore");
      await p.getByText(/CalculiX · Saved/i).waitFor();
      await ready("joint");
      if (process.env.CONTROL_DIR) {
        for (const name of [
          "impact-fixed",
          "impact-half",
          "offshore-flat",
          "offshore-dt",
          "offshore-fast",
          "offshore-slow",
        ]) {
          const kind = name.split("-")[0];
          await l("#study-input").setInputFiles(process.env.CONTROL_DIR + "/" + name + ".physics.json");
          await p.getByText(/interFoam · Imported/i).waitFor();
          assert.equal(new URL(p.url()).searchParams.get("case"), kind);
          await click("#study-restore");
          await p.getByText(/interFoam · Saved/i).waitFor();
          await ready(kind);
          console.log(name, "import and reset OK");
        }
      }
    }
    await click("#stage-procedure");
    await l("#steps button").first().waitFor();
    await p.close();
    console.log(width, "three cases, playback, mesh, bend, stale geometry, recovery and navigation passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
