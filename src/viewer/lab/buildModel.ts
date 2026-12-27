import { z } from "zod";
import { buildCad } from "../../../packages/cad-core";
import type { Design, Recipe } from "./design";
import type { Edits } from "./lift";

type Tube = { a:number; b:number; diameter:number; wall:number };
type Mat = { leg:number; side:number; thickness:number };
export type Draft = { recipe:Recipe; legs:boolean; tubes:Tube[]; mats:Mat[] };
export const nameOf = (n:number) => "ABCD"[(n-1)%4]! + Math.ceil(n/4);
export const tubeId = ({a,b}:Tube) => "brace-"+a+"-"+b;

export function nodes(r:Recipe) {
  return Array.from({length:r.levels*4}, (_,i)=>{
    const f = Math.floor(i/4)/(r.levels-1);
    const half = (k:0|1) => ((1-f)*r.baseBay[k] + f*r.topBay[k])/2;
    return { x:(i%4===0||i%4===3 ? -1:1)*half(0), y:r.height*f, z:(i%4<2?-1:1)*half(1) };
  });
}

export function startDraft({cad}:Design):Draft {
  const {recipe,edits} = cad;
  const frame=edits?.frame;
  if (!frame || !("edges" in frame)) return { recipe, legs:false, tubes:[], mats:[] };
  const tubes=frame.edges.map(([a,b],i)=>{
    const {diameter,wall}=cad.members[i+4]!;
    return {a,b,diameter,wall};
  });
  const mats=cad.plates!.map(({side,thickness},i)=>({leg:i+1,side,thickness}));
  return {recipe,legs:true,tubes,mats};
}

const node=z.int().positive(), dim=z.number().positive();
const record=z.strictObject({
  format:z.literal("methorium-build-1"), recipe:z.unknown(), legs:z.boolean(),
  tubes:z.array(z.strictObject({a:node,b:node,diameter:dim,wall:dim})).max(128),
  mats:z.array(z.strictObject({leg:node.max(4),side:dim,thickness:dim})).max(4),
});

export function validateDraft(input:unknown,expectedId:string):Draft {
  const file=record.parse(input);
  const recipe=buildCad(file.recipe).recipe;
  if(recipe.id!==expectedId) throw Error("Different Procedure ID.");
  const {legs,tubes,mats}=file;
  if (!legs && (tubes.length || mats.length)) throw Error("Create the legs first.");
  const seen=new Set<string>();
  for (const t of tubes) {
    if(t.b>recipe.levels*4 || t.a>=t.b || t.a%4===t.b%4)
      throw Error("Pick two points on different legs.");
    if(seen.has(tubeId(t))) throw Error("These points are already connected.");
    seen.add(tubeId(t));
    buildCad({...recipe,braceDiameter:t.diameter,braceWall:t.wall});
  }
  for (const m of mats) {
    if(seen.has("mat"+m.leg)) throw Error("Duplicate mudmat.");
    seen.add("mat"+m.leg);
    buildCad({...recipe,mudmat:m.side,matThickness:m.thickness});
  }
  return {recipe,legs,tubes,mats};
}

export function addTubes(d:Draft, pairs:number[][], diameter:number, wall:number):Draft {
  const tubes=[...d.tubes];
  for(const [i,j] of pairs){
    const a=Math.min(i!,j!), b=Math.max(i!,j!);
    if(tubes.some(t=>t.a===a && t.b===b)){
      if(pairs.length===1) throw Error("These points are already connected.");
      continue;
    }
    tubes.push({a,b,diameter,wall});
  }
  if(tubes.length===d.tubes.length) throw Error("All these tubes already exist.");
  return {...d,tubes};
}

export function pattern(levels:number,cross:boolean) {
  const pairs:number[][]=[];
  for(let k=0;k<levels;k++) for(let i=0;i<4;i++){
    const a=4*k+i+1,b=4*k+(i+1)%4+1;
    if(!cross) pairs.push([a,b]);
    else if(k+1<levels) pairs.push([a,b+4],[b,a+4]);
  }
  return pairs;
}

export function toEdits({recipe:r,legs,tubes,mats}:Draft):Edits {
  if(!legs || mats.length!==4) throw Error("Extrude one mudmat at each of the four feet.");
  const edits:Edits={frame:{edges:tubes.map(({a,b})=>[a,b])}};
  for (const t of tubes) if(t.diameter!==r.braceDiameter || t.wall!==r.braceWall)
    edits[tubeId(t)]={diameter:t.diameter,wall:t.wall};
  for (const {leg,side,thickness} of mats) if(side!==r.mudmat || thickness!==r.matThickness)
    edits["plate-"+leg]={side,thickness};
  return edits;
}
