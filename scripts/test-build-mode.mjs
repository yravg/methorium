import { chromium } from "playwright-core";
import {preview} from "vite";
import { pathToFileURL } from "node:url";
import {mkdirSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";

const folder="screenshots/build";
mkdirSync(folder,{recursive:true});
const file=process.argv[2];
const server=file?null:await preview({preview:{host:"127.0.0.1",port:0},logLevel:"error"});
const browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try{
 for(const width of [1440,1024,390]){
  const p=await browser.newPage({viewport:{width,height:900}});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  if(file)p.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  const at=id=>p.locator("#"+id),bm=id=>at("bm-"+id);
  const click=id=>bm(id).click(),fill=(id,v)=>bm(id).fill(String(v));
  const point=n=>p.locator('[data-point="'+n+'"]').click();
  const shot=async name=>{
    await p.screenshot({path:folder+"/"+width+"-"+name+".png"});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  };
  const save=async(id,name)=>{
    const wait=p.waitForEvent("download");await at(id).click();
    await (await wait).saveAs(folder+"/"+name);
  };
  try{
    await p.goto(file?pathToFileURL(file).href:"http://127.0.0.1:"+server.httpServer.address().port+"/?mode=cad&focus=1");
    if(!file)await at("lab-build").click();
    assert.ok(await bm("apply").isDisabled());
    await fill("height",40);await fill("levels",3);await fill("baseX",21);
    await shot("frame");await click("make");
    await point(1);await point(5);await click("add");
    assert.match(await bm("status").textContent(),/different legs/);
    await point(1);await point(6);await fill("od",800);await fill("tubeWall",32);
    await bm("drag").press("ArrowUp");
    assert.equal(await bm("od").inputValue(),"801");
    await bm("drag").press("ArrowDown");
    await shot("brace");await click("add");
    assert.match(await bm("count").textContent(),/1 tube/);
    await point(6);await point(1);await click("add");
    assert.match(await bm("status").textContent(),/already/);
    await click("clear");await fill("od",600);await fill("tubeWall",24);
    await click("rings");await click("cross");await click("undo");await click("redo");
    assert.match(await bm("count").textContent(),/28 tubes/);
    await click("mat");await shot("mat");await click("extrude");
    await click("mat");await point(2);await fill("side",7000);await fill("thick",55);
    const box=await bm("drag").boundingBox();
    await p.mouse.move(box.x+15,box.y+12);await p.mouse.down();
    await p.mouse.move(box.x+15,box.y+7);await p.mouse.up();
    assert.equal(await bm("thick").inputValue(),"60");
    await click("extrude");
    await click("parts");await p.locator('[data-id="brace-3-8"]').click();await click("remove");
    await save("bm-save","jacket.build.json");await click("new");
    await bm("file").setInputFiles(folder+"/jacket.build.json");
    await p.waitForFunction(()=>document.querySelector("#bm-count").textContent.includes("27 tubes"));
    const invalid=JSON.parse(readFileSync(folder+"/jacket.build.json"));
    invalid.tubes[0].b=invalid.tubes[0].a;
    await bm("file").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(invalid))});
    await p.locator('#bm-status[data-error="true"]').waitFor();
    assert.match(await bm("count").innerText(),/27 tubes/);
    await click("brace");await click("parts");await shot("complete");
    await click("apply");
    await p.waitForFunction(()=>!document.querySelector("#build-mode")||document.querySelector("#bm-status").dataset.error==="true",null,{timeout:65000});
    assert.equal(await at("build-mode").count(),0,await bm("status").count()?await bm("status").textContent():"");
    await shot("cad");
    await p.reload();await at("cad-part").selectOption({label:"brace-1-6"});
    await at("part-edit").click();
    await p.locator('#part-status[data-state="ready"]').waitFor();
    assert.equal(await at("part-a").inputValue(),"800");await at("part-base").click();
    for(const [id,name] of [["save","review.json"],["seq","jacket.seq.json"],["cad-json","cad.json"],["sim-json","sim.json"],["bom","takeoff.csv"]]){
      await at("lab-files").click();await save("lab-"+id,name);
    }
    const cad=JSON.parse(readFileSync(folder+"/cad.json"));
    assert.equal(cad.members.length,31);assert.equal(cad.plates[1].side,7);
    assert.equal(cad.recipe.height,40);assert.ok(!cad.members.some(m=>m.id==="brace-3-8"));
    const result=JSON.parse(execFileSync("engine-rs/target/release/methorium",["compile",folder+"/jacket.seq.json","--cad",folder+"/cad.json","--sim",folder+"/sim.json"]));
    assert.equal(result.timeline.steps.length,10);
    await at("stage-sim").click();await shot("sim");
    await at("stage-procedure").click();await p.evaluate(()=>window.methorium.renderAt(34));
    assert.match(await at("hud").innerText(),/LP2/);
    await shot("procedure");await at("watch-lifts").click();await at("lift-player").waitFor();
    await at("lp-close").click();await at("stage-cad").click();await at("lab-build").click();
    assert.match(await bm("count").textContent(),/27 tubes/);
    assert.deepEqual(errors,[]);
    console.log(width,"passed",cad.mass,cad.cog);
  }catch(e){await p.screenshot({path:folder+"/error.png"});console.log(await p.locator("body").innerText().then(s=>s.slice(-550)));throw e;}
  finally{await p.close()}
 }
} finally{await browser.close();await server?.close();}
