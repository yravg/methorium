import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const out = "screenshots/cad-focus";
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const width of [1600, 1024, 390, 360]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(3000);
    const at = id => p.locator("#" + id);
    const click = id => at(id).click();
    const snap = async name => {
      await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
      await p.screenshot({ path: out + "/" + width + "-" + name + ".png" });
    };
    await p.goto("http://127.0.0.1:" + server.httpServer.address().port + "/?mode=cad");
    const svg = p.locator(".ml-model > svg");
    await svg.press("]");
    const before = await svg.boundingBox();
    await click("lab-focus");
    await snap("focus");
    const after = await svg.boundingBox();
    assert.ok(after.width * after.height > before.width * before.height);
    assert.equal(await p.locator(".ml-pin").count(), 1);
    assert.equal(await p.locator(".lab-panel").isVisible(), false);
    assert.equal(await at("cad-part").inputValue(), "0");
    await at("cad-part").selectOption({ label: "leg-2" });
    assert.equal(await p.locator(".ml-info strong").innerText(), "leg-2");
    await click("cad-geometry");
    const wall = p.getByLabel("Leg wall", { exact: true });
    await wall.fill("65");
    await snap("edit");
    if (width >= 761) {
      const pane = await at("cad-inspector").boundingBox();
      const view = await svg.boundingBox();
      assert.ok(view.x + view.width <= pane.x);
    }
    await wall.press("Escape");
    assert.ok(await at("cad-geometry").evaluate(e => document.activeElement === e));
    await click("stage-sim");
    assert.equal(new URL(p.url()).searchParams.get("mode"), "cad");
    assert.ok(await at("lab-error").isVisible());
    await click("stage-sim");
    assert.equal(new URL(p.url()).searchParams.get("mode"), "cad");
    await click("lab-focus");
    assert.equal(await wall.inputValue(), "65");
    await click("lab-undo");
    assert.equal(await wall.inputValue(), "55");
    await click("lab-focus");
    await click("cad-geometry");
    await wall.fill("850");
    await click("lab-next");
    assert.ok(await at("lab-error").isVisible());
    await wall.fill("65");
    await click("lab-next");
    assert.match(await at("lab-metrics").innerText(), /778.3/);
    await click("lab-undo");
    assert.match(await at("lab-metrics").innerText(), /713.3/);
    await click("lab-2d");
    const cmd = p.getByLabel("Draft command");
    await cmd.fill("C 0,0 2");
    await cmd.press("Enter");
    await snap("draft");
    await click("lab-focus");
    await click("lab-focus");
    assert.ok(await p.getByRole("button", { name: "Export DXF" }).isEnabled());
    await click("stage-sim");
    assert.ok(await at("lab-focus").isHidden());
    assert.ok(await p.locator(".lab-panel").isVisible());
    await click("stage-cad");
    await p.reload();
    assert.equal(await at("lab-focus").getAttribute("aria-pressed"), "true");
    await click("lab-focus");
    assert.equal(new URL(p.url()).searchParams.has("focus"), false);
    assert.deepEqual(errors, []);
    console.log(width, before.width, before.height, "to", after.width, after.height);
    await p.close();
  }
} finally {
  await browser.close();
  await server.close();
}
