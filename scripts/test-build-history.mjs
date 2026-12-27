// A fictional two-bay brace, standard rings and X braces, then a wider B1 plate.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
const file = process.argv[2];
if (!file) throw Error("Pass a --build-mode standalone HTML file.");
const out = "screenshots/build-history";
mkdirSync(out,{recursive:true});
const read = name => JSON.parse(readFileSync(out+"/"+name));
const browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try {
  for (const width of [1440,390]) {
    const p=await browser.newPage({viewport:{width,height:900}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(9000);
    const at=id=>p.locator("#bm-"+id);
    const click=id=>at(id).click();
    const revision=n=>p.locator('[data-revision="'+n+'"]');
    const current=async n=>assert.equal(await revision(n).getAttribute("aria-pressed"),"true");
    const save=async (selector,name)=>{
      const download=p.waitForEvent("download");
      await p.locator(selector).click();
      await (await download).saveAs(out+"/"+name);
    };
    try {
      await p.goto(pathToFileURL(file).href);
      await click("make");
      await at("from").selectOption("1");await at("to").selectOption("10");
      await click("add");await click("rings");await click("cross");
      await click("mat");await click("extrude");
      await click("mat");await at("leg").selectOption("2");
      await at("side").fill("7000");await at("thick").fill("60");await click("extrude");
      await click("history");await current(7);
      assert.match(await revision(3).innerText(),/A1 → B3/);
      await click("undo");await current(6);
      await save("#bm-save-history","jacket.history.json");
      const archived=read("jacket.history.json");
      assert.equal(archived.cursor,5);
      assert.equal(archived.states.length,7);
      await p.reload();
      await at("file").setInputFiles(out+"/jacket.history.json");
      await revision(6).waitFor();await current(6);
      await revision(3).click();
      assert.match(await at("count").innerText(),/1 tube · 0/);
      assert.ok(await at("apply").isDisabled());
      await revision(6).click();await current(6);
      const corrupt=structuredClone(archived);
      corrupt.states[6].tubes[0].b=1;
      await at("file").setInputFiles({name:"bad.history.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(corrupt))});
      await p.locator('#bm-status[data-error="true"]').waitFor();
      await current(6);
      await click("redo");await current(7);
      await p.screenshot({path:out+"/"+width+"-history.png"});
      assert.ok(await p.locator("#build-mode").evaluate(e=>e.scrollWidth<=e.clientWidth));
      await click("undo");
      for(const [name,n,side] of [["before",6,6],["after",7,7]]) {
        if(n===7){
          await p.goto(pathToFileURL(file).href);
          await at("file").setInputFiles(out+"/jacket.history.json");
          await revision(6).waitFor();await click("redo");
        }
        await current(n);
        await save("#bm-save",name+".build.json");
        assert.deepEqual(read(name+".build.json"),archived.states[n-1]);
        await click("apply");await p.locator("#build-mode").waitFor({state:"hidden"});
        for (const [id,suffix] of [["cad-json","cad"],["sim-json","sim"],["seq","seq"]]) {
          await p.locator("#lab-files").click();
          await save("#lab-"+id,name+"."+suffix+".json");
        }
        const cad=read(name+".cad.json");
        assert.equal(cad.members.length,45);
        assert.equal(cad.members[4].id,"brace-1-10");
        assert.equal(cad.plates[1].side,side);
        const root=out+"/"+name+".";
        const {timeline}=JSON.parse(execFileSync("engine-rs/target/release/methorium",
          ["compile",root+"seq.json","--cad",root+"cad.json","--sim",root+"sim.json"]));
        assert.equal(timeline.steps.length,10);
        assert.ok(timeline.suspension.samples.length>128);
        console.log(width,name,cad.mass,"t");
      }
      assert.ok(read("after.cad.json").mass>read("before.cad.json").mass);
      assert.deepEqual(errors,[]);
    }catch(e){
      await p.screenshot({path:out+"/error.png"});
      console.log((await p.locator("body").innerText()).slice(-350));
      throw e;
    }finally{await p.close();}
  }
} finally { await browser.close(); }
