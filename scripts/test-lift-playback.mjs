import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const [file,dir]=process.argv.slice(2);
const bundles=["original","edited"].map(n=>JSON.parse(readFileSync(dir+"/"+n+".json")));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:["--enable-unsafe-swiftshader"]});
try {
  for(const width of [1440,1024,390]){
    const p=await browser.newPage({viewport:{width,height:900}});
    p.setDefaultTimeout(5500);
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
    p.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    await p.goto(pathToFileURL(file).href);
    const at=id=>p.locator("#"+id);
    const seek=t=>at("lp-time").evaluate((input,v)=>{input.value=v;input.dispatchEvent(new Event("input"));},String(t));
    const player=at("lift-player");
    await player.waitFor();
    await seek(24);
    await at("lp-play").click();
    await p.waitForFunction(()=>Number(document.querySelector("#lp-time").value)>24.08);
    await at("lp-play").click();
    assert.equal(await player.locator("canvas").count(),2);
    assert.ok(await player.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    for (const t of [19,21.5,24,34,40,50,58,59,69,34]){
      await seek(t);
      const readings=await player.locator("section").evaluateAll(nodes=>nodes.map(n=>[
        n.querySelector(".lp-angle").textContent,...Array.from(n.querySelectorAll("b"),b=>b.textContent)
      ]));
      for(const [i,b] of bundles.entries()){
        const {pose}=b.frames[t*b.fps].loads.jacket;
        assert.deepEqual(readings[i],["Tilt "+pose.tiltDeg.toFixed(3)+"°",...pose.tensions.map(n=>n.toFixed(2))]);
      }
      if ([24,34,50,59].includes(t)) await p.screenshot({path:"screenshots/parts/pair-"+width+"-"+t+".png"});
    }
    await at("lp-close").click();
    await at("compare-close").click();
    await at("stage-procedure").click();
    await p.evaluate(()=>window.methorium.renderAt(34));
    assert.match(await at("hud").innerText(),/Tilt 0.281°/);
    assert.match(await at("hud").innerText(),/LP2 229.11/);
    await at("watch-lifts").click();
    await player.waitFor();
    await p.keyboard.press("Escape");
    await player.waitFor({state:"hidden"});
    assert.deepEqual(errors,[]);
    await p.close();
    console.log(width,"matched Blender poses and tensions");
  }
} finally{await browser.close();}
