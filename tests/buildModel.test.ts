import { describe, it, expect } from "vitest";
import recipe from "../samples/jacket-lift.cad.json";
import { addTubes, nodes, pattern, toEdits, validateDraft } from "../src/viewer/lab/buildModel";

const raw={format:"methorium-build-1",recipe,legs:true,tubes:[],mats:[]};
const check=(d:unknown)=>validateDraft(d,recipe.id);
const draft=check(raw);
const plates=[1,2,3,4].map(leg=>({leg,side:6,thickness:.055}));
describe("Four-leg Build drafts",()=>{
  it("resolves snap points and records only placed pairs",()=>{
    const pts=nodes(draft.recipe);
    expect(pts[0]).toEqual({x:-11,y:0,z:-11});
    expect(pts[15]).toEqual({x:-6,y:44,z:6});
    const a=addTubes(draft,[[6,1]],.8,.032);
    expect(a.tubes[0]).toMatchObject({a:1,b:6});
    expect(()=>addTubes(a,[[1,6]],.6,.024)).toThrow();
    expect(()=>toEdits(a)).toThrow();
    const b=addTubes(a,pattern(4,true),.6,.024);
    const c=addTubes(b,pattern(4,false),.6,.024);
    const edits=toEdits({...c,mats:plates});
    expect(edits["brace-1-6"]).toEqual({diameter:.8,wall:.032});
    expect(c.tubes).toHaveLength(40);
    expect(a.tubes).toHaveLength(1);
    expect(draft.tubes).toHaveLength(0);
  });
  it("rejects malformed draft imports before changing the model",()=>{
    for(const [a,b,wall] of [[1,5,.02],[0,6,.02],[1,17,.03],[1,2,.3],[1,2,-1]])
      expect(()=>check({...raw,tubes:[{a,b,wall,diameter:.6}]})).toThrow();
    expect(()=>check({...raw,mats:[plates[0],plates[0]]})).toThrow();
    expect(()=>check({...raw,legs:false,mats:plates})).toThrow();
    expect(()=>check({...raw,recipe:{...recipe,id:"other"}})).toThrow();
    expect(()=>check({...raw,mats:[{leg:1,side:24,thickness:.1}]})).toThrow();
  });
});
