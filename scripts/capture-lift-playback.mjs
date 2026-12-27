// Silent review movie, sampled from the offline paired player at a fixed clock.
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
const [file,output]=process.argv.slice(2);
if (!output) throw Error("Provide comparison HTML and a new MP4 path");
const browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.goto(pathToFileURL(file).href);
  const slider=page.locator("#lp-time");
  await slider.waitFor();
  const duration=Number(await slider.getAttribute("max"));
  const fps=24;
  const frames=Math.round(duration*fps);
  const proc=spawn("ffmpeg",["-n","-loglevel","error","-f","image2pipe","-framerate",String(fps),"-i","pipe:0",
    "-c:v","libx264","-preset","veryfast","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart",output],{stdio:["pipe","ignore","inherit"]});
  const done=once(proc,"exit");
  // Hide interactive controls in the film. The running time is Procedure screen time.
  await page.addStyleTag({content:".lp-top button,.lp-shots div,#lp-play,#lp-rate,#lp-close{display:none!important} #lift-player{max-width:100vw;width:100vw;max-height:100vh;height:100vh;border-radius:0;border:0;padding:22px 30px} .lp-scene{height:600px} #lp-step{font-size:17px} .lp-note{font-size:14px} #lp-time{pointer-events:none}"});
  await page.locator(".lp-note").evaluate(e=>{
    e.textContent=e.textContent.replace("Drag to orbit both","Mat Δh = height difference between highest and lowest mudmat centres");
  });
  try{
    for(let i=0;i<frames;i++){
      await slider.evaluate((s,t)=>{s.value=String(t);s.dispatchEvent(new Event("input"));},i/fps);
      const data=await page.screenshot({type:"jpeg",quality:95});
      if (!proc.stdin.write(data)) await once(proc.stdin,"drain");
      if(i%120===0) console.log(i,"of",frames);
    }
  } finally {proc.stdin.end();}
  const [code]=await done;
  if(code!==0)throw Error("Video encode failed");
}finally{await browser.close();}
