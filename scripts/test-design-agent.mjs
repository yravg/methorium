import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const server = await preview({preview:{host:"127.0.0.1",port:0},logLevel:"error"});
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
const live = process.env.LIVE_MODEL === "1";
const errors = [];
mkdirSync("screenshots/agent",{recursive:true});
try {
  for (const width of [1440,390]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(live ? 70000 : 4000);
    page.on("pageerror", e => errors.push(e.message));
    const id = key => page.locator("#"+key);
    const click = key => id(key).click();
    const reply = {patch:[
      {field:"slingLimit",op:"set",value:400,unit:"t"},
      {field:"legWall",op:"set",value:65,unit:"mm"},
    ],assumptions:[]};
    const goal = {patch:[{field:"slingUtilization",op:"below",unit:"%",value:50}],assumptions:[]};
    if (!live) await page.route("**/api/design-agent", route => route.fulfill({
      json: route.request().postDataJSON().request.includes("below") ? goal : reply,
    }));
    await page.goto(server.resolvedUrls.local[0]+"?mode=sim");
    await click("agent-installed");
    const runInstalled = async () => {
      await click("agent-run");
      await page.waitForFunction(()=> document.querySelector("#agent-run").textContent === "Run comparison");
      console.log(width, await id("agent-answer").innerText(), await id("agent-scenarios").innerText());
      assert.equal(await page.locator("[data-option]").count(),3);
      assert.equal(await page.locator(".cost-lines tbody tr").count(),9);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    };
    await runInstalled();
    assert.match(await page.locator("[data-option]").first().innerText(),/47 mm wall/);
    await id("design-agent").evaluate(el=>el.scrollIntoView({block:"start"}));
    await page.screenshot({path:"screenshots/agent/installed-"+width+".png"});
    await click("agent-reprice");
    assert.equal(await id("wall-min").inputValue(),"45");
    await id("rate-fabrication").fill("1");
    await id("rate-freight").fill("0");
    await runInstalled();
    assert.match(await page.locator("[data-option]").first().innerText(),/49 mm wall/);
    await click("agent-discard");
    await click("agent-multi");
    assert.equal(await id("wall-min").inputValue(),"45");
    const start = page.url();
    await click("agent-run");
    await page.waitForFunction(()=>document.querySelector("#agent-run").textContent === "Run comparison");
    console.log("Trade-offs",width,await id("agent-scenarios").innerText(),await id("agent-answer").innerText());
    const picks = page.locator("[data-option]");
    assert.equal(await picks.count(),3);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await id("design-agent").evaluate(el=>el.scrollIntoView({block:"start"}));
    await page.screenshot({path:"screenshots/agent/tradeoffs-"+width+".png"});
    for (const i of [2,0,1]) {
      await picks.nth(i).click();
      assert.equal(await picks.nth(i).getAttribute("aria-pressed"),"true");
      assert.equal(page.url(),start);
    }
    await click("lab-next");
    const applied = JSON.parse(new URL(page.url()).searchParams.get("geometry"));
    assert.equal(applied.legWall,.049);
    assert.equal(applied.slingLength,24.5);
    await click("lab-undo");
    const search = async () => {
      await click("agent-goal");
      await click("agent-run");
      await page.waitForFunction(()=> document.querySelector("#agent-run").textContent === "Run comparison");
      console.log(width, await id("agent-scenarios").innerText(), await id("agent-answer").innerText());
    };
    await search();
    assert.match(await id("agent-scenarios").innerText(), /Keep the applied design/);
    await page.locator("[name=slingLimit]").fill("400");
    await click("lab-next");
    await search();
    assert.match(await id("agent-scenarios").innerText(), /No qualifying option/);
    assert.ok(await id("agent-discard").isHidden());
    await page.locator("#agent-bounds summary").click();
    await id("wall-min").fill("45");
    const unchanged = page.url();
    await search();
    assert.equal(page.url(),unchanged);
    assert.match(await id("agent-scenarios").innerText(), /Recommended preview/);
    assert.match(await id("agent-scenarios").innerText(), /49\.996%/);
    assert.match(await id("lab-result").innerText(), /49\.996%/);
    await page.locator("#agent-scenarios summary").click();
    assert.equal(await page.locator(".search-list tbody tr").count(),143);
    await page.locator(".search-best").evaluate(el=>el.scrollIntoView({block:"center"}));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await id("design-agent").evaluate(el=>el.scrollIntoView({block:"start"}));
    await page.screenshot({path:"screenshots/agent/optimizer-"+width+".png"});
    await click("lab-next");
    assert.equal(JSON.parse(new URL(page.url()).searchParams.get("loads")).slingLimit,400);
    await click("lab-undo");
    assert.match(await id("lab-result").innerText(),/54.81%/);
    await click("lab-undo");
    await click("agent-example");
    const before = page.url();
    await click("agent-run");
    await page.waitForFunction(()=> document.querySelector("#agent-run").textContent === "Run comparison");
    console.log(width,await id("agent-answer").innerText());
    assert.ok(await id("agent-discard").isVisible());
    assert.equal(page.url(),before);
    assert.equal(await page.locator("[name=slingLimit]").inputValue(),"400");
    assert.match(await id("lab-result").innerText(),/2 inputs changed/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await id("design-agent").evaluate(el=>el.scrollIntoView({block:"start"}));
    await page.screenshot({path:"screenshots/agent/"+width+".png"});
    await click("stage-procedure");
    assert.equal(page.url(),before);
    await click("agent-discard");
    assert.equal(await page.locator("[name=slingLimit]").inputValue(),"450");
    await click("agent-run");
    await id("agent-discard").waitFor();
    await click("lab-next");
    const params = new URL(page.url()).searchParams;
    assert.equal(JSON.parse(params.get("geometry")).legWall,.065);
    assert.equal(JSON.parse(params.get("loads")).slingLimit,400);
    await click("lab-undo");
    assert.equal(await page.locator("[name=slingLimit]").inputValue(),"450");
    assert.match(await id("lab-result").innerText(),/No changes from baseline/);
    await page.unroute("**/api/design-agent");
    let release;
    const gate = new Promise(resolve=>{release=resolve});
    await page.route("**/api/design-agent",async route=>{await gate;await route.fulfill({json:reply}).catch(()=>{});});
    const sent = page.waitForRequest("**/api/design-agent");
    await click("agent-run");
    await sent;
    await page.locator("[name=slingLimit]").fill("375");
    release();
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("[name=slingLimit]").inputValue(),"375");
    assert.ok(await id("agent-discard").isHidden());
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close();}
