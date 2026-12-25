import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const DIST_DIR = path.resolve("dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".wasm": "application/wasm",
};

async function startStaticServer(rootDir) {
  const server = http.createServer(async (req, res) => {
    const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const target = path.resolve(rootDir, reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, ""));
    if (!target.startsWith(rootDir + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    try {
      const data = await fs.readFile(target);
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" }).end(data);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return { server, url: `http://127.0.0.1:${addr.port}` };
}

async function run() {
  const externalUrl = process.env.VIEWER_URL;
  const hosted = externalUrl ? null : await startStaticServer(DIST_DIR);
  const baseUrl = externalUrl || hosted.url;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH, args: ['--enable-webgl','--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(`${baseUrl}/?play=0&t=0`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.methorium?.ready), null, { timeout: 15000 });

    const stepCount = await page.locator("#steps li").count();
    assert.ok(stepCount >= 2, `expected >= 2 steps, got ${stepCount}`);

    // Transport state sync: Play -> Pause -> Play updates label and aria-pressed immediately
    const playBtn = page.locator("#play");
    assert.equal(await playBtn.textContent(), "Play");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "false");
    await playBtn.click();
    assert.equal(await playBtn.textContent(), "Pause");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "true");
    await playBtn.click();
    assert.equal(await playBtn.textContent(), "Play");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "false");

    // Readable current step, progress percentage, and scrubber accessibility
    const stepStatus = page.locator("#step-status");
    assert.match((await stepStatus.textContent()) || "", /^Step 1\//);
    assert.match((await page.locator("#clock").textContent()) || "", /\(\d+%\) · T\+\d{2}:\d{2}/);
    assert.ok(await page.locator("#scrub").getAttribute("aria-label"));
    assert.match((await page.locator("#scrub").getAttribute("aria-valuetext")) || "", /seconds/);

    // Prev/Next step navigation and disabled boundaries
    const prevBtn = page.locator("#prev-step");
    const nextBtn = page.locator("#next-step");
    assert.equal(await prevBtn.isDisabled(), true);
    await nextBtn.click();
    assert.match((await stepStatus.textContent()) || "", /^Step 2\//);
    assert.equal(await prevBtn.isDisabled(), false);
    assert.equal(await page.locator("#steps li.active button").getAttribute("aria-current"), "step");
    await prevBtn.click();
    assert.match((await stepStatus.textContent()) || "", /^Step 1\//);

    // Keyboard access: focusable step button + global transport shortcuts without hijacking <select>
    const secondStepBtn = page.locator("#steps li").nth(1).locator("button");
    await secondStepBtn.focus();
    await page.keyboard.press("Enter");
    assert.match((await stepStatus.textContent()) || "", /^Step 2\//);

    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press("Space");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "true");
    await page.keyboard.press("Space");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "false");
    await page.keyboard.press("Home");
    assert.match((await page.locator("#clock").textContent()) || "", /^0\.0 \//);
    await page.keyboard.press("]");
    assert.match((await stepStatus.textContent()) || "", /^Step 2\//);
    await page.keyboard.press("[");
    assert.match((await stepStatus.textContent()) || "", /^Step 1\//);

    await page.locator("#style").focus();
    await page.keyboard.press("Space");
    assert.equal(await playBtn.getAttribute("aria-pressed"), "false");

    // Deterministic capture API and empty caption hiding
    await page.evaluate(() => window.methorium.renderAt(window.methorium.duration * 0.5));
    assert.match((await page.locator("#clock").textContent()) || "", /\(50%\)/);
    const captionConsistent = await page.evaluate(() => {
      const el = document.getElementById("caption");
      return Boolean(el) && ((el.textContent || "").trim().length === 0 ? el.hidden : !el.hidden);
    });
    assert.equal(captionConsistent, true);

    // Error recovery: WebGL context loss banner and restoration
    await page.evaluate(() => {
      document.getElementById("canvas")?.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await page.locator("#viewer-error").waitFor({ state: "visible" });
    assert.equal(await page.locator("#retry").isVisible(), true);
    await page.evaluate(() => {
      document.getElementById("canvas")?.dispatchEvent(new Event("webglcontextrestored"));
    });
    await page.locator("#viewer-error").waitFor({ state: "hidden" });

    // Responsive small widths: zero horizontal overflow and visible stage/transport controls
    for (const vp of [
      { width: 768, height: 900 },
      { width: 390, height: 844 },
      { width: 320, height: 810 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      const metrics = await page.evaluate(() => {
        const ids = ["stage", "play", "prev-step", "next-step", "scrub", "clock"];
        const rects = Object.fromEntries(
          ids.map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return [id, { width: r.width, height: r.height, right: r.right }];
          }),
        );
        return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, rects };
      });
      assert.ok(metrics.scrollWidth <= metrics.innerWidth + 1, `horizontal overflow at ${vp.width}px`);
      for (const [id, r] of Object.entries(metrics.rects)) {
        assert.ok(r.width > 0 && r.height > 0, `${id} collapsed at ${vp.width}px`);
        assert.ok(r.right <= metrics.innerWidth + 1, `${id} clipped right edge at ${vp.width}px`);
      }
    }

    const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
    fallback.on("pageerror", err => pageErrors.push(err.message));
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === "webgl2" ? null : original.call(this, kind, ...args);
      };
    });
    await fallback.goto(baseUrl + "/?play=0");
    await fallback.locator("#viewer-error").waitFor({ state: "visible", timeout: 6000 });
    assert.equal(await fallback.locator("#steps button").count(), stepCount);
    await fallback.locator("#next-step").click();
    assert.match(await fallback.locator("#step-status").innerText(), /^Step 2\//);
    await fallback.close();
    assert.deepEqual(pageErrors, [], `unexpected page errors: ${pageErrors.join("; ")}`);
    console.log(`viewer QA ok (${stepCount} steps verified)`);
  } finally {
    await browser.close();
    hosted?.server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
