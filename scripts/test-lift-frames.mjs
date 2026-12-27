// Exercise the browser evaluator on exactly the timelines baked by native Rust.
import { createServer } from "vite";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const [seq,dir]=process.argv.slice(2);
if (!dir) throw Error("Provide a linked Procedure and the paired bake directory");
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},
  appType:"custom",optimizeDeps:{noDiscovery:true}});
function match(actual,expected,path){
  if (typeof expected==="number") {
    assert.ok(Math.abs(actual-expected)<1e-8,path+" "+actual+" vs "+expected);
  } else if(typeof expected==="object"){
    if(Array.isArray(expected))assert.equal(actual.length,expected.length);
    for(const [k,v] of Object.entries(expected)) match(actual[k],v,path+"."+k);
  } else assert.equal(actual,expected,path);
}
try {
  const {evaluate}=await server.ssrLoadModule("/src/core/evaluate.ts");
  for(const name of ["original","edited"]){
    const stem=dir+"/"+name;
    const {timeline}=JSON.parse(execFileSync("engine-rs/target/release/methorium",
      ["compile",seq,"--cad",stem+"-cad.json","--sim",stem+"-sim.json"]));
    const {frames,fps}=JSON.parse(readFileSync(stem+".json"));
    assert.equal(frames.length,1+Math.round(timeline.duration*fps));
    for(const [i,f] of frames.entries()){
      const state=evaluate(timeline,i/fps);
      match(state.loads,f.loads,name+" "+i+" loads");
      match(state.rigging,f.rigging,name+" "+i+" rigging");
    }
    console.log(name,frames.length,"load and rigging frames agree");
  }
}finally{await server.close();}
