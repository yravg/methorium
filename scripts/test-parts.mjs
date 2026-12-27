import { chromium } from "playwright-core";
import { preview } from "vite";
import { mkdirSync, readFileSync } from "node:fs";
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
    assert.ok(await el("stage-sim").isDisabled());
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
    assert.ok(await el("stage-sim").isEnabled());
    await click("part-compare");
    const dialog = el("jacket-comparison");
    assert.equal(await dialog.locator("svg").count(),2);
    assert.match(await dialog.innerText(),/229.11/);
    assert.ok(await dialog.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
    await page.screenshot({ path: folder + "/" + width + "-compare.png" });
    await click("compare-plan");
    await click("compare-iso");
    await click("compare-close");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
    await page.reload();
    await select("brace-1-1-a");
    await click("part-edit");
    await ready();
    assert.equal(await el("part-a").inputValue(),"800");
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
    await click("stage-sim");
    assert.match(await el("lab-result").innerText(),/0.281°/);
    assert.ok(await el("lab-solved").isDisabled());
    assert.ok(await el("study-picks").isHidden());
    await page.getByLabel("Limit per sling",{exact:true}).fill("225");
    await click("lab-next");
    assert.match(await el("lab-checks").innerText(), /229.1 t exceeds 225.0 t/);
    await click("compare-jackets");
    await page.screenshot({ path: folder + "/" + width + "-limit.png" });
    await click("compare-close");
    if (width===1440) {
      for (const [id,name] of [["save","lift.review.json"],["seq","lift.seq.json"],["cad-json","lift.cad.json"],["sim-json","lift.sim.json"],["bom","lift.csv"]]) {
        await click("lab-files");
        await save("lab-"+id,name);
      }
    }
    await page.screenshot({path:folder+"/"+width+"-lift.png"});
    await click("stage-procedure");
    assert.match(await el("subtitle").innerText(),/727.5 t/);
    assert.match(await el("subtitle").innerText(),/0.281°/);
    await page.waitForFunction(()=>window.methorium?.ready);
    await page.evaluate(()=>window.methorium.renderAt(34));
    assert.match(await el("hud").innerText(),/752.5 t/);
    assert.match(await el("hud").innerText(),/836.6 t/);
    await page.screenshot({path:folder+"/"+width+"-procedure.png"});
    await page.reload();
    await el("subtitle").waitFor();
    assert.match(await el("subtitle").innerText(),/727.5 t/);
    await click("stage-sim");
    assert.match(await el("lab-checks").innerText(), /229.1 t exceeds 225.0 t/);
    if (width === 1440) {
      const raw = JSON.parse(readFileSync(folder + "/lift.review.json","utf8"));
      raw.sim.tensions[0] += 10;
      await el("lab-input").setInputFiles({name:"stale.review.json",mimeType:"application/json",
        buffer:Buffer.from(JSON.stringify(raw))});
      await el("lab-error").waitFor();
      assert.match(await el("lab-error").innerText(),/recalculated/);
      await click("stage-cad");
      await click("cad-geometry");
      await click("lab-reset");
      assert.ok(await el("compare-jackets").isHidden());
      await el("lab-input").setInputFiles(folder + "/lift.review.json");
      await el("compare-jackets").waitFor();
      await click("stage-sim");
      assert.match(await el("lab-checks").innerText(), /229.1 t exceeds 225.0 t/);
      await click("lab-undo");
      assert.ok(await el("compare-jackets").isHidden());
      await click("lab-redo");
      assert.ok(await el("compare-jackets").isVisible());
    }
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
