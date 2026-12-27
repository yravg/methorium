import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, existsSync } from "node:fs";
const out = process.env.OUT_DIR ?? "screenshots/lab";
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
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
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?mode=cad`);
    const check = async (name) => {
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
      await page.screenshot({ path: `${out}/${width}-${name}.png` });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    };
    await page.locator("[data-part]").first().waitFor();
    await check("cad");
    const click = (id) => page.locator("#" + id).click();
    const stage = async (mode) => {
      await click("stage-" + mode);
      assert.equal(new URL(page.url()).searchParams.get("mode"), mode);
      assert.equal(await page.locator("#stage-" + mode).getAttribute("aria-current"), "step");
    };
    await page.getByRole("button", { name: "Explode" }).click();
    await page.locator("[data-view=Explode][aria-pressed=true]").waitFor();
    await page.getByRole("button", { name: "Explode" }).click();
    const mass = async () => page.locator("#lab-metrics strong").first().textContent();
    const baseline = await mass();
    const edit = async (label, value) => {
      await page.getByLabel(label, { exact: true }).fill(value);
      await click("lab-next");
    };
    await edit("Leg wall", "850");
    assert.ok(await page.locator("#lab-error").isVisible());
    await edit("Leg wall", "65");
    assert.notEqual(await mass(), baseline);
    await stage("sim");
    assert.ok(await page.locator("#lab-solved").isDisabled());
    await stage("cad");
    await click("lab-undo");
    assert.equal(await mass(), baseline);
    await click("lab-2d");
    const command = page.getByLabel("Draft command");
    for (const v of ["LINE 0,0 3,4", "O 1", "C 0,0 2", "EXT 3"]) {
      await command.fill(v);
      await command.press("Enter");
    }
    assert.match(await page.locator("#lab-draft").textContent(), /37[.,]70/);
    await check("draft");
    const dxf = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export DXF" }).click();
    assert.match((await dxf).suggestedFilename(), /dxf$/i);
    await click("lab-files");
    const saved = page.waitForEvent("download");
    await click("lab-save");
    await page.locator("#lab-input").setInputFiles(await (await saved).path());
    await page.waitForFunction(() => !document.querySelector("#lab-input").value);
    assert.ok(await page.locator("#lab-error").isHidden());
    if (width === 1440 && existsSync("renders/solids/assembly.glb")) {
      await click("lab-files");
      await click("lab-inspect");
      const choose = page.locator("dialog.lab-exchange input");
      await choose.setInputFiles("renders/solids/assembly.step");
      await page.locator("dialog.lab-exchange .ex-view").getByText(/leg-1/).first().waitFor();
      await choose.setInputFiles("renders/solids/assembly.glb");
      await page.locator("dialog.lab-exchange canvas").waitFor();
      await check("exchange");
      await page.getByLabel("Close inspector").click();
    }
    await stage("sim");
    await check("sim");
    await click("lab-screen");
    const sling = page.getByLabel("Limit per sling", { exact: true });
    const comparison = page.locator("#lab-result");
    await sling.fill("400");
    assert.match(await comparison.innerText(), /54.81%/);
    assert.match(await comparison.innerText(), /\+6.09 pp/);
    assert.ok(await page.locator("#pin-design").isDisabled());
    assert.ok(await sling.evaluate(e => document.activeElement === e));
    await check("comparison");
    await page.getByRole("button", { name: "200 t", exact: true }).click();
    assert.equal(await sling.inputValue(), "200");
    assert.match(await comparison.innerText(), /Over limit/);
    await sling.fill("");
    assert.match(await comparison.innerText(), /invalid input/i);
    assert.match(await comparison.innerText(), /48.72%/);
    await click("lab-undo");
    await edit("Limit per sling", "400");
    await click("pin-design");
    await click("lab-undo");
    assert.match(await comparison.innerText(), /−6.09 pp/);
    await click("pin-design");
    const peak = page.locator(".ml-key span").last();
    const original = await peak.innerText();
    await page.getByLabel("Dynamic factor", { exact: true }).fill("1.3");
    await page.waitForFunction(v => document.querySelector(".ml-key span:last-child").textContent !== v, original);
    await click("lab-undo");
    await page.waitForFunction(v => document.querySelector(".ml-key span:last-child").textContent === v, original);
    await click("lab-solved");
    assert.match(await page.locator("#lab-result").innerText(), /CalculiX/);
    await check("solved");
    await click("lab-screen");
    await edit("Splash rate limit", "0.01");
    await page.locator(".lab-finding").filter({ hasText: /S6/ }).first().click();
    assert.match(await page.locator("#step-status").innerText(), /^Step 6\//);
    await page.locator("#field-mode").selectOption("forces");
    assert.match(await page.locator("#field-key").innerText(), /Sling estimate/);
    await check("procedure");
    await page.locator("#field-mode").selectOption("fea");
    assert.match(await page.locator("#field-key").innerText(), /Static truss/);
    await page.locator("#field-mode").selectOption("plan");
    assert.match(await page.locator("#field-key").innerText(), /drawing/);
    await stage("cad");
    await click("lab-2d");
    assert.ok(await page.getByRole("button", { name: "Export DXF" }).isEnabled());
    await stage("sim");
    await page.reload();
    await page.locator(".lab-finding").filter({ hasText: /S6/ }).first().waitFor();
    await page.close();
    console.log(width, "ok");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
