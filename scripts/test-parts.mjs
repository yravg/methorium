import { chromium } from "playwright-core";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const folder = "screenshots/parts";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
const file = process.argv[2];
const server = file ? null : await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
try {
  for (const width of [1440, 1024, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    if (file) page.on("request", r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    page.setDefaultTimeout(4500);
    await page.goto(file ? pathToFileURL(file).href :
      "http://127.0.0.1:" + server.httpServer.address().port + "/?mode=cad&focus=1");
    const el = id => page.locator("#" + id);
    const click = id => el(id).click();
    const select = label => el("cad-part").selectOption({ label });
    const ready = async () => {
      await page.waitForFunction(() => ["ready","error"].includes(document.querySelector("#part-status")?.dataset.state));
      assert.equal(await el("part-status").getAttribute("data-state"),"ready",await el("part-status").innerText());
    };
    const save = async (id, name) => {
      const event = page.waitForEvent("download");
      await click(id);
      await (await event).saveAs(folder + "/" + name);
    };
    // Pick a visible segment by pointer so overlapping members cannot fake a selection.
    const pick = async index => {
      const group = page.locator('[data-part="' + index + '"]');
      await group.waitFor();
      const pt = await group.evaluate(g => {
        const box = g.getBoundingClientRect();
        for (let y = box.top; y < box.bottom; y += 2)
          for (let x = box.left; x < box.right; x += 2)
            if (document.elementFromPoint(x,y)?.closest("[data-part]") === g) return { x,y };
      });
      assert.ok(pt);
      await page.mouse.click(pt.x,pt.y);
    };
    await pick(5);
    assert.equal(await el("cad-part").inputValue(),"5");
    await click("part-edit");
    await ready();
    if (width === 1440) {
      const names = await el("cad-part").locator("option").allTextContents();
      const editable = names.filter(name => /^(brace-|Mudmat )/.test(name));
      assert.equal(editable.length,28);
      for (const name of editable) {
        await select(name);
        await ready();
        assert.equal(await el("part-title").textContent(),name);
      }
      await select("brace-1-1-a");
      await ready();
    }
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const handle = await el("part-handle").boundingBox();
    assert.ok(handle);
    await page.mouse.move(handle.x+10,handle.y+10);
    await page.mouse.down();
    await page.mouse.move(handle.x+40,handle.y+10,{steps:5});
    await page.mouse.up();
    await ready();
    assert.ok(Number(await el("part-a").inputValue()) > 600);
    await select("Mudmat 2");
    assert.equal(await el("cad-part").inputValue(),"5");
    await click("part-cancel");
    await ready();
    assert.equal(await el("part-a").inputValue(),"600");
    await el("part-b").fill("400");
    await page.locator('#part-status[data-state="error"]').waitFor();
    assert.ok(await el("part-apply").isDisabled());
    await click("part-cancel");
    await el("part-a").fill("800");
    await el("part-b").fill("32");
    await ready();
    await page.screenshot({ path: folder + "/" + width + "-brace.png" });
    await click("part-apply");
    await save("part-step", "brace.step");
    await pick(45);
    assert.equal(await el("cad-part").inputValue(),"45");
    await el("part-a").fill("7000");
    await el("part-b").fill("60");
    await ready();
    await click("part-apply");
    await page.screenshot({ path: folder + "/" + width + "-plate.png" });
    await save("part-step", "plate.step");
    await save("part-save", "jacket.parts.json");
    await click("part-undo");
    await ready();
    assert.equal(await el("part-a").inputValue(),"6000");
    await click("part-redo");
    await ready();
    assert.equal(await el("part-a").inputValue(),"7000");
    assert.ok(await el("stage-sim").isDisabled());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
    await page.reload();
    await select("brace-1-1-a");
    await click("part-edit");
    await ready();
    await el("part-file").setInputFiles(folder + "/jacket.parts.json");
    await page.waitForFunction(() => document.querySelector("#part-a")?.value === "800");
    await ready();
    await select("Mudmat 2");
    await ready();
    assert.equal(await el("part-a").inputValue(),"7000");
    await el("part-file").setInputFiles({name:"invalid.json",mimeType:"application/json",
      buffer:Buffer.from('{"format":"methorium-parts-1","recipe":{},"edits":{}}')});
    await page.locator('#part-status[data-state="error"]').waitFor();
    assert.equal(await el("part-a").inputValue(),"7000");
    await click("part-base");
    await click("stage-sim");
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
