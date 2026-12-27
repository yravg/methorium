import {describe, it, expect} from "vitest";
import recipe from "../samples/jacket-lift.cad.json";
import {addTubes, validateDraft} from "../src/viewer/lab/buildModel";
import {BuildHistory, readHistory, stepLabel} from "../src/viewer/lab/buildHistory";

const frame=validateDraft({format:"methorium-build-1",recipe,legs:true,tubes:[],mats:[]},recipe.id);
const span=addTubes(frame,[[1,10]],.8,.032);
const plated={...span,mats:[{leg:2,side:7,thickness:.06}]};
const saved=()=>{
  const h=new BuildHistory(frame);
  h.push(span);
  h.push(plated);
  h.seek(1);
  return JSON.parse(JSON.stringify(h.file()));
};

describe("Build edit history",()=>{
  it("restores the cursor, redo and two-bay brace and branches on the next edit",()=>{
    const h=readHistory(saved(),recipe.id);
    expect(h.current).toEqual(span);
    expect(stepLabel(frame,span)).toContain("A1 → B3");
    expect(h.seek(2)).toEqual(plated);
    expect(h.seek(0)).toEqual(frame);
    expect(h.seek(1)).toEqual(span);
    h.push(addTubes(span,[[2,11]],.6,.024));
    expect(h.current.mats).toHaveLength(0);
    expect(h.current.tubes).toHaveLength(2);
    expect(h.entries).toHaveLength(3);
    expect(()=>h.seek(3)).toThrow();
  });
  it("validates unselected states before restoring any history",()=>{
    for(const cursor of [-1,3,.5])expect(()=>readHistory({...saved(),cursor},recipe.id)).toThrow();
    const invalid=saved();
    invalid.states[2].tubes[0].b=1;
    expect(()=>readHistory(invalid,recipe.id)).toThrow();
    expect(()=>readHistory(saved(),"wrong")).toThrow();
    expect(()=>readHistory({...saved(),states:Array(152).fill(saved().states[0])},recipe.id)).toThrow();
  });
  it("keeps New and Open undoable without exporting a different draft",()=>{
    const h=new BuildHistory(frame);
    h.push(span);
    h.push(plated,true);
    expect(h.file().states).toHaveLength(1);
    expect(h.file().cursor).toBe(0);
    expect(h.seek(1)).toEqual(span);
    expect(h.file().states).toHaveLength(2);
    for(let i=0;i<160;i++) h.push(frame);
    expect(h.entries).toHaveLength(151);
    expect(readHistory(h.file(),recipe.id).current).toEqual(frame);
  });
});
