// Run after the Build smoke test with the local OCCT Python and --build-mode HTML.
import {spawn} from "node:child_process";
import {once} from "node:events";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const [py,html]=process.argv.slice(2);
const proc=spawn(py,["scripts/cad/build_host.py",html],{stdio:["ignore","pipe","inherit"]});
try{
  const [data]=await once(proc.stdout,"data",{signal:AbortSignal.timeout(6000)});
  const url=String(data).trim(), browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    p.setDefaultTimeout(12000);
    await p.goto(url);
    await p.locator("#bm-file").setInputFiles("screenshots/build/jacket.build.json");
    await p.locator("#bm-apply").click();
    await p.locator("#build-mode").waitFor({state:"hidden"});
    await p.locator("#lab-files").click();
    const event=p.waitForEvent("download");
    await p.locator("#lab-occt").click();
    const download=await event;
    await download.saveAs("screenshots/build/jacket-assembly.zip");
    assert.equal(download.suggestedFilename(),"jacket-assembly.zip");
    const stale=JSON.parse(readFileSync("screenshots/build/cad.json"));
    stale.members.pop();
    const exportCad=(origin)=>fetch(url+"assembly",{method:"POST",
      headers:{"Content-Type":"application/json",origin},body:JSON.stringify(stale)});
    assert.equal((await exportCad("null")).status,403);
    assert.equal((await exportCad(new URL(url).origin)).status,422);
    console.log("OCCT download passed. Stale geometry and unrelated origin rejected.");
  }finally{await browser.close();}
}finally{proc.kill();}
